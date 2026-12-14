import sys
import io
import json
import urllib.request
from pathlib import Path
from bs4 import BeautifulSoup

if hasattr(sys.stdout, 'buffer') and not getattr(sys.stdout, '_is_utf8_wrapped', False):
    try:
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
        sys.stdout._is_utf8_wrapped = True
    except Exception:
        pass

MATCHES_FILE = Path("data") / "matches.json"
TVF_URL = "https://tvf.org.tr/lig/sultanlar-ligi?sekme=fikstur"

def norm_team(name):
    if not name:
        return ""
    n = name.upper().strip()
    if 'VAKIF' in n: return 'VAKIFBANK'
    if 'BEŞİKTAŞ' in n: return 'BEŞİKTAŞ'
    if 'ECZACI' in n: return 'ECZACIBAŞI PERON İSTANBUL'
    if 'FENER' in n: return 'FENERBAHÇE MEDICANA'
    if 'GALATA' in n: return 'GALATASARAY DAIKIN'
    if 'TÜRK HAVA' in n or 'THY' in n: return 'TÜRK HAVA YOLLARI'
    if 'KUZEYBORU' in n: return 'KUZEYBORU'
    if 'NİLÜFER' in n: return 'NİLÜFER BELEDİYESPOR EKER'
    if 'ARAS' in n: return 'ARAS KARGO'
    if 'ZEREN' in n: return 'ZEREN SPOR'
    if 'GÖZTEPE' in n: return 'GÖZTEPE YUPPO'
    if 'İLBANK' in n: return 'İLBANK'
    if 'MANİSA' in n: return 'MANİSA BÜYÜKŞEHİR BELEDİYE SPOR'
    if 'AFYON' in n or 'SİNNADA' in n: return 'SİNNADA HOTELS AFYON BLD. YÜNTAŞ'
    return n

def sync_tvf_channels():
    print("=" * 70)
    print("SCRAPING OFFICIAL TVF BROADCAST SCHEDULE & CHANNELS (tvf.org.tr)")
    print("=" * 70)

    req = urllib.request.Request(TVF_URL, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
    try:
        html = urllib.request.urlopen(req, timeout=15).read().decode('utf-8')
    except Exception as e:
        print(f"Error fetching TVF schedule: {e}")
        return False

    soup = BeautifulSoup(html, 'html.parser')
    table = soup.find('table')
    if not table:
        print("No table found on TVF page!")
        return False

    tvf_dict = {}
    current_round = None

    for tr in table.find_all('tr'):
        tds = [td.get_text(strip=True) for td in tr.find_all('td')]
        if not tds:
            continue
        if len(tds) == 1 and 'Hafta' in tds[0]:
            current_round = tds[0].replace('Hafta', '').strip()
            continue
        if len(tds) >= 8:
            date_str = tds[0]
            time_str = tds[1]
            channel = tds[2] if tds[2] and tds[2] != '-' else 'TVF Voleybol TV'
            hall = tds[3]
            home_key = norm_team(tds[4])
            away_key = norm_team(tds[7])

            tvf_dict[(home_key, away_key)] = {
                'round': current_round,
                'date': date_str,
                'time': time_str,
                'channel': channel,
                'hall': hall
            }

    print(f"Successfully extracted {len(tvf_dict)} fixture matches from TVF official site.")

    if not MATCHES_FILE.exists():
        print(f"{MATCHES_FILE} not found!")
        return False

    with open(MATCHES_FILE, "r", encoding="utf-8") as f:
        matches = json.load(f)

    updated_count = 0
    for m in matches:
        h = norm_team(m["home_team"]["name"])
        a = norm_team(m["away_team"]["name"])
        key = (h, a)

        if key in tvf_dict:
            tvf_info = tvf_dict[key]
            old_channel = m.get("tv_channel")
            new_channel = tvf_info["channel"]
            m["tv_channel"] = new_channel

            # Resmi TVF maç saati (maç sonu güncelleme zamanlayıcısı için önemli)
            tvf_time = (tvf_info.get("time") or "").strip()
            if len(tvf_time) == 5 and tvf_time[2] == ":" and tvf_time.replace(":", "").isdigit():
                m["time"] = tvf_time

            if old_channel != new_channel:
                print(f"Match {m['match_id']} ({m['home_team']['name']} vs {m['away_team']['name']}): '{old_channel}' -> '{new_channel}'")
                updated_count += 1
        else:
            if not m.get("tv_channel"):
                m["tv_channel"] = "TVF Voleybol TV"

    with open(MATCHES_FILE, "w", encoding="utf-8") as f:
        json.dump(matches, f, ensure_ascii=False, indent=2)

    print(f"✅ Updated {MATCHES_FILE} successfully! (Changed {updated_count} TV channels)")

    # Also update match_*_stats.json files
    stats_updated = 0
    data_dir = Path("data")
    for m in matches:
        match_id = m["match_id"]
        stats_file = data_dir / f"match_{match_id}_stats.json"
        if stats_file.exists():
            try:
                with open(stats_file, "r", encoding="utf-8") as sf:
                    sdata = json.load(sf)
                sdata["tv_channel"] = m["tv_channel"]
                with open(stats_file, "w", encoding="utf-8") as sf:
                    json.dump(sdata, sf, ensure_ascii=False, indent=2)
                stats_updated += 1
            except Exception as ex:
                print(f"Error updating stats file for match {match_id}: {ex}")

    print(f"✅ Synchronized tv_channel into {stats_updated} match stats files!")
    return True

if __name__ == "__main__":
    sync_tvf_channels()
