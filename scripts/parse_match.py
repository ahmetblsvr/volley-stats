import json
import re
from pathlib import Path
from copy import deepcopy

MATCH_ID = 2585651

INPUT_RAW_FILE = Path("raw_data") / f"match_{MATCH_ID}.json"
INPUT_WS_FILE = Path("raw_data") / f"ws_frames_{MATCH_ID}.json"
OUTPUT_FILE = Path("raw_data") / f"parsed_{MATCH_ID}.json"

ROTATION_ZONES = [1, 6, 5, 4, 3, 2]

def load_match_data():
    """
    Loads match metadata and scout data from raw files.
    """
    match_meta = {}
    
    # Try loading from ws_frames first for full metadata
    if INPUT_WS_FILE.exists():
        try:
            with open(INPUT_WS_FILE, "r", encoding="utf-8") as f:
                frames = json.load(f)
                for frame in frames:
                    payload = frame.get("payload", "") if isinstance(frame, dict) else str(frame)
                    if payload.startswith("432"):
                        parsed_arr = json.loads(payload[3:])
                        if isinstance(parsed_arr, list) and len(parsed_arr) > 1 and isinstance(parsed_arr[1], dict):
                            match_meta = parsed_arr[1]
                            break
        except Exception as e:
            print(f"WS Frames okuma hatası: {e}")

    # Fallback / merge with match_{MATCH_ID}.json
    if not match_meta and INPUT_RAW_FILE.exists():
        with open(INPUT_RAW_FILE, "r", encoding="utf-8") as f:
            raw_data = json.load(f)
            if isinstance(raw_data, dict) and isinstance(raw_data.get("data"), list) and raw_data["data"]:
                raw_data = raw_data["data"][0]
            match_meta = raw_data

    return match_meta

def rotate(players):
    """
    Volleyball rotation: 1->6, 6->5, 5->4, 4->3, 3->2, 2->1
    """
    return [players[5], players[0], players[1], players[2], players[3], players[4]]

def apply_substitution(players, substitution):
    player_in = substitution["in"]
    player_out = substitution["out"]
    if player_out in players:
        idx = players.index(player_out)
        players[idx] = player_in
    return players

def apply_libero(players, libero_event, libero_state):
    enters = libero_event["enters"]
    libero = libero_event["libero"]
    player = libero_event["player"]

    if enters:
        if player in players:
            idx = players.index(player)
            players[idx] = libero
            libero_state["libero"] = libero
            libero_state["player"] = player
            libero_state["index"] = idx
    else:
        if libero_state.get("libero") == libero:
            idx = libero_state["index"]
            if idx < len(players) and players[idx] == libero:
                players[idx] = player
            elif libero in players:
                idx = players.index(libero)
                players[idx] = player
            libero_state.clear()
        elif libero in players:
            idx = players.index(libero)
            players[idx] = player

def player_to_position(players):
    return {str(zone): p for zone, p in zip(ROTATION_ZONES, players)}

def correct_rally_winners(events):
    rallies = []
    for event in events:
        if "rally" in event:
            rally = event["rally"]
            rallies.append({
                "winner": rally.get("point"),
                "start_time": rally.get("startTime"),
                "end_time": rally.get("endTime"),
                "corrected": False,
                "challenge": None,
            })
        elif "videoChallenge" in event:
            challenge = event["videoChallenge"]
            if not rallies:
                continue
            previous = rallies[-1]
            ch_team = challenge.get("team")
            ch_resp = challenge.get("response", "wrong")
            ch_score_change = challenge.get("scoreChange", "noChange")

            at_score = challenge.get("atScore", {"home": 0, "away": 0})
            at_h = at_score.get("home", 0) if isinstance(at_score, dict) else 0
            at_a = at_score.get("away", 0) if isinstance(at_score, dict) else 0

            old_score_str = f"{at_h}-{at_a}"
            new_score_str = old_score_str

            if ch_resp == "right" and ch_score_change == "assignToOther":
                old_winner = previous["winner"]
                if old_winner in ("home", "away"):
                    previous["winner"] = "away" if old_winner == "home" else "home"
                    previous["corrected"] = True

                if ch_team == "home":
                    new_score_str = f"{at_h + 1}-{max(0, at_a - 1)}"
                else:
                    new_score_str = f"{max(0, at_h - 1)}-{at_a + 1}"

            previous["challenge"] = {
                "team": ch_team,
                "reason": challenge.get("reason"),
                "response": ch_resp,
                "score_change": ch_score_change,
                "at_score": at_score,
                "old_score": old_score_str,
                "new_score": new_score_str
            }
    return rallies

