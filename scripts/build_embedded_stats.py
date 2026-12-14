import sys
import json
import hashlib
from datetime import datetime
from pathlib import Path
from leagues import get_league_config, resolve_leagues


def _slim_match_for_bundle(data):
    """Lig geneli görünümler için ağır maç içi verileri (leaders, by_set, tam rally objeleri)
    çıkararak hafif özet döndürür; momentum grafiği için kompakt ralli dizisi (rallies_compact)
    saklanır. Tekil maç açıldığında tam dosya (match_<id>_stats.json) sunucudan anlık yüklenir."""
    slim = {k: v for k, v in data.items() if k not in ("rallies_by_set", "leaders")}

    rbs = data.get("rallies_by_set")
    if isinstance(rbs, list):
        compact_sets = []
        for s_rallies in rbs:
            if not isinstance(s_rallies, list):
                compact_sets.append([])
                continue
            compact_sets.append([
                [
                    r.get("rally_no", idx + 1),
                    1 if r.get("winner") == "home" else 0,
                    (r.get("score") or {}).get("home", 0),
                    (r.get("score") or {}).get("away", 0),
                    ((r.get("action_detail") or {}).get("text") or ""),
                    1 if r.get("corrected_by_challenge") else 0,
                    (r.get("server") or {}).get("team") or "",
                    (r.get("server") or {}).get("shirt") or "",
                    (r.get("server") or {}).get("player") or "",
                ]
                for idx, r in enumerate(s_rallies)
            ])
        slim["rallies_compact"] = compact_sets

    ps = slim.get("player_stats")
    if isinstance(ps, dict):
        slim_ps = {}
        for side, plist in ps.items():
            if isinstance(plist, list):
                slim_ps[side] = [
                    {pk: pv for pk, pv in p.items() if pk != "by_set"}
                    for p in plist
                ]
            else:
                slim_ps[side] = plist
        slim["player_stats"] = slim_ps
    return slim


def build_embedded_js(league="sultanlar"):
    """data/<league>/embedded_stats.js ve version.json dosyalarını üretir."""
    cfg = get_league_config(league)
    data_dir = cfg["data_dir"]
    league_key = cfg["key"]

    embedded_stats = {}
    matches_registry = []
    teams_dictionary = {}

    matches_file = data_dir / "matches.json"
    if matches_file.exists():
        with open(matches_file, "r", encoding="utf-8") as fp:
            matches_registry = json.load(fp)

    teams_file = data_dir / "teams.json"
    if teams_file.exists():
        with open(teams_file, "r", encoding="utf-8") as fp:
            teams_dictionary = json.load(fp)

    for f in sorted(data_dir.glob("match_*_stats.json")):
        try:
            match_id = int(f.name.split("_")[1])
            with open(f, "r", encoding="utf-8") as fp:
                embedded_stats[match_id] = _slim_match_for_bundle(json.load(fp))
        except Exception as e:
            print(f"Error reading {f}: {e}")

    player_names = {}
    player_names_file = data_dir / "player_names.json"
    if player_names_file.exists():
        with open(player_names_file, "r", encoding="utf-8") as fp:
            player_names = json.load(fp)

    dump_opts = {"ensure_ascii": False, "separators": (",", ":")}
    bundle_obj = {
        "teams": teams_dictionary,
        "matches": matches_registry,
        "player_names": player_names,
        "stats": embedded_stats,
    }
    js_content = (
        f"window.EMBEDDED_LEAGUES=window.EMBEDDED_LEAGUES||{{}};\n"
        f"window.EMBEDDED_LEAGUES['{league_key}']={json.dumps(bundle_obj, **dump_opts)};\n"
    )

    out_path = data_dir / "embedded_stats.js"
    with open(out_path, "w", encoding="utf-8") as fp:
        fp.write(js_content)

    content_hash = hashlib.sha1(js_content.encode("utf-8")).hexdigest()[:16]
    version_file = data_dir / "version.json"
    old_hash = None
    if version_file.exists():
        try:
            with open(version_file, "r", encoding="utf-8") as fp:
                old_hash = json.load(fp).get("hash")
        except Exception:
            pass

    changed = old_hash != content_hash
    if changed:
        played = sum(1 for m in matches_registry if (m.get("result") or {}).get("is_played"))
        with open(version_file, "w", encoding="utf-8") as fp:
            json.dump({
                "league": league_key,
                "hash": content_hash,
                "updated_at": datetime.now().isoformat(timespec="seconds"),
                "matches": len(matches_registry),
                "played_matches": played,
                "stats_files": len(embedded_stats),
            }, fp, ensure_ascii=False, indent=2)

    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"[{league_key}] Embedded data built: {len(teams_dictionary)} teams, {len(matches_registry)} matches, {len(player_names)} names, {len(embedded_stats)} stats ({size_mb:.2f} MB). {'(version updated)' if changed else '(no change)'}")
    return changed


if __name__ == "__main__":
    arg = sys.argv[1] if len(sys.argv) > 1 else "all"
    for lg in resolve_leagues(arg):
        build_embedded_js(lg)
