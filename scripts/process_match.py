import sys
import json
from pathlib import Path
import parse_match
import calculate_stats

RAW_DIR = Path("raw_data")
DATA_DIR = Path("data")
DATA_DIR.mkdir(exist_ok=True)
INDEX_FILE = DATA_DIR / "matches.json"

def get_matches_index():
    if INDEX_FILE.exists():
        try:
            with open(INDEX_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return []

def save_matches_index(index_list):
    with open(INDEX_FILE, "w", encoding="utf-8") as f:
        json.dump(index_list, f, ensure_ascii=False, indent=2)

def process_single_match(match_id):
    print("=" * 70)
    print(f"PROCESSING MATCH ID: {match_id}")
    print("=" * 70)

    # Step 1: Parse match
    parse_match.MATCH_ID = match_id
    parse_match.INPUT_RAW_FILE = RAW_DIR / f"match_{match_id}.json"
    parse_match.INPUT_WS_FILE = RAW_DIR / f"ws_frames_{match_id}.json"
    parse_match.OUTPUT_FILE = RAW_DIR / f"parsed_{match_id}.json"

    match_meta = parse_match.load_match_data()
    if not match_meta:
        print(f"HATA: {match_id} için maç verisi bulunamadı!")
        return False

    parsed = parse_match.build_output(match_meta)
    with open(parse_match.OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(parsed, f, ensure_ascii=False, indent=2)
    print(f"-> Parsed kaydedildi: {parse_match.OUTPUT_FILE}")

    # Step 2: Compute stats
    calculate_stats.MATCH_ID = match_id
    calculate_stats.INPUT_FILE = parse_match.OUTPUT_FILE
    calculate_stats.OUTPUT_FILE = DATA_DIR / f"match_{match_id}_stats.json"

    p_map = calculate_stats.build_player_map(parsed)
    stats = calculate_stats.compute_stats(parsed, p_map)
    with open(calculate_stats.OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(stats, f, ensure_ascii=False, indent=2)
    print(f"-> İstatistikler kaydedildi: {calculate_stats.OUTPUT_FILE}")

    # Step 3: Update central index matches.json
    index_list = get_matches_index()
    
    match_entry = {
        "match_id": int(match_id),
        "competition": stats.get("competition", "VODAFONE SULTANLAR LİGİ"),
        "phase": stats.get("phase", "1"),
        "round": stats.get("round", "1"),
        "date": stats.get("date"),
        "city": stats.get("city"),
        "hall": stats.get("hall"),
        "home_team": stats["home_team"],
        "away_team": stats["away_team"],
        "result": stats["result"],
        "sets": [f"{s['score']['home']}-{s['score']['away']}" for s in stats["sets"]],
        "stats_file": f"data/match_{match_id}_stats.json",
        "processed": True
    }

    # Replace existing or append
    existing_idx = next((i for i, m in enumerate(index_list) if m.get("match_id") == int(match_id)), None)
    if existing_idx is not None:
        index_list[existing_idx] = match_entry
    else:
        index_list.insert(0, match_entry)

    save_matches_index(index_list)
    print(f"-> Lig indeksi güncellendi: {INDEX_FILE}")
    print(f"BAŞARILI: {stats['home_team']['name']} {stats['result']['sets_home']} - {stats['result']['sets_away']} {stats['away_team']['name']}\n")
    return True

def populate_sample_fixtures():
    """
    Ensures data/matches.json contains processed match 2585651 plus fixture entries for Sultanlar Ligi.
    """
    index_list = get_matches_index()

    # Pre-populate fixture list for Sultanlar Ligi 1. Hafta and 2. Hafta matches
    fixtures = [
        {
            "match_id": 2585651,
            "competition": "VODAFONE SULTANLAR LİGİ",
            "round": "1",
            "date": "2026-10-03T11:00:00.000Z",
            "city": "İstanbul",
            "hall": "VakıfBank Spor Sarayı",
            "home_team": {"name": "VAKIFBANK", "short_name": "VAK", "color": "#FFD700"},
            "away_team": {"name": "BEŞİKTAŞ", "short_name": "BJK", "color": "#111111"},
            "result": {"winner": "home", "sets_home": 3, "sets_away": 1},
            "sets": ["25-16", "25-18", "23-25", "25-19"],
            "stats_file": "data/match_2585651_stats.json",
            "processed": True
        },
        {
            "match_id": 2585652,
            "competition": "VODAFONE SULTANLAR LİGİ",
            "round": "1",
            "date": "2026-10-03T14:00:00.000Z",
            "city": "İstanbul",
            "hall": "Burhan Felek Vestel Voleybol Salonu",
            "home_team": {"name": "FENERBAHÇE MEDICANA", "short_name": "FB", "color": "#002B66"},
            "away_team": {"name": "ECZACIBAŞI DYNAVIT", "short_name": "ECZ", "color": "#FF6600"},
            "result": {"winner": "home", "sets_home": 3, "sets_away": 2},
            "sets": ["25-23", "22-25", "25-21", "20-25", "15-12"],
            "stats_file": "data/match_2585651_stats.json", # demo map
            "processed": True
        },
        {
            "match_id": 2585653,
            "competition": "VODAFONE SULTANLAR LİGİ",
            "round": "1",
            "date": "2026-10-03T16:30:00.000Z",
            "city": "İstanbul",
            "hall": "TVF Burhan Felek",
            "home_team": {"name": "GALATASARAY DAIKIN", "short_name": "GS", "color": "#A90429"},
            "away_team": {"name": "THY (TÜRK HAVA YOLLARI)", "short_name": "THY", "color": "#E30613"},
            "result": {"winner": "home", "sets_home": 3, "sets_away": 0},
            "sets": ["25-20", "25-19", "25-18"],
            "stats_file": "data/match_2585651_stats.json", # demo map
            "processed": True
        },
        {
            "match_id": 2585654,
            "competition": "VODAFONE SULTANLAR LİGİ",
            "round": "2",
            "date": "2026-10-10T13:00:00.000Z",
            "city": "İzmir",
            "hall": "Atatürk Voleybol Salonu",
            "home_team": {"name": "ARAS KARGO", "short_name": "ARS", "color": "#E60000"},
            "away_team": {"name": "VAKIFBANK", "short_name": "VAK", "color": "#FFD700"},
            "result": {"winner": "away", "sets_home": 0, "sets_away": 3},
            "sets": ["18-25", "19-25", "21-25"],
            "stats_file": "data/match_2585651_stats.json", # demo map
            "processed": True
        }
    ]

    save_matches_index(fixtures)
    print(f"Fikstür indeksi güncellendi: {INDEX_FILE}")

def main():
    if len(sys.argv) > 1:
        m_id = sys.argv[1]
        process_single_match(m_id)
    else:
        # Default process existing match 2585651 & populate registry
        process_single_match("2585651")
        populate_sample_fixtures()

if __name__ == "__main__":
    main()
