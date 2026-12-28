import json
from pathlib import Path
from collections import defaultdict

MATCH_ID = 2585651
INPUT_FILE = Path("raw_data") / f"parsed_{MATCH_ID}.json"
OUTPUT_DIR = Path("data")
OUTPUT_FILE = OUTPUT_DIR / f"match_{MATCH_ID}_stats.json"

POS_MAP = {
    1: "Libero",
    2: "Smaçör",
    3: "Pasör Çaprazı",
    4: "Orta Oyuncu",
    5: "Pasör"
}

def load_parsed_data():
    with open(INPUT_FILE, "r", encoding="utf-8") as f:
        return json.load(f)

def build_player_map(parsed):
    p_map = {}
    for t_key in ["home_team", "away_team"]:
        t_data = parsed[t_key]
        t_name = t_data["name"]
        for p in t_data.get("players", []) + t_data.get("reserve", []):
            num = p["shirtNumber"]
            pos_id = p.get("position", 1)
            pos_name = POS_MAP.get(pos_id, "Oyuncu")
            if num in t_data.get("libero", []):
                pos_name = "Libero"
                
            p_map[(t_key.replace("_team", ""), num)] = {
                "name": f"{p['firstName']} {p['lastName']}".strip(),
                "firstName": p.get("firstName", ""),
                "lastName": p.get("lastName", ""),
                "shirt": num,
                "team": t_name,
                "team_key": t_key.replace("_team", ""),
                "position": pos_name,
                "position_id": pos_id,
                "code": p.get("code"),
                "isForeign": p.get("isForeign", False)
            }
    return p_map

