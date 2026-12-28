"""
Lightweight gate script for GitHub Actions.
Checks data/<league>/matches.json against Turkey time (UTC+3) and decides
whether a Playwright sync should actually run right now.

Rules:
- Starts checking 60 minutes (1 hour) AFTER a scheduled match starts,
  and keeps checking up to 6 hours after start until the match finishes
  and its full stats JSON is saved.
- Runs once daily at 06:00-06:14 TRT to refresh newly announced fixture dates/times.
- Always exits 0 and writes `needs_sync` and `league` to GITHUB_OUTPUT (if set).
"""

import os
import sys
import io
import re
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR / "scripts") not in sys.path:
    sys.path.insert(0, str(ROOT_DIR / "scripts"))

if hasattr(sys.stdout, "buffer") and not getattr(sys.stdout, "_is_utf8_wrapped", False):
    try:
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
        sys.stdout._is_utf8_wrapped = True
    except Exception:
        pass

from leagues import get_league_config, resolve_leagues

TRT = timezone(timedelta(hours=3))
START_CHECK_AFTER = timedelta(minutes=60)
STOP_CHECK_AFTER = timedelta(hours=6)

# Matches confirmed to have no VolleyStation scout data (e.g. forfeit/hükmen)
SKIP_NO_SCOUT_IDS = {2590400}

TR_MONTHS = {
    "ocak": 1, "şubat": 2, "subat": 2, "mart": 3, "nisan": 4,
    "mayıs": 5, "mayis": 5, "haziran": 6, "temmuz": 7, "ağustos": 8, "agustos": 8,
    "eylül": 9, "eylul": 9, "ekim": 10, "kasım": 11, "kasim": 11, "aralık": 12, "aralik": 12,
}


def parse_match_start_trt(m):
    date_str = (m.get("date") or "").lower()
    time_str = (m.get("time") or "").strip()
    d_match = re.search(r"(\d{1,2})\s+([a-zçğıöşü]+)\s+(\d{4})", date_str)
    if not d_match:
        return None
    day = int(d_match.group(1))
    month = TR_MONTHS.get(d_match.group(2))
    year = int(d_match.group(3))
    if not month:
        return None
    t_match = re.match(r"(\d{1,2}):(\d{2})", time_str)
    hour = int(t_match.group(1)) if t_match else 14
    minute = int(t_match.group(2)) if t_match else 0
    try:
        return datetime(year, month, day, hour, minute, tzinfo=TRT)
    except ValueError:
        return None


def is_finished(m):
    res = m.get("result") or {}
    return max(int(res.get("sets_home") or 0), int(res.get("sets_away") or 0)) >= 3


def stats_complete(data_dir, match_id):
    sf = data_dir / f"match_{match_id}_stats.json"
    if not sf.exists():
        return False
    try:
        d = json.loads(sf.read_text(encoding="utf-8"))
        res = d.get("result") or {}
        if max(int(res.get("sets_home") or 0), int(res.get("sets_away") or 0)) < 3:
            return False
        ps = d.get("player_stats") or {}
        return bool(ps.get("home") or ps.get("away"))
    except Exception:
        return False


def evaluate(now_trt=None, force=False):
    now_trt = now_trt or datetime.now(TRT)

    if force:
        return True, "all", "Manuel tetikleme (workflow_dispatch)"

    # Daily 06:00-06:14 TRT morning fixture refresh (picks up newly scheduled dates/times)
    if now_trt.hour == 6 and now_trt.minute < 15:
        return True, "all", f"Günlük sabah fikstür yenilemesi ({now_trt.strftime('%H:%M')} TRT)"

    leagues_needed = []
    reasons = []
    next_check = None

    for lg in resolve_leagues("all"):
        cfg = get_league_config(lg)
        data_dir = cfg["data_dir"]
        mf = data_dir / "matches.json"
        if not mf.exists():
            leagues_needed.append(lg)
            reasons.append(f"[{lg}] matches.json yok")
            continue

        matches = json.loads(mf.read_text(encoding="utf-8"))
        lg_active = []
        lg_missing = []

        for m in matches:
            mid = m.get("match_id")
            if mid in SKIP_NO_SCOUT_IDS:
                continue
            finished = is_finished(m)
            has_stats = stats_complete(data_dir, mid)
            if finished and has_stats:
                continue

            if finished and not has_stats:
                lg_missing.append(m)
                continue

            start = parse_match_start_trt(m)
            if not start:
                continue
            check_from = start + START_CHECK_AFTER
            check_until = start + STOP_CHECK_AFTER

            if check_from <= now_trt <= check_until:
                lg_active.append(m)
            elif check_from > now_trt:
                if next_check is None or check_from < next_check[0]:
                    next_check = (check_from, lg, m)

        if lg_active or lg_missing:
            leagues_needed.append(lg)
            if lg_active:
                names = ", ".join(f"{m['home_team']['short_name']}-{m['away_team']['short_name']}" for m in lg_active[:3])
                reasons.append(f"[{lg}] maç başlangıcından 1+ saat geçti ({len(lg_active)} maç: {names})")
            if lg_missing:
                reasons.append(f"[{lg}] istatistiği eksik bitmiş maç ({len(lg_missing)})")

    if leagues_needed:
        target = "all" if len(leagues_needed) > 1 else leagues_needed[0]
        return True, target, " | ".join(reasons)

    if next_check:
        dt, lg, m = next_check
        msg = f"Aktif maç penceresi yok. Sıradaki kontrol: {dt.strftime('%d.%m.%Y %H:%M')} TRT ([{lg}] {m['home_team']['short_name']} - {m['away_team']['short_name']} başlangıcından 1 saat sonra)"
    else:
        msg = "Aktif maç penceresi yok."
    return False, "none", msg


def main():
    force = os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch" or "--force" in sys.argv
    needs_sync, league, reason = evaluate(force=force)
    print(f"[check_sync_needed] needs_sync={str(needs_sync).lower()} league={league} | {reason}")

    gh_out = os.environ.get("GITHUB_OUTPUT")
    if gh_out:
        with open(gh_out, "a", encoding="utf-8") as f:
            f.write(f"needs_sync={'true' if needs_sync else 'false'}\n")
            f.write(f"league={league}\n")


if __name__ == "__main__":
    main()
