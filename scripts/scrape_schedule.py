import sys
import io
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright
from leagues import get_league_config

if hasattr(sys.stdout, 'buffer') and not getattr(sys.stdout, '_is_utf8_wrapped', False):
    try:
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
        sys.stdout._is_utf8_wrapped = True
    except Exception:
        pass


def _norm_tr(s):
    return (s or "").upper().replace("İ", "I").replace("I", "I").strip()


def scrape_full_schedule(league="sultanlar"):
    cfg = get_league_config(league)
    team_meta = cfg["teams"]
    data_dir = cfg["data_dir"]
    output_file = data_dir / "matches.json"
    base_url = cfg["base_url"]

    team_venues = {}
    teams_json_path = data_dir / "teams.json"
    if teams_json_path.exists():
        try:
            tdata = json.loads(teams_json_path.read_text(encoding="utf-8"))
            for t in tdata.values():
                if t.get("code"):
                    team_venues[t["code"]] = (t.get("city", "Türkiye"), t.get("hall", "Spor Salonu"))
        except Exception:
            pass

    print("=" * 70)
    print(f"SCRAPING VOLLEYSTATION {cfg['competition']} SCHEDULE & FIXTURES")
    print("=" * 70)

    extracted_matches = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
        )
        page = context.new_page()

        urls = [
            f"{base_url}/tr/results/",
            f"{base_url}/tr/schedule/",
        ]
        for url in urls:
            print(f"Navigating to {url} ...")
            page.goto(url, wait_until="domcontentloaded", timeout=40000)
            page.wait_for_timeout(4000)

            page_items = page.evaluate("""() => {
                const items = [];
                const links = Array.from(document.querySelectorAll('a[href*="/matches/"]'));

                links.forEach(link => {
                    const href = link.getAttribute('href') || '';
                    const matchIdMatch = href.match(/\\/matches\\/(\\d+)/);
                    if (!matchIdMatch) return;
                    const matchId = parseInt(matchIdMatch[1]);

                    let container = link;
                    for (let i = 0; i < 4; i++) {
                        if (container.parentElement && container.parentElement !== document.body) {
                            if (container.parentElement.innerText.length > 250) break;
                            container = container.parentElement;
                        }
                    }

                    let contextElem = container;
                    let fullText = container.innerText || '';
                    for (let k = 0; k < 6; k++) {
                        if (contextElem.parentElement && contextElem.parentElement !== document.body) {
                            contextElem = contextElem.parentElement;
                            fullText = contextElem.innerText + "\\n" + fullText;
                            if (fullText.length > 1500) break;
                        }
                    }

                    items.push({
                        match_id: matchId,
                        href: href,
                        cardText: container.innerText || '',
                        fullText: fullText
                    });
                });

                return items;
            }""")
            print(f"  -> Extracted {len(page_items)} cards from {url}")
            extracted_matches.extend(page_items)

        browser.close()

    print(f"Extracted {len(extracted_matches)} raw match link cards.")

    # Pre-sort keys longest-first for reliable substring matching
    sorted_team_keys = sorted(team_meta.keys(), key=len, reverse=True)
    default_t1 = sorted_team_keys[0]
    default_t2 = sorted_team_keys[1] if len(sorted_team_keys) > 1 else default_t1

    parsed_list = []
    seen_ids = set()

    for item in extracted_matches:
        m_id = item["match_id"]
        if m_id in seen_ids:
            continue
        seen_ids.add(m_id)

        lines = [l.strip() for l in item["cardText"].split("\n") if l.strip()]
        full_lines = [l.strip() for l in item["fullText"].split("\n") if l.strip()]

        round_str = ""
        date_str = ""
        hall_str = ""

        for fl in lines:
            if "Round" in fl or "Hafta" in fl:
                r_match = re.search(r"(?:Round|Hafta)\s*(\d+)", fl, re.IGNORECASE)
                if r_match:
                    round_str = r_match.group(1)
            elif any(m in fl for m in ["Ekim", "Kasım", "Aralık", "Ocak", "Şubat", "Mart", "Nisan", "Mayıs"]):
                date_str = fl
            elif any(h in fl for h in ["Salon", "Saray", "Kompleks"]):
                hall_str = fl

        if not round_str or not date_str:
            for fl in full_lines:
                if not round_str and ("Round" in fl or "Hafta" in fl):
                    r_match = re.search(r"(?:Round|Hafta)\s*(\d+)", fl, re.IGNORECASE)
                    if r_match:
                        round_str = r_match.group(1)
                if not date_str and any(m in fl for m in ["Ekim", "Kasım", "Aralık", "Ocak", "Şubat", "Mart", "Nisan", "Mayıs"]) and len(fl) < 35:
                    date_str = fl

        teams_found = []
        for l in lines:
            lu = _norm_tr(l)
            if len(lu) < 3:
                continue
            for k in sorted_team_keys:
                ku = _norm_tr(k)
                if ku in lu or lu in ku:
                    if k not in teams_found:
                        teams_found.append(k)
                        break

        home_team_key = teams_found[0] if len(teams_found) > 0 else default_t1
        away_team_key = teams_found[1] if len(teams_found) > 1 else default_t2

        digits = [l for l in lines if l.isdigit()]
        time_match = next((l for l in lines if re.match(r"^\d{2}:\d{2}$", l)), "")

        is_played = False
        sets_home = 0
        sets_away = 0
        set_scores = []

        if len(digits) >= 2:
            d0, d1 = int(digits[0]), int(digits[1])
            if (d0 == 3 or d1 == 3) and (d0 + d1 <= 5):
                is_played = True
                sets_home = d0
                sets_away = d1
                if len(digits) >= 4:
                    score_digits = [int(d) for d in digits[2:]]
                    for i in range(0, len(score_digits) - 1, 2):
                        set_scores.append(f"{score_digits[i]}-{score_digits[i+1]}")

        winner = "home" if sets_home > sets_away else ("away" if sets_away > sets_home else None)

        tv_channel = ""
        for l in lines + full_lines:
            up = l.upper()
            if "TRT" in up:
                tv_channel = "TRT Spor Yıldız"
                break
            elif "TVF" in up or "YOUTUBE" in up:
                tv_channel = "TVF Voleybol TV"
                break
            elif "BEIN" in up:
                tv_channel = "beIN Sports"
                break
            elif "S SPORT" in up:
                tv_channel = "S Sport Plus"
                break

        if not tv_channel:
            if home_team_key in cfg["top_tv_teams"] or away_team_key in cfg["top_tv_teams"]:
                tv_channel = "TRT Spor Yıldız"
            else:
                tv_channel = "TVF Voleybol TV"

        home_meta = team_meta.get(home_team_key, {"full_name": home_team_key, "short_name": home_team_key[:12], "code": home_team_key[:3], "color": "#FFD700"})
        away_meta = team_meta.get(away_team_key, {"full_name": away_team_key, "short_name": away_team_key[:12], "code": away_team_key[:3], "color": "#00E5FF"})

        stats_path = data_dir / f"match_{m_id}_stats.json"
        has_stats = stats_path.exists()
        st_hall = ""
        st_city = ""
        if has_stats:
            try:
                with open(stats_path, "r", encoding="utf-8") as sf:
                    st_data = json.load(sf)
                    st_hall = (st_data.get("hall") or "").strip()
                    st_city = (st_data.get("city") or "").strip()
                    if st_data.get("result"):
                        winner = st_data["result"].get("winner", winner)
                        sets_home = st_data["result"].get("sets_home", sets_home)
                        sets_away = st_data["result"].get("sets_away", sets_away)
                        is_played = True
                        if st_data.get("sets"):
                            set_scores = [f"{s['score']['home']}-{s['score']['away']}" for s in st_data["sets"]]
            except Exception:
                pass

        processed = is_played and has_stats

        home_city, home_hall = team_venues.get(home_meta["code"], ("Türkiye", "Spor Salonu"))
        clean_scraped_hall = re.sub(r"^[A-ZÇĞİÖŞÜ\s]+\((.+)\)$", r"\1", (hall_str or "").strip()).strip()
        if st_hall and st_hall.lower() not in ("voleybol salonu", "spor salonu"):
            final_hall = st_hall
            final_city = st_city if (st_city and st_city != "Türkiye") else home_city
        elif clean_scraped_hall and clean_scraped_hall.lower() not in ("voleybol salonu", "spor salonu"):
            final_hall = clean_scraped_hall
            final_city = home_city
        else:
            final_hall = home_hall
            final_city = home_city

        parsed_list.append({
            "match_id": m_id,
            "competition": cfg["competition"],
            "phase": "1",
            "round": round_str or "1",
            "date": date_str or "2026",
            "time": time_match or ("Oynandı" if is_played else "16:00"),
            "tv_channel": tv_channel,
            "city": final_city,
            "hall": final_hall,
            "home_team": {
                "name": home_team_key,
                "full_name": home_meta["full_name"],
                "short_name": home_meta["short_name"],
                "code": home_meta["code"],
                "color": home_meta["color"],
                "logo": home_meta.get("logo", "")
            },
            "away_team": {
                "name": away_team_key,
                "full_name": away_meta["full_name"],
                "short_name": away_meta["short_name"],
                "code": away_meta["code"],
                "color": away_meta["color"],
                "logo": away_meta.get("logo", "")
            },
            "result": {
                "winner": winner,
                "sets_home": sets_home,
                "sets_away": sets_away,
                "is_played": is_played
            },
            "sets": set_scores,
            "stats_file": f"data/{cfg['key']}/match_{m_id}_stats.json" if has_stats else "",
            "processed": processed
        })

    print(f"Total formatted matches extracted: {len(parsed_list)}")

    existing_matches = []
    if output_file.exists():
        try:
            with open(output_file, "r", encoding="utf-8") as f:
                existing_matches = json.load(f)
        except Exception:
            pass

    matches_dict = {m["match_id"]: m for m in existing_matches}
    for pm in parsed_list:
        m_id = pm["match_id"]
        if m_id not in matches_dict:
            matches_dict[m_id] = pm
        else:
            if matches_dict[m_id].get("result", {}).get("is_played"):
                pm["result"] = matches_dict[m_id]["result"]
                pm["sets"] = matches_dict[m_id].get("sets", pm["sets"])
                pm["stats_file"] = matches_dict[m_id].get("stats_file", pm["stats_file"])
                pm["processed"] = matches_dict[m_id].get("processed", pm["processed"])
            matches_dict[m_id].update(pm)

    final_matches = list(matches_dict.values())

    if len(final_matches) > 0:
        with open(output_file, "w", encoding="utf-8") as f:
            json.dump(final_matches, f, ensure_ascii=False, indent=2)
        print(f"Schedule successfully merged and saved ({len(final_matches)} matches) to {output_file}")


if __name__ == "__main__":
    lg = sys.argv[1] if len(sys.argv) > 1 else "sultanlar"
    scrape_full_schedule(lg)