def process_set(set_data, set_number):
    starting_lineup = set_data.get("startingLineup", {"home": [], "away": []})
    home_players = deepcopy(starting_lineup.get("home", []))
    away_players = deepcopy(starting_lineup.get("away", []))

    home_libero = {}
    away_libero = {}
    home_score = 0
    away_score = 0

    events = set_data.get("events", [])
    corrected_rallies = correct_rally_winners(events)
    rally_index = 0

    coin_toss = set_data.get("coinToss", {})
    serving_team = coin_toss.get("start", {}).get("serve")
    rallies = []

    for event in events:
        if "substitution" in event:
            sub = event["substitution"]
            if sub["team"] == "home":
                home_players = apply_substitution(home_players, sub)
            elif sub["team"] == "away":
                away_players = apply_substitution(away_players, sub)

        if "libero" in event:
            lib = event["libero"]
            if lib["team"] == "home":
                apply_libero(home_players, lib, home_libero)
            elif lib["team"] == "away":
                apply_libero(away_players, lib, away_libero)

        if "rally" not in event:
            continue

        if rally_index >= len(corrected_rallies):
            break

        corrected = corrected_rallies[rally_index]
        rally_index += 1
        winner = corrected["winner"]

        if winner == "home":
            home_score += 1
        elif winner == "away":
            away_score += 1

        rally_data = {
            "rally_no": rally_index,
            "start_time": corrected["start_time"],
            "end_time": corrected["end_time"],
            "winner": winner,
            "corrected_by_challenge": corrected["corrected"],
            "challenge": corrected["challenge"],
            "score": {"home": home_score, "away": away_score},
            "serving_team": serving_team,
            "home_players": deepcopy(home_players),
            "away_players": deepcopy(away_players),
            "home_rotation": player_to_position(home_players),
            "away_rotation": player_to_position(away_players),
        }
        rallies.append(rally_data)

        if serving_team is not None and winner != serving_team:
            if winner == "home":
                home_players = rotate(home_players)
            elif winner == "away":
                away_players = rotate(away_players)
            serving_team = winner

    official_score = set_data.get("score", {})
    calculated_score = {"home": home_score, "away": away_score}
    official = {"home": official_score.get("home"), "away": official_score.get("away")}

    return {
        "set_number": set_number,
        "start_time": set_data.get("startTime"),
        "end_time": set_data.get("endTime"),
        "duration": set_data.get("duration"),
        "starting_lineup": starting_lineup,
        "rallies": rallies,
        "final_score_calculated": calculated_score,
        "final_score_official": official,
        "score_match": calculated_score == official,
    }

def build_output(match_meta):
    scout = match_meta.get("scout", {})
    sets_data = scout.get("sets", [])

    parsed_sets = []
    for set_number, set_data in enumerate(sets_data, start=1):
        parsed_set = process_set(set_data, set_number)
        parsed_sets.append(parsed_set)

    teams = match_meta.get("teams", {})
    home_team_raw = teams.get("home", {})
    away_team_raw = teams.get("away", {})

    output = {
        "match_id": MATCH_ID,
        "competition": match_meta.get("competition", "VODAFONE SULTANLAR LİGİ"),
        "phase": match_meta.get("phase", "1"),
        "round": match_meta.get("round", "1"),
        "match_number": match_meta.get("matchNumber"),
        "date": match_meta.get("startDate"),
        "city": match_meta.get("city", "İstanbul"),
        "country": match_meta.get("country", "TUR"),
        "hall": match_meta.get("hall", "Vakıfbank Spor Sarayı"),
        "home_team": {
            "code": home_team_raw.get("code"),
            "name": home_team_raw.get("name", "VAKIFBANK"),
            "short_name": home_team_raw.get("shortName", "VAK"),
            "captain": home_team_raw.get("captain"),
            "color": home_team_raw.get("color", "#FFD700"),
            "staff": home_team_raw.get("staff", []),
            "players": home_team_raw.get("players", []),
            "reserve": home_team_raw.get("reserve", []),
            "libero": home_team_raw.get("libero", []),
        },
        "away_team": {
            "code": away_team_raw.get("code"),
            "name": away_team_raw.get("name", "BEŞİKTAŞ"),
            "short_name": away_team_raw.get("shortName", "BJK"),
            "captain": away_team_raw.get("captain"),
            "color": away_team_raw.get("color", "#111111"),
            "staff": away_team_raw.get("staff", []),
            "players": away_team_raw.get("players", []),
            "reserve": away_team_raw.get("reserve", []),
            "libero": away_team_raw.get("libero", []),
        },
        "sets": parsed_sets,
        "scout_data": match_meta.get("scoutData", []),
    }
    return output

def main():
    print("=" * 70)
    print("VOLLEY STATION ENRICHED MATCH PARSER")
    print("=" * 70)

    match_meta = load_match_data()
    parsed = build_output(match_meta)

    OUTPUT_FILE.parent.mkdir(exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(parsed, f, ensure_ascii=False, indent=2)

    print(f"\nBaşarıyla kaydedildi: {OUTPUT_FILE}")
    print(f"Ev Sahibi : {parsed['home_team']['name']}")
    print(f"Deplasman : {parsed['away_team']['name']}")
    print(f"Set Sayısı: {len(parsed['sets'])}")
    for s in parsed["sets"]:
        calc = s["final_score_calculated"]
        print(f"  Set {s['set_number']}: {calc['home']}-{calc['away']} ({'OK' if s['score_match'] else 'HATA'})")

if __name__ == "__main__":
    main()