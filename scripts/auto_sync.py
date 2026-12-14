"""
Vodafone Sultanlar Ligi & SMS Grup Efeler Ligi - Maç Sonu Otomatik Güncelleme Servisi

Canlı maç takibi YAPMAZ: maçın bitmesini (bir takımın 3 sete ulaşmasını) bekler,
biten maçın tam VolleyStation istatistiklerini çeker, site verisini yeniden derler
ve data/<lig>/version.json dosyasını günceller.

Kullanım:
    python scripts/auto_sync.py --league all               # İki lig için tek seferlik senkronizasyon
    python scripts/auto_sync.py --league efeler            # Sadece Efeler Ligi
    python scripts/auto_sync.py --league all --watch       # Sürekli çalışan maç-sonu servisi
"""

import os
import sys
import io
import re
import time
import json
import argparse
from datetime import datetime, timedelta
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
os.chdir(ROOT_DIR)

if hasattr(sys.stdout, 'buffer') and not getattr(sys.stdout, '_is_utf8_wrapped', False):
    try:
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
        sys.stdout._is_utf8_wrapped = True
    except Exception:
        pass

from leagues import get_league_config, resolve_leagues
import scrape_schedule
import fetch_match
import build_embedded_stats

WATCH_START_AFTER = timedelta(minutes=80)
WATCH_GIVE_UP_AFTER = timedelta(hours=6)
IDLE_MAX_SLEEP = timedelta(hours=6)
MIN_SLEEP = timedelta(minutes=1)

TR_MONTHS = {
    "ocak": 1, "şubat": 2, "subat": 2, "mart": 3, "nisan": 4,
    "mayıs": 5, "mayis": 5, "haziran": 6, "temmuz": 7, "ağustos": 8, "agustos": 8,
    "eylül": 9, "eylul": 9, "ekim": 10, "kasım": 11, "kasim": 11, "aralık": 12, "aralik": 12,
}


def log(msg):
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{ts}] {msg}", flush=True)


def parse_match_start(m):
    date_str = (m.get("date") or "").lower()
    time_str = m.get("time") or ""
    d_match = re.search(r"(\d{1,2})\s+([a-zçğıöşü]+)\s+(\d{4})", date_str)
    if not d_match:
        return None
    day = int(d_match.group(1))
    month = TR_MONTHS.get(d_match.group(2))
    year = int(d_match.group(3))
    if not month:
        return None
    t_match = re.match(r"(\d{1,2}):(\d{2})", time_str.strip())
    hour = int(t_match.group(1)) if t_match else 14
    minute = int(t_match.group(2)) if t_match else 0
    try:
        return datetime(year, month, day, hour, minute)
    except ValueError:
        return None


def is_finished(m):
    res = m.get("result") or {}
    sets_home = int(res.get("sets_home") or 0)
    sets_away = int(res.get("sets_away") or 0)
    return max(sets_home, sets_away) >= 3


def stats_file_for(data_dir, match_id):
    return data_dir / f"match_{match_id}_stats.json"


def stats_complete(data_dir, match_id):
    sf = stats_file_for(data_dir, match_id)
    if not sf.exists():
        return False
    try:
        with open(sf, "r", encoding="utf-8") as f:
            d = json.load(f)
        res = d.get("result") or {}
        if max(int(res.get("sets_home") or 0), int(res.get("sets_away") or 0)) < 3:
            return False
        ps = d.get("player_stats") or {}
        return bool(ps.get("home") or ps.get("away"))
    except Exception:
        return False


