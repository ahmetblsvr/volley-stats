import os
import http.server
import socketserver
import json
import re
from pathlib import Path
import fetch_match
from leagues import get_league_config

ROOT_DIR = Path(__file__).resolve().parent.parent
PORT = 8000


class CustomHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        if self.path.startswith("/data/"):
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()

    def do_GET(self):
        clean_path = self.path.split("?", 1)[0]
        match_stats_req = re.match(r"^/data/(sultanlar|efeler)/match_(\d+)_stats\.json$", clean_path)
        if match_stats_req:
            league_key = match_stats_req.group(1)
            match_id = int(match_stats_req.group(2))
            cfg = get_league_config(league_key)
            stats_file = cfg["data_dir"] / f"match_{match_id}_stats.json"
            matches_file = cfg["data_dir"] / "matches.json"

            if not stats_file.exists():
                is_finished = False
                if matches_file.exists():
                    try:
                        with open(matches_file, 'r', encoding='utf-8') as f:
                            for m in json.load(f):
                                if m.get('match_id') == match_id:
                                    r = m.get('result') or {}
                                    is_finished = max(int(r.get('sets_home') or 0), int(r.get('sets_away') or 0)) >= 3
                                    break
                    except Exception:
                        pass

                if is_finished:
                    print(f"[SERVER] [{league_key}] Biten maç {match_id} istatistiği çekiliyor...")
                    try:
                        if not fetch_match.fetch_and_process_match(match_id, league=league_key):
                            self.send_unplayed_response(match_id)
                            return
                    except Exception as e:
                        print(f"[SERVER] Maç {match_id} çekme hatası: {e}")
                        self.send_unplayed_response(match_id)
                        return
                else:
                    self.send_unplayed_response(match_id)
                    return

        return super().do_GET()

    def send_unplayed_response(self, match_id):
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()
        response = {
            "is_played": False,
            "match_id": match_id,
            "message": "Bu maç henüz tamamlanmadı."
        }
        self.wfile.write(json.dumps(response, ensure_ascii=False).encode('utf-8'))


if __name__ == "__main__":
    os.chdir(ROOT_DIR)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", PORT), CustomHandler) as httpd:
        print(f"[SERVER] Volleyball Stats Server running on http://localhost:{PORT}")
        httpd.serve_forever()
