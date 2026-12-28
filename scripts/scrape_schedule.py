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


HALL_NORMALIZE = {
    "Sungurlu Mahmut Atalay": "Sungurlu Mahmut Atalay Spor Salonu",
    "Gebze": "Gebze Spor Salonu",
    "Şahinbey": "Şahinbey Spor Salonu",
    "Şehit Mustafa Özel": "Şehit Mustafa Özel Spor Kompleksi",
    "Alanya 100. Yıl Recep Hacıfazlıoğlu": "Alanya 100. Yıl Recep Hacıfazlıoğlu Spor Salonu",
    "Prof. Dr. Veysel Eroğlu": "Prof. Dr. Veysel Eroğlu Spor Salonu",
    "TVF Atatürk Voleybol Kompleksi": "TVF Atatürk Voleybol Spor Kompleksi",
    "Vakıfbank Spor Sarayı": "VakıfBank Spor Sarayı",
    "Eczacıbaşı Spor Salonu": "Eczacıbaşı Spor Kulübü HDI Sigorta Spor Salonu",
    "Cengiz Göllü Voleybol Salonu": "TVF Cengiz Göllü Voleybol Salonu",
}

HALL_CITY_HINTS = {
    "VakıfBank Spor Sarayı": "İstanbul",
    "TVF Burhan Felek Vestel Voleybol Salonu": "İstanbul",
    "Kamil Ocak Spor Salonu": "Gaziantep",
    "Şahinbey Spor Salonu": "Gaziantep",
    "TVF Atatürk Voleybol Spor Kompleksi": "İzmir",
    "TVF Ziraat Bankkart Voleybol Salonu": "Ankara",
    "TVF Cengiz Göllü Voleybol Salonu": "Bursa",
}


def _norm_tr(s):
    return (
        (s or "")
        .replace("İ", "I")
        .replace("ı", "I")
        .replace("i", "I")
        .replace("Ş", "S")
        .replace("ş", "S")
        .replace("Ğ", "G")
        .replace("ğ", "G")
        .replace("Ü", "U")
        .replace("ü", "U")
        .replace("Ö", "O")
        .replace("ö", "O")
        .replace("Ç", "C")
        .replace("ç", "C")
        .upper()
        .strip()
    )


def _clean_hall(hall_str):
    s = (hall_str or "").strip()
    if not s:
        return ""
    s = re.sub(r"^[A-ZÇĞİÖŞÜ\s]+\((.+)\)$", r"\1", s).strip()
    return HALL_NORMALIZE.get(s, s)