def load_matches(data_dir):
    mf = data_dir / "matches.json"
    if not mf.exists():
        return []
    try:
        with open(mf, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []


def sync_league(league_key):
    cfg = get_league_config(league_key)
    data_dir = cfg["data_dir"]
    matches_file = data_dir / "matches.json"

    log(f"🔄 [{league_key.upper()}] Maç sonu senkronizasyonu başlıyor...")

    try:
        scrape_schedule.scrape_full_schedule(league_key)
        log(f"✓ [{league_key.upper()}] VolleyStation fikstür & sonuçları güncellendi")
    except Exception as e:
        log(f"⚠️ [{league_key.upper()}] Fikstür çekilemedi: {e}")

    if league_key == "sultanlar":
        try:
            import sync_tvf_channels
            sync_tvf_channels.sync_channels()
        except Exception:
            pass

    matches = load_matches(data_dir)
    if not matches:
        log(f"❌ [{league_key.upper()}] {matches_file} bulunamadı veya boş!")
        return []

    pending = [m for m in matches if is_finished(m) and not stats_complete(data_dir, m["match_id"])]
    newly_processed = 0

    if pending:
        log(f"⚡ [{league_key.upper()}] İstatistiği çekilecek bitmiş maç sayısı: {len(pending)}")
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
                locale="tr-TR",
                extra_http_headers={
                    "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
                    "Sec-Ch-Ua": '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
                    "Sec-Ch-Ua-Mobile": "?0",
                    "Sec-Ch-Ua-Platform": '"Windows"'
                }
            )
            try:
                for idx, m in enumerate(pending, 1):
                    match_id = m["match_id"]
                    sf = stats_file_for(data_dir, match_id)
                    if sf.exists():
                        sf.unlink()

                    log(f"⚡ [{league_key.upper()}] [{idx}/{len(pending)}] Maç işleniyor: {match_id} ({m['home_team']['name']} - {m['away_team']['name']})")
                    try:
                        fetch_match.fetch_and_process_match(match_id, context=ctx, league=league_key)
                    except Exception as ex:
                        log(f"⚠️ [{league_key.upper()}] Maç {match_id} işlenemedi: {ex}")

                    if stats_complete(data_dir, match_id):
                        newly_processed += 1
                    elif sf.exists():
                        log(f"⏳ [{league_key.upper()}] Maç {match_id} henüz tamamlanmamış, sonra tekrar denenecek")
                        sf.unlink()
            finally:
                browser.close()

    matches = load_matches(data_dir)
    for m in matches:
        match_id = m["match_id"]
        if stats_complete(data_dir, match_id):
            try:
                with open(stats_file_for(data_dir, match_id), "r", encoding="utf-8") as sff:
                    st = json.load(sff)
                res = st.get("result") or {}
                m.setdefault("result", {})
                m["result"]["winner"] = res.get("winner", m["result"].get("winner"))
                m["result"]["sets_home"] = res.get("sets_home", m["result"].get("sets_home", 0))
                m["result"]["sets_away"] = res.get("sets_away", m["result"].get("sets_away", 0))
                m["result"]["is_played"] = True
                if st.get("sets"):
                    m["sets"] = [f"{s['score']['home']}-{s['score']['away']}" for s in st["sets"]]
                m["stats_file"] = f"data/{league_key}/match_{match_id}_stats.json"
                m["processed"] = True
            except Exception:
                pass
        elif not is_finished(m):
            m.setdefault("result", {})["is_played"] = False
            m["processed"] = False

    with open(matches_file, "w", encoding="utf-8") as f:
        json.dump(matches, f, ensure_ascii=False, indent=2)

    try:
        changed = build_embedded_stats.build_embedded_js(league_key)
        log(f"✓ [{league_key.upper()}] Site verisi derlendi" + (" — yeni veri yayınlandı" if changed else " (değişiklik yok)"))
    except Exception as e:
        log(f"❌ [{league_key.upper()}] Site verisi derleme hatası: {e}")

    log(f"✅ [{league_key.upper()}] Senkronizasyon bitti (yeni işlenen maç: {newly_processed})")
    return matches


def sync_now(league_arg="all"):
    all_matches = []
    for lg in resolve_leagues(league_arg):
        all_matches.extend((lg, m) for m in sync_league(lg))
    return all_matches


def plan_next_run(tagged_matches, now, poll):
    watching = []
    upcoming = []

    for lg, m in tagged_matches:
        data_dir = get_league_config(lg)["data_dir"]
        if is_finished(m) and stats_complete(data_dir, m["match_id"]):
            continue
        start = parse_match_start(m)
        if not start:
            continue
        watch_from = start + WATCH_START_AFTER
        give_up = start + WATCH_GIVE_UP_AFTER
        if watch_from <= now <= give_up:
            watching.append((lg, m))
        elif watch_from > now:
            upcoming.append((watch_from, lg, m))

    if watching:
        return poll, f"izleme modu: {len(watching)} maçın bitmesi bekleniyor"

    if upcoming:
        next_time, lg, m = min(upcoming, key=lambda x: x[0])
        wait = max(min(next_time - now, IDLE_MAX_SLEEP), MIN_SLEEP)
        return wait, f"sıradaki kontrol: {next_time.strftime('%d.%m %H:%M')} ([{lg}] {m['home_team']['name']} - {m['away_team']['name']})"

    return IDLE_MAX_SLEEP, "yaklaşan maç yok, fikstür periyodik olarak yenilenecek"


def run_watch(poll_minutes, league_arg="all"):
    poll = timedelta(minutes=poll_minutes)
    log(f"🚀 Çoklu lig maç sonu servisi başladı (lig: {league_arg}, kontrol: {poll_minutes} dk)")
    while True:
        try:
            tagged = sync_now(league_arg)
        except Exception as e:
            log(f"Senkronizasyon döngü hatası: {e}")
            tagged = []
        wait, reason = plan_next_run(tagged, datetime.now(), poll)
        wake_at = datetime.now() + wait
        log(f"⏱️ {reason} → bir sonraki çalışma {wake_at.strftime('%d.%m %H:%M')}")
        time.sleep(wait.total_seconds())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Sultanlar & Efeler Ligi maç sonu otomatik güncelleme servisi")
    parser.add_argument("--league", default="all", choices=["sultanlar", "efeler", "all"], help="Hangi lig senkronize edilsin (varsayılan: all)")
    parser.add_argument("--watch", action="store_true", help="Sürekli çalış ve her maç bitince güncelle")
    parser.add_argument("--poll", type=int, default=5, help="Maç sırasında kontrol aralığı (dakika)")
    parser.add_argument("--interval", type=int, default=0, help="(Eski parametre) verilirse --watch gibi davranır")
    args = parser.parse_args()

    if args.watch or args.interval > 0:
        run_watch(args.poll, args.league)
    else:
        sync_now(args.league)
