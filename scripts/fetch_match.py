import sys
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright
import parse_match
import calculate_stats
from leagues import get_league_config


def fetch_and_process_match(match_id, context=None, league="sultanlar"):
    cfg = get_league_config(league)
    raw_dir = cfg["raw_dir"]
    data_dir = cfg["data_dir"]
    base_url = cfg["base_url"]

    match_id = int(match_id)
    print("=" * 70)
    print(f"AUTOMATIC VOLLEYSTATION FETCH [{cfg['key'].upper()}]: MATCH ID {match_id}")
    print("=" * 70)

    url = f"{base_url}/tr/matches/{match_id}/"
    ws_file = raw_dir / f"ws_frames_{match_id}.json"
    raw_file = raw_dir / f"match_{match_id}.json"

    frames_captured = []
    scout_saved = False

    def _run_with_context(ctx):
        nonlocal scout_saved
        page = ctx.new_page()
        try:
            cdp = ctx.new_cdp_session(page)
            cdp.send("Network.enable")

            def websocket_frame_received(params):
                nonlocal scout_saved
                payload = params.get("response", {}).get("payloadData", "")
                if payload and (len(payload) > 50 or "scout" in payload or "team" in payload):
                    frames_captured.append({"type": "received", "payload": payload})
                    if '"scout"' in payload and len(payload) > 2000 and not scout_saved:
                        try:
                            idx = payload.find("[")
                            if idx != -1:
                                parsed_ws = json.loads(payload[idx:])
                                if isinstance(parsed_ws, list) and len(parsed_ws) > 1:
                                    with open(raw_file, "w", encoding="utf-8") as f:
                                        json.dump(parsed_ws[1], f, ensure_ascii=False, indent=2)
                                    scout_saved = True
                                    print(f"Saved raw match JSON directly from WS to {raw_file}")
                        except Exception:
                            pass

            cdp.on("Network.webSocketFrameReceived", websocket_frame_received)

            print(f"Navigating to {url} ...")
            page.goto(url, wait_until="domcontentloaded", timeout=35000)

            for _ in range(18):
                page.wait_for_timeout(500)
                if scout_saved:
                    page.wait_for_timeout(700)
                    break

            if not scout_saved:
                try:
                    play_btn = page.locator("text=Oynanış").or_(page.locator("text=Play-by-play")).or_(page.locator("text=İstatistikler")).first
                    if play_btn.is_visible():
                        play_btn.click()
                        for _ in range(8):
                            page.wait_for_timeout(500)
                            if scout_saved:
                                page.wait_for_timeout(500)
                                break
                except Exception:
                    pass
        finally:
            page.close()

    if context is not None:
        _run_with_context(context)
    else:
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
                _run_with_context(ctx)
            finally:
                browser.close()

    if frames_captured:
        with open(ws_file, "w", encoding="utf-8") as f:
            json.dump(frames_captured, f, ensure_ascii=False, indent=2)
        print(f"WebSocket frames saved: {ws_file}")

    print(f"Raw match scout saved: {scout_saved}")

    parse_match.MATCH_ID = match_id
    parse_match.INPUT_RAW_FILE = raw_file
    parse_match.INPUT_WS_FILE = ws_file
    parse_match.OUTPUT_FILE = raw_dir / f"parsed_{match_id}.json"

    match_meta = parse_match.load_match_data()
    if not match_meta:
        print(f"HATA: Maç {match_id} verisi alınamadı!")
        return False

    parsed = parse_match.build_output(match_meta)
    with open(parse_match.OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(parsed, f, ensure_ascii=False, indent=2)

    calculate_stats.MATCH_ID = match_id
    calculate_stats.INPUT_FILE = parse_match.OUTPUT_FILE
    calculate_stats.OUTPUT_FILE = data_dir / f"match_{match_id}_stats.json"

    p_map = calculate_stats.build_player_map(parsed)
    stats = calculate_stats.compute_stats(parsed, p_map)
    with open(calculate_stats.OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(stats, f, ensure_ascii=False, indent=2)

    index_file = data_dir / "matches.json"
    matches_index = []
    if index_file.exists():
        try:
            with open(index_file, "r", encoding="utf-8") as f:
                matches_index = json.load(f)
        except Exception:
            pass

    sh = int((stats.get("result") or {}).get("sets_home") or 0)
    sa = int((stats.get("result") or {}).get("sets_away") or 0)
    if max(sh, sa) >= 3:
        for m in matches_index:
            if m.get("match_id") == match_id:
                m["result"] = stats["result"]
                m["result"]["is_played"] = True
                m["sets"] = [f"{s['score']['home']}-{s['score']['away']}" for s in stats["sets"]]
                m["stats_file"] = f"data/{cfg['key']}/match_{match_id}_stats.json"
                m["processed"] = True
                break

    with open(index_file, "w", encoding="utf-8") as f:
        json.dump(matches_index, f, ensure_ascii=False, indent=2)

    print(f"BAŞARIYLA TAMAMLANDI: {stats['home_team']['name']} {stats['result']['sets_home']} - {stats['result']['sets_away']} {stats['away_team']['name']}")
    return True


if __name__ == "__main__":
    m_id = sys.argv[1] if len(sys.argv) > 1 else "2585650"
    lg = sys.argv[2] if len(sys.argv) > 2 else "sultanlar"
    fetch_and_process_match(m_id, league=lg)