def _match_team_key(raw_name, sorted_team_keys):
    nu = _norm_tr(raw_name)
    if not nu:
        return None
    # 1. Exact normalized match
    for k in sorted_team_keys:
        if _norm_tr(k) == nu:
            return k
    # 2. Substring match on real team names (longest-first)
    for k in sorted_team_keys:
        ku = _norm_tr(k)
        if ku in nu or nu in ku:
            return k
    # 3. Token overlap fallback (e.g. "AKEDAŞ ONİKİŞUBAT BELEDİYESPOR" vs "... BELEDİYE SPOR")
    nu_compact = nu.replace(" ", "")
    for k in sorted_team_keys:
        ku_compact = _norm_tr(k).replace(" ", "")
        if ku_compact in nu_compact or nu_compact in ku_compact:
            return k
    return None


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
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            locale="tr-TR",
        )
        page = context.new_page()

        urls = [
            ("results", f"{base_url}/tr/results/"),
            ("schedule", f"{base_url}/tr/schedule/"),
        ]
        for source_kind, url in urls:
            print(f"Navigating to {url} ...")
            page.goto(url, wait_until="domcontentloaded", timeout=45000)
            try:
                page.wait_for_selector('a[href*="/matches/"]', timeout=20000)
            except Exception:
                pass
            page.wait_for_timeout(2000)

            page_items = page.evaluate("""(sourceKind) => {
                const items = [];
                const links = Array.from(document.querySelectorAll('a[href*="/matches/"]'));

                links.forEach(link => {
                    const href = link.getAttribute('href') || '';
                    const matchIdMatch = href.match(/\\/matches\\/(\\d+)/);
                    if (!matchIdMatch) return;
                    const matchId = parseInt(matchIdMatch[1]);

                    const dayGroup = link.closest('.day-group');
                    const dayLabel = dayGroup ? (dayGroup.querySelector('.day-label')?.innerText || '').trim() : '';

                    const roundText = (link.querySelector('.round-box')?.innerText || '').trim();
                    const locationText = (link.querySelector('.location-box')?.innerText || '').trim();
                    const startDateText = (link.querySelector('.start-date')?.innerText || '').trim();

                    const teamNames = Array.from(link.querySelectorAll('.teams .team .name'))
                        .map(el => (el.innerText || '').trim())
                        .filter(Boolean);

                    const matchScores = Array.from(link.querySelectorAll('.match-score .set-score'))
                        .map(el => (el.innerText || '').trim())
                        .filter(s => /^\\d+$/.test(s));

                    const setResults = Array.from(link.querySelectorAll('.sets-score .result')).map(res => {
                        const pts = Array.from(res.querySelectorAll('.set-score'))
                            .map(el => (el.innerText || '').trim());
                        if (pts.length >= 2 && /^\\d+$/.test(pts[0]) && /^\\d+$/.test(pts[1])) {
                            return `${pts[0]}-${pts[1]}`;
                        }
                        return null;
                    }).filter(Boolean);

                    items.push({
                        source: sourceKind,
                        match_id: matchId,
                        dayLabel,
                        roundText,
                        locationText,
                        startDateText,
                        teamNames,
                        matchScores,
                        setResults,
                        cardText: (link.innerText || '').trim()
                    });
                });

                return items;
            }""", source_kind)
            print(f"  -> Extracted {len(page_items)} cards from {url}")
            extracted_matches.extend(page_items)

        browser.close()

    print(f"Extracted {len(extracted_matches)} raw match link cards.")

    sorted_team_keys = sorted(team_meta.keys(), key=len, reverse=True)
    default_t1 = sorted_team_keys[0]
    default_t2 = sorted_team_keys[1] if len(sorted_team_keys) > 1 else default_t1

    # Results come first so finished scores win over schedule entries if a match appears on both
    parsed_list = []
    seen_ids = set()

    for item in extracted_matches:
        m_id = item["match_id"]
        if m_id in seen_ids:
            continue
        seen_ids.add(m_id)

        r_match = re.search(r"(?:Round|Hafta)\s*(\d+)", item.get("roundText") or "", re.IGNORECASE)
        round_str = r_match.group(1) if r_match else "1"
        date_str = item.get("dayLabel") or ""
        hall_str = item.get("locationText") or ""
        time_match = item.get("startDateText") or ""
        if time_match and not re.match(r"^\d{2}:\d{2}$", time_match):
            tm = re.search(r"(\d{2}:\d{2})", time_match)
            time_match = tm.group(1) if tm else ""

        team_names = item.get("teamNames") or []
        home_team_key = _match_team_key(team_names[0], sorted_team_keys) if len(team_names) > 0 else None
        away_team_key = _match_team_key(team_names[1], sorted_team_keys) if len(team_names) > 1 else None

        # Safe fallback ONLY if DOM didn't have .teams .team .name (skip venue/round lines!)
        if not home_team_key or not away_team_key:
            fallback_teams = []
            for l in (item.get("cardText") or "").split("\n"):
                l = l.strip()
                if not l or any(w in l for w in ["Salon", "Saray", "Kompleks", "Round", "Hafta", "View details"]):
                    continue
                k = _match_team_key(l, sorted_team_keys)
                if k and k not in fallback_teams:
                    fallback_teams.append(k)
            if not home_team_key and len(fallback_teams) > 0:
                home_team_key = fallback_teams[0]
            if not away_team_key and len(fallback_teams) > 1:
                away_team_key = fallback_teams[1]

        home_team_key = home_team_key or default_t1
        away_team_key = away_team_key or default_t2

        is_played = False
        sets_home = 0
        sets_away = 0
        set_scores = list(item.get("setResults") or [])
        mscores = item.get("matchScores") or []
        if len(mscores) >= 2:
            d0, d1 = int(mscores[0]), int(mscores[1])
            if (d0 == 3 or d1 == 3) and (d0 + d1 <= 5):
                is_played = True
                sets_home = d0
                sets_away = d1

        winner = "home" if sets_home > sets_away else ("away" if sets_away > sets_home else None)

        card_up = (item.get("cardText") or "").upper()
        if "TRT" in card_up:
            tv_channel = "TRT Spor Yıldız"
        elif "BEIN" in card_up:
            tv_channel = "beIN Sports"
        elif "S SPORT" in card_up:
            tv_channel = "S Sport Plus"
        elif "TVF" in card_up or "YOUTUBE" in card_up:
            tv_channel = "TVF Voleybol TV"
        elif home_team_key in cfg["top_tv_teams"] or away_team_key in cfg["top_tv_teams"]:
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
                    st_hall = _clean_hall(st_data.get("hall") or "")
                    st_city = (st_data.get("city") or "").strip()
                    st_res = st_data.get("result") or {}
                    sh = int(st_res.get("sets_home") or 0)
                    sa = int(st_res.get("sets_away") or 0)
                    if max(sh, sa) >= 3:
                        winner = st_res.get("winner", winner)
                        sets_home = sh
                        sets_away = sa
                        is_played = True
                        if st_data.get("sets"):
                            set_scores = [f"{s['score']['home']}-{s['score']['away']}" for s in st_data["sets"]]
            except Exception:
                pass

        processed = is_played and has_stats

        home_city, home_hall = team_venues.get(home_meta["code"], ("Türkiye", "Spor Salonu"))
        clean_scraped_hall = _clean_hall(hall_str)
        if clean_scraped_hall and clean_scraped_hall.lower() not in ("voleybol salonu", "spor salonu"):
            final_hall = clean_scraped_hall
            final_city = HALL_CITY_HINTS.get(final_hall, home_city)
        elif st_hall and st_hall.lower() not in ("voleybol salonu", "spor salonu"):
            final_hall = st_hall
            final_city = st_city if (st_city and st_city != "Türkiye") else HALL_CITY_HINTS.get(final_hall, home_city)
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
            old = matches_dict[m_id]
            # Keep existing TV channel if explicitly synced from TVF, unless newly played
            if not pm["result"]["is_played"] and old.get("result", {}).get("is_played"):
                sh = int(old["result"].get("sets_home") or 0)
                sa = int(old["result"].get("sets_away") or 0)
                if max(sh, sa) >= 3:
                    pm["result"] = old["result"]
                    pm["sets"] = old.get("sets", pm["sets"])
                    pm["stats_file"] = old.get("stats_file", pm["stats_file"])
                    pm["processed"] = old.get("processed", pm["processed"])
            matches_dict[m_id] = pm

    final_matches = list(matches_dict.values())

    if len(final_matches) > 0:
        with open(output_file, "w", encoding="utf-8") as f:
            json.dump(final_matches, f, ensure_ascii=False, indent=2)
        print(f"Schedule successfully merged and saved ({len(final_matches)} matches) to {output_file}")


if __name__ == "__main__":
    lg = sys.argv[1] if len(sys.argv) > 1 else "sultanlar"
    scrape_full_schedule(lg)