def compute_stats(parsed, p_map):
    scout_data = parsed.get("scout_data", [])
    sets = parsed.get("sets", [])

    all_player_stats = defaultdict(lambda: {
        "points": 0,
        "attack": {"kills": 0, "errors": 0, "blocked": 0, "total": 0, "kill_pct": 0.0, "eff_pct": 0.0},
        "serve": {"aces": 0, "errors": 0, "total": 0, "ace_pct": 0.0},
        "reception": {"total": 0, "pos": 0, "perf": 0, "errors": 0, "pos_pct": 0.0, "perf_pct": 0.0},
        "block": {"points": 0, "touches": 0, "errors": 0},
        "setting": {"total": 0, "assists": 0, "errors": 0, "assist_pct": 0.0, "eff_pct": 0.0},
        "digs": 0,
        "dig_errors": 0,
        "dig_total": 0,
        "dig_pct": 0.0,
        "sets_played": set()
    })

    set_player_stats = defaultdict(lambda: defaultdict(lambda: {
        "points": 0,
        "attack": {"kills": 0, "errors": 0, "blocked": 0, "total": 0},
        "serve": {"aces": 0, "errors": 0, "total": 0},
        "reception": {"total": 0, "pos": 0, "perf": 0, "errors": 0},
        "block": {"points": 0, "touches": 0, "errors": 0},
        "setting": {"total": 0, "assists": 0, "errors": 0},
        "digs": 0,
        "dig_errors": 0,
        "dig_total": 0,
        "dig_pct": 0.0
    }))

    team_stats = {
        "home": {
            "points": 0,
            "attack": {"kills": 0, "errors": 0, "blocked": 0, "total": 0, "kill_pct": 0.0, "eff_pct": 0.0},
            "serve": {"aces": 0, "errors": 0, "total": 0, "ace_pct": 0.0},
            "reception": {"total": 0, "pos": 0, "perf": 0, "errors": 0, "pos_pct": 0.0, "perf_pct": 0.0},
            "block": {"points": 0, "touches": 0, "errors": 0},
            "setting": {"total": 0, "assists": 0, "errors": 0, "assist_pct": 0.0, "eff_pct": 0.0},
            "opp_errors": 0,
            "digs": 0,
            "dig_errors": 0,
            "dig_total": 0,
            "dig_pct": 0.0
        },
        "away": {
            "points": 0,
            "attack": {"kills": 0, "errors": 0, "blocked": 0, "total": 0, "kill_pct": 0.0, "eff_pct": 0.0},
            "serve": {"aces": 0, "errors": 0, "total": 0, "ace_pct": 0.0},
            "reception": {"total": 0, "pos": 0, "perf": 0, "errors": 0, "pos_pct": 0.0, "perf_pct": 0.0},
            "block": {"points": 0, "touches": 0, "errors": 0},
            "setting": {"total": 0, "assists": 0, "errors": 0, "assist_pct": 0.0, "eff_pct": 0.0},
            "opp_errors": 0,
            "digs": 0,
            "dig_errors": 0,
            "dig_total": 0,
            "dig_pct": 0.0
        }
    }

    challenges = []

    for set_idx, set_plays in enumerate(scout_data):
        set_num = set_idx + 1
        
        if set_idx < len(sets):
            for rally in sets[set_idx].get("rallies", []):
                for p in rally.get("home_players", []):
                    all_player_stats[("home", p)]["sets_played"].add(set_num)
                for p in rally.get("away_players", []):
                    all_player_stats[("away", p)]["sets_played"].add(set_num)

        for point in set_plays:
            winner = point.get("point")
            plays = point.get("plays", [])
            
            for play_idx, play in enumerate(plays):
                tk = play.get("team")
                num = play.get("player")
                skill = play.get("skill")
                eff = play.get("effect")
                
                if not tk or not num:
                    continue

                p_key = (tk, num)
                pst = all_player_stats[p_key]
                s_pst = set_player_stats[set_num][p_key]
                tst = team_stats[tk]

                # ATTACK
                if skill == 'A':
                    pst["attack"]["total"] += 1
                    s_pst["attack"]["total"] += 1
                    tst["attack"]["total"] += 1

                    if eff == '#':
                        pst["attack"]["kills"] += 1
                        s_pst["attack"]["kills"] += 1
                        tst["attack"]["kills"] += 1
                        pst["points"] += 1
                        s_pst["points"] += 1
                        tst["points"] += 1
                    elif eff == '=':
                        pst["attack"]["errors"] += 1
                        s_pst["attack"]["errors"] += 1
                        tst["attack"]["errors"] += 1
                    elif eff == '/':
                        pst["attack"]["blocked"] += 1
                        s_pst["attack"]["blocked"] += 1
                        tst["attack"]["blocked"] += 1

                # SERVE
                elif skill == 'S':
                    pst["serve"]["total"] += 1
                    s_pst["serve"]["total"] += 1
                    tst["serve"]["total"] += 1

                    if eff == '#':
                        pst["serve"]["aces"] += 1
                        s_pst["serve"]["aces"] += 1
                        tst["serve"]["aces"] += 1
                        pst["points"] += 1
                        s_pst["points"] += 1
                        tst["points"] += 1
                    elif eff == '=':
                        pst["serve"]["errors"] += 1
                        s_pst["serve"]["errors"] += 1
                        tst["serve"]["errors"] += 1

                # RECEPTION
                elif skill == 'R':
                    pst["reception"]["total"] += 1
                    s_pst["reception"]["total"] += 1
                    tst["reception"]["total"] += 1

                    if eff == '#':
                        pst["reception"]["perf"] += 1
                        pst["reception"]["pos"] += 1
                        s_pst["reception"]["perf"] += 1
                        s_pst["reception"]["pos"] += 1
                        tst["reception"]["perf"] += 1
                        tst["reception"]["pos"] += 1
                    elif eff == '+':
                        pst["reception"]["pos"] += 1
                        s_pst["reception"]["pos"] += 1
                        tst["reception"]["pos"] += 1
                    elif eff == '=':
                        pst["reception"]["errors"] += 1
                        s_pst["reception"]["errors"] += 1
                        tst["reception"]["errors"] += 1

                # BLOCK
                elif skill == 'B':
                    # Direct Block Point (Kill Block) -> ONLY '#'
                    if eff == '#':
                        pst["block"]["points"] += 1
                        s_pst["block"]["points"] += 1
                        tst["block"]["points"] += 1
                        pst["points"] += 1
                        s_pst["points"] += 1
                        tst["points"] += 1
                    # Touch Block -> '+', '!', '/'
                    elif eff in ('+', '!', '/'):
                        pst["block"]["touches"] += 1
                        s_pst["block"]["touches"] += 1
                        tst["block"]["touches"] += 1
                    # Block Error -> '-', '='
                    elif eff in ('-', '='):
                        pst["block"]["errors"] += 1
                        s_pst["block"]["errors"] += 1
                        tst["block"]["errors"] += 1

                # SETTING (PAS / ASİST)
                elif skill == 'E':
                    pst["setting"]["total"] += 1
                    s_pst["setting"]["total"] += 1
                    tst["setting"]["total"] += 1

                    if eff in ('=', '/'):
                        pst["setting"]["errors"] += 1
                        s_pst["setting"]["errors"] += 1
                        tst["setting"]["errors"] += 1

                    if play_idx + 1 < len(plays):
                        nxt = plays[play_idx + 1]
                        if nxt.get("team") == tk and nxt.get("skill") == 'A' and nxt.get("effect") == '#':
                            pst["setting"]["assists"] += 1
                            s_pst["setting"]["assists"] += 1
                            tst["setting"]["assists"] += 1

                # DIG
                elif skill == 'D':
                    if eff in ('#', '+'):
                        pst["digs"] += 1
                        s_pst["digs"] += 1
                        tst["digs"] += 1
                        pst["dig_total"] += 1
                        s_pst["dig_total"] += 1
                        tst["dig_total"] += 1
                    elif eff in ('=', '-'):
                        pst["dig_errors"] += 1
                        s_pst["dig_errors"] += 1
                        tst["dig_errors"] += 1
                        pst["dig_total"] += 1
                        s_pst["dig_total"] += 1
                        tst["dig_total"] += 1

    for s_idx, set_obj in enumerate(sets):
        for rally in set_obj.get("rallies", []):
            if rally.get("challenge"):
                ch = rally["challenge"]
                ch["set_number"] = s_idx + 1
                ch["rally_no"] = rally["rally_no"]
                challenges.append(ch)

    # 6-Player Lineup Tracking Engine
    lineup_raw = {
        "home": defaultdict(lambda: {"rallies": 0, "won": 0, "lost": 0, "kills": 0, "attacks": 0, "opp_kills": 0, "opp_attacks": 0, "digs": 0, "blocks": 0}),
        "away": defaultdict(lambda: {"rallies": 0, "won": 0, "lost": 0, "kills": 0, "attacks": 0, "opp_kills": 0, "opp_attacks": 0, "digs": 0, "blocks": 0})
    }

    for s_idx, set_obj in enumerate(sets):
        rallies = set_obj.get("rallies", [])
        set_plays = scout_data[s_idx] if s_idx < len(scout_data) else []

        for r_idx, rally in enumerate(rallies):
            rally["set_number"] = s_idx + 1
            h_tuple = tuple(sorted(rally.get("home_players", [])))
            a_tuple = tuple(sorted(rally.get("away_players", [])))

            winner = rally.get("winner")
            loser = "away" if winner == "home" else "home"
            plays = set_plays[r_idx].get("plays", []) if r_idx < len(set_plays) else []

            server_info = None
            for p in plays:
                if p.get("skill") == "S":
                    tk = p.get("team")
                    num = p.get("player")
                    p_info = p_map.get((tk, num), {"name": f"#{num}", "shirt": num})
                    server_info = {"team": tk, "shirt": p_info["shirt"], "player": p_info["name"]}
                    break
            if server_info:
                rally["server"] = server_info

            action_detail = None
            for p in plays:
                tk = p.get("team")
                num = p.get("player")
                skill = p.get("skill")
                eff = p.get("effect")

                if tk == winner and eff == "#" and skill in ("A", "S", "B"):
                    p_info = p_map.get((tk, num), {"name": f"#{num}", "shirt": num})
                    p_name = p_info["name"]
                    shirt = p_info["shirt"]
                    if skill == "A":
                        action_detail = {"type": "kill", "team": tk, "shirt": shirt, "player": p_name, "text": f"#{shirt} {p_name} — Hücum Sayısı"}
                    elif skill == "S":
                        action_detail = {"type": "ace", "team": tk, "shirt": shirt, "player": p_name, "text": f"#{shirt} {p_name} — Ace Servis"}
                    elif skill == "B":
                        action_detail = {"type": "block", "team": tk, "shirt": shirt, "player": p_name, "text": f"#{shirt} {p_name} — Blok Sayısı"}
                    break

            if not action_detail:
                for p in plays:
                    tk = p.get("team")
                    num = p.get("player")
                    skill = p.get("skill")
                    eff = p.get("effect")

                    if tk == loser and eff in ("=", "/"):
                        p_info = p_map.get((tk, num), {"name": f"#{num}", "shirt": num})
                        p_name = p_info["name"]
                        shirt = p_info["shirt"]
                        if skill == "S":
                            action_detail = {"type": "serve_error", "team": tk, "shirt": shirt, "player": p_name, "text": f"#{shirt} {p_name} — Servis Hatası"}
                        elif skill == "A" and eff == "=":
                            action_detail = {"type": "attack_error", "team": tk, "shirt": shirt, "player": p_name, "text": f"#{shirt} {p_name} — Hücum Hatası"}
                        elif skill == "A" and eff == "/":
                            action_detail = {"type": "blocked", "team": tk, "shirt": shirt, "player": p_name, "text": f"#{shirt} {p_name} — Bloklanma"}
                        elif skill == "R":
                            action_detail = {"type": "reception_error", "team": tk, "shirt": shirt, "player": p_name, "text": f"#{shirt} {p_name} — Manşet Hatası"}
                        else:
                            action_detail = {"type": "error", "team": tk, "shirt": shirt, "player": p_name, "text": f"#{shirt} {p_name} — Hata"}
                        break

            if not action_detail:
                action_detail = {"type": "opp_error", "team": winner, "shirt": None, "player": None, "text": "Rakip Hatasından Gelen Sayı / Ralli"}

            rally["action_detail"] = action_detail

            if len(h_tuple) >= 6:
                h_st = lineup_raw["home"][h_tuple]
                h_st["rallies"] += 1
                if winner == "home": h_st["won"] += 1
                else: h_st["lost"] += 1

            if len(a_tuple) >= 6:
                a_st = lineup_raw["away"][a_tuple]
                a_st["rallies"] += 1
                if winner == "away": a_st["won"] += 1
                else: a_st["lost"] += 1

            if r_idx < len(set_plays):
                plays = set_plays[r_idx].get("plays", [])
                for play in plays:
                    tk = play.get("team")
                    skill = play.get("skill")
                    eff = play.get("effect")

                    if not tk: continue
                    target_l = lineup_raw[tk][h_tuple if tk == "home" else a_tuple] if (len(h_tuple)>=6 if tk=="home" else len(a_tuple)>=6) else None
                    opp_l = lineup_raw["away" if tk=="home" else "home"][a_tuple if tk=="home" else h_tuple] if (len(a_tuple)>=6 if tk=="home" else len(h_tuple)>=6) else None

                    if target_l:
                        if skill == "A":
                            target_l["attacks"] += 1
                            if eff == "#": target_l["kills"] += 1
                        elif skill == "D" and eff in ("+", "#", "/", "-"):
                            target_l["digs"] += 1
                        elif skill == "B" and eff == "#":
                            target_l["blocks"] += 1

                    if opp_l and skill == "A":
                        opp_l["opp_attacks"] += 1
                        if eff == "#": opp_l["opp_kills"] += 1

    # Format Lineup Analytics per team
    lineup_analytics = {"home": [], "away": []}
    for tk in ["home", "away"]:
        for l_tuple, st in lineup_raw[tk].items():
            if st["rallies"] == 0: continue
            players_list = []
            for num in l_tuple:
                p_info = p_map.get((tk, num), {"name": f"#{num}", "shirt": num, "position": "Oyuncu"})
                players_list.append({
                    "shirt": num,
                    "name": p_info["name"],
                    "position": p_info["position"]
                })

            win_rate = round((st["won"] / st["rallies"]) * 100, 1)
            diff = st["won"] - st["lost"]
            kill_pct = round((st["kills"] / st["attacks"]) * 100, 1) if st["attacks"] > 0 else 0.0
            opp_kill_pct = round((st["opp_kills"] / st["opp_attacks"]) * 100, 1) if st["opp_attacks"] > 0 else 0.0

            lineup_analytics[tk].append({
                "lineup_key": "-".join(map(str, l_tuple)),
                "players": players_list,
                "rallies": st["rallies"],
                "won": st["won"],
                "lost": st["lost"],
                "diff": diff,
                "win_rate": win_rate,
                "kills": st["kills"],
                "attacks": st["attacks"],
                "kill_pct": kill_pct,
                "opp_kills": st["opp_kills"],
                "opp_attacks": st["opp_attacks"],
                "opp_kill_pct": opp_kill_pct,
                "digs": st["digs"],
                "blocks": st["blocks"]
            })

        lineup_analytics[tk].sort(key=lambda x: -x["rallies"])

    players_result = {"home": [], "away": []}
    for (tk, num), st in all_player_stats.items():
        meta = p_map.get((tk, num), {
            "name": f"Oyuncu #{num}",
            "firstName": "",
            "lastName": f"#{num}",
            "shirt": num,
            "team": parsed[f"{tk}_team"]["name"],
            "team_key": tk,
            "position": "Oyuncu",
            "position_id": 1,
            "code": str(num),
            "isForeign": False
        })
        
        att = st["attack"]
        if att["total"] > 0:
            att["kill_pct"] = round((att["kills"] / att["total"]) * 100, 1)
            att["eff_pct"] = round(((att["kills"] - att["errors"] - att["blocked"]) / att["total"]) * 100, 1)

        srv = st["serve"]
        if srv["total"] > 0:
            srv["ace_pct"] = round((srv["aces"] / srv["total"]) * 100, 1)

        rec = st["reception"]
        if rec["total"] > 0:
            rec["pos_pct"] = round((rec["pos"] / rec["total"]) * 100, 1)
            rec["perf_pct"] = round((rec["perf"] / rec["total"]) * 100, 1)

        set_st = st["setting"]
        if set_st["total"] > 0:
            set_st["assist_pct"] = round((set_st["assists"] / set_st["total"]) * 100, 1)
            set_st["eff_pct"] = round(((set_st["assists"] - set_st["errors"]) / set_st["total"]) * 100, 1)

        d_tot = st["dig_total"]
        st["dig_pct"] = round((st["digs"] / d_tot) * 100, 1) if d_tot > 0 else 0.0

        # W/L (+/-) Rating: Points - Blocked - Attack Errors - Serve Errors - Reception Errors
        wl = st["points"] - att["blocked"] - att["errors"] - srv["errors"] - rec["errors"]

        # Per-Set Breakdown Dictionary
        by_set_dict = {}
        for set_idx in range(len(sets)):
            s_num = set_idx + 1
            s_st = set_player_stats[s_num][(tk, num)]
            
            s_att = dict(s_st["attack"])
            if s_att["total"] > 0:
                s_att["kill_pct"] = round((s_att["kills"] / s_att["total"]) * 100, 1)
                s_att["eff_pct"] = round(((s_att["kills"] - s_att["errors"] - s_att["blocked"]) / s_att["total"]) * 100, 1)
            else:
                s_att["kill_pct"] = 0.0
                s_att["eff_pct"] = 0.0

            s_srv = dict(s_st["serve"])
            if s_srv["total"] > 0:
                s_srv["ace_pct"] = round((s_srv["aces"] / s_srv["total"]) * 100, 1)
            else:
                s_srv["ace_pct"] = 0.0

            s_rec = dict(s_st["reception"])
            if s_rec["total"] > 0:
                s_rec["pos_pct"] = round((s_rec["pos"] / s_rec["total"]) * 100, 1)
                s_rec["perf_pct"] = round((s_rec["perf"] / s_rec["total"]) * 100, 1)
            else:
                s_rec["pos_pct"] = 0.0
                s_rec["perf_pct"] = 0.0

            s_set = dict(s_st["setting"])
            if s_set["total"] > 0:
                s_set["assist_pct"] = round((s_set["assists"] / s_set["total"]) * 100, 1)
                s_set["eff_pct"] = round(((s_set["assists"] - s_set["errors"]) / s_set["total"]) * 100, 1)
            else:
                s_set["assist_pct"] = 0.0
                s_set["eff_pct"] = 0.0

            s_d_tot = s_st["dig_total"]
            s_dig_pct = round((s_st["digs"] / s_d_tot) * 100, 1) if s_d_tot > 0 else 0.0

            s_wl = s_st["points"] - s_att["blocked"] - s_att["errors"] - s_srv["errors"] - s_rec["errors"]

            by_set_dict[str(s_num)] = {
                "points": s_st["points"],
                "wl": s_wl,
                "attack": s_att,
                "serve": s_srv,
                "reception": s_rec,
                "block": dict(s_st["block"]),
                "setting": s_set,
                "digs": s_st["digs"],
                "dig_errors": s_st["dig_errors"],
                "dig_total": s_st["dig_total"],
                "dig_pct": s_dig_pct
            }

        player_entry = {
            **meta,
            "points": st["points"],
            "wl": wl,
            "attack": att,
            "serve": srv,
            "reception": rec,
            "block": st["block"],
            "setting": set_st,
            "digs": st["digs"],
            "dig_errors": st["dig_errors"],
            "dig_total": st["dig_total"],
            "dig_pct": st["dig_pct"],
            "sets_played_count": len(st["sets_played"]),
            "sets_played": sorted(list(st["sets_played"])),
            "by_set": by_set_dict
        }
        players_result[tk].append(player_entry)

    players_result["home"].sort(key=lambda x: -x["points"])
    players_result["away"].sort(key=lambda x: -x["points"])

    def _set_score(s):
        off = s.get("final_score_official") or {}
        if isinstance(off.get("home"), int) and isinstance(off.get("away"), int) and (off["home"] > 0 or off["away"] > 0):
            return {"home": off["home"], "away": off["away"]}
        return s["final_score_calculated"]

    for tk in ["home", "away"]:
        tst = team_stats[tk]
        set_won_points = sum([_set_score(s)[tk] for s in sets])
        earned_points = tst["attack"]["kills"] + tst["serve"]["aces"] + tst["block"]["points"]
        tst["opp_errors"] = max(0, set_won_points - earned_points)
        tst["points"] = set_won_points

        att = tst["attack"]
        if att["total"] > 0:
            att["kill_pct"] = round((att["kills"] / att["total"]) * 100, 1)
            att["eff_pct"] = round(((att["kills"] - att["errors"] - att["blocked"]) / att["total"]) * 100, 1)

        srv = tst["serve"]
        if srv["total"] > 0:
            srv["ace_pct"] = round((srv["aces"] / srv["total"]) * 100, 1)

        rec = tst["reception"]
        if rec["total"] > 0:
            rec["pos_pct"] = round((rec["pos"] / rec["total"]) * 100, 1)
            rec["perf_pct"] = round((rec["perf"] / rec["total"]) * 100, 1)

        t_set = tst["setting"]
        if t_set["total"] > 0:
            t_set["assist_pct"] = round((t_set["assists"] / t_set["total"]) * 100, 1)
            t_set["eff_pct"] = round(((t_set["assists"] - t_set["errors"]) / t_set["total"]) * 100, 1)

        t_d_tot = tst["dig_total"]
        tst["dig_pct"] = round((tst["digs"] / t_d_tot) * 100, 1) if t_d_tot > 0 else 0.0

    set_summaries = []
    for s in sets:
        set_summaries.append({
            "set_number": s["set_number"],
            "score": _set_score(s),
            "duration": s.get("duration", 0),
            "start_time": s.get("start_time"),
            "end_time": s.get("end_time"),
            "rallies_count": len(s.get("rallies", [])),
            "starting_lineup": s.get("starting_lineup", {})
        })

    all_players = players_result["home"] + players_result["away"]
    top_scorers = sorted(all_players, key=lambda x: -x["points"])[:5]
    top_attackers = sorted([p for p in all_players if p["attack"]["total"] >= 10], key=lambda x: -x["attack"]["kill_pct"])[:5]
    top_blockers = sorted(all_players, key=lambda x: (-x["block"]["points"], -x["block"]["touches"]))[:5]
    top_servers = sorted(all_players, key=lambda x: -x["serve"]["aces"])[:5]
    top_receivers = sorted([p for p in all_players if p["reception"]["total"] >= 10], key=lambda x: -x["reception"]["pos_pct"])[:5]
    top_setters = sorted([p for p in all_players if p["setting"]["total"] >= 10], key=lambda x: (-x["setting"]["assists"], -x["setting"]["assist_pct"]))[:5]

    return {
        "match_id": MATCH_ID,
        "competition": parsed.get("competition", "VODAFONE SULTANLAR LİGİ"),
        "phase": parsed.get("phase", "1"),
        "round": parsed.get("round", "1"),
        "date": parsed.get("date"),
        "city": parsed.get("city"),
        "hall": parsed.get("hall"),
        "result": {
            "winner": "home" if sum([1 for s in sets if _set_score(s)["home"] > _set_score(s)["away"]]) > sum([1 for s in sets if _set_score(s)["away"] > _set_score(s)["home"]]) else "away",
            "sets_home": sum([1 for s in sets if _set_score(s)["home"] > _set_score(s)["away"]]),
            "sets_away": sum([1 for s in sets if _set_score(s)["away"] > _set_score(s)["home"]])
        },
        "home_team": {
            "name": parsed["home_team"]["name"],
            "short_name": parsed["home_team"]["short_name"],
            "code": parsed["home_team"]["code"],
            "color": parsed["home_team"]["color"],
            "coach": f"{parsed['home_team']['staff'][0]['person']['firstName']} {parsed['home_team']['staff'][0]['person']['lastName']}" if parsed['home_team'].get("staff") else "Giovanni Guidetti"
        },
        "away_team": {
            "name": parsed["away_team"]["name"],
            "short_name": parsed["away_team"]["short_name"],
            "code": parsed["away_team"]["code"],
            "color": parsed["away_team"]["color"],
            "coach": f"{parsed['away_team']['staff'][0]['person']['firstName']} {parsed['away_team']['staff'][0]['person']['lastName']}" if parsed['away_team'].get("staff") else "Lorenzo Micelli"
        },
        "sets": set_summaries,
        "team_stats": team_stats,
        "player_stats": players_result,
        "lineup_analytics": lineup_analytics,
        "leaders": {
            "scorers": top_scorers,
            "setters": top_setters,
            "attackers": top_attackers,
            "blockers": top_blockers,
            "servers": top_servers,
            "receivers": top_receivers
        },
        "challenges": challenges,
        "rallies_by_set": [s.get("rallies", []) for s in sets]
    }

def main():
    print("=" * 70)
    print("VOLLEYBALL STATS CALCULATOR ENGINE (STRICT BLOCKS FIXED)")
    print("=" * 70)

    parsed = load_parsed_data()
    p_map = build_player_map(parsed)
    stats = compute_stats(parsed, p_map)

    OUTPUT_DIR.mkdir(exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(stats, f, ensure_ascii=False, indent=2)

    print(f"\nİstatistikler yeniden kaydedildi: {OUTPUT_FILE}")
    print(f"Maç: {stats['home_team']['name']} {stats['result']['sets_home']} - {stats['result']['sets_away']} {stats['away_team']['name']}")
    print("\nBLOK DÜZELTMESİ SONRASI TAKIM ÖZETİ:")
    print(f"  {stats['home_team']['name']}: {stats['team_stats']['home']['points']} Toplam Sayı | {stats['team_stats']['home']['attack']['kills']} Hücum Sayısı | {stats['team_stats']['home']['block']['points']} DİREKT BLOK SAYISI ({stats['team_stats']['home']['block']['touches']} Dokunma Bloğu) | {stats['team_stats']['home']['serve']['aces']} Ace | {stats['team_stats']['home']['opp_errors']} Rakip Hatası")
    print(f"  {stats['away_team']['name']}: {stats['team_stats']['away']['points']} Toplam Sayı | {stats['team_stats']['away']['attack']['kills']} Hücum Sayısı | {stats['team_stats']['away']['block']['points']} DİREKT BLOK SAYISI ({stats['team_stats']['away']['block']['touches']} Dokunma Bloğu) | {stats['team_stats']['away']['serve']['aces']} Ace | {stats['team_stats']['away']['opp_errors']} Rakip Hatası")

if __name__ == "__main__":
    main()
