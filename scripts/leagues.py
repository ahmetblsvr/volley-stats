from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent

LEAGUES = {
    "sultanlar": {
        "key": "sultanlar",
        "name": "Vodafone Sultanlar Ligi",
        "competition": "VODAFONE SULTANLAR LİGİ",
        "base_url": "https://sultanlar.volleystation.com",
        "data_dir": ROOT_DIR / "data" / "sultanlar",
        "raw_dir": ROOT_DIR / "raw_data",
        "top_tv_teams": {
            "VAKIFBANK",
            "FENERBAHÇE MEDICANA",
            "GALATASARAY DAIKIN",
            "ECZACIBAŞI PERON İSTANBUL",
            "BEŞİKTAŞ",
            "TÜRK HAVA YOLLARI",
        },
        "teams": {
            "VAKIFBANK": {"full_name": "VakıfBank Spor Kulübü", "short_name": "VakıfBank", "code": "VAK", "color": "#FFD700", "logo": "assets/logos/vak.png"},
            "BEŞİKTAŞ": {"full_name": "Beşiktaş JK Voleybol", "short_name": "Beşiktaş", "code": "BJK", "color": "#111111", "logo": "assets/logos/bjk.png"},
            "ECZACIBAŞI PERON İSTANBUL": {"full_name": "Eczacıbaşı Peron İstanbul", "short_name": "Eczacıbaşı", "code": "ECZ", "color": "#FF6600", "logo": "assets/logos/ecz.png"},
            "FENERBAHÇE MEDICANA": {"full_name": "Fenerbahçe Medicana Voleybol", "short_name": "Fenerbahçe", "code": "FB", "color": "#002B66", "logo": "assets/logos/fb.png"},
            "GALATASARAY DAIKIN": {"full_name": "Galatasaray Daikin Voleybol", "short_name": "Galatasaray", "code": "GS", "color": "#A90429", "logo": "assets/logos/gs.png"},
            "TÜRK HAVA YOLLARI": {"full_name": "Türk Hava Yolları Spor Kulübü", "short_name": "Türk Hava Yolları", "code": "THY", "color": "#E30613", "logo": "assets/logos/thy.png"},
            "KUZEYBORU": {"full_name": "Kuzeyboru Spor Kulübü", "short_name": "Kuzeyboru", "code": "KUZ", "color": "#0099FF", "logo": "assets/logos/kuz.png"},
            "NİLÜFER BELEDİYESPOR EKER": {"full_name": "Nilüfer Belediyespor Eker Kulübü", "short_name": "Nilüfer Bld.", "code": "NIL", "color": "#009944", "logo": "assets/logos/nil.png"},
            "ARAS KARGO": {"full_name": "Aras Kargo Spor Kulübü", "short_name": "Aras Kargo", "code": "ARS", "color": "#E60000", "logo": "assets/logos/ars.png"},
            "ZEREN SPOR": {"full_name": "Zeren Spor Kulübü", "short_name": "Zeren Spor", "code": "ZER", "color": "#660099", "logo": "assets/logos/zer.png"},
            "GÖZTEPE YUPPO": {"full_name": "Göztepe Yuppo Spor Kulübü", "short_name": "Göztepe", "code": "GOZ", "color": "#FFCC00", "logo": "assets/logos/goz.png"},
            "İLBANK": {"full_name": "İlbank Spor Kulübü", "short_name": "İlbank", "code": "ILB", "color": "#0066CC", "logo": "assets/logos/ilb.png"},
            "MANİSA BÜYÜKŞEHİR BELEDİYE SPOR": {"full_name": "Manisa Büyükşehir Belediye Spor", "short_name": "Manisa Bld.", "code": "MAN", "color": "#008080", "logo": "assets/logos/man.png"},
            "SİNNADA HOTELS AFYON BLD. YÜNTAŞ": {"full_name": "Sinnada Hotels Afyon Bld. Yüntaş", "short_name": "Afyon Bld.", "code": "AFY", "color": "#800080", "logo": "assets/logos/afy.png"},
        },
    },
    "efeler": {
        "key": "efeler",
        "name": "SMS Grup Efeler Ligi",
        "competition": "SMS GRUP EFELER LİGİ",
        "base_url": "https://efeler.volleystation.com",
        "data_dir": ROOT_DIR / "data" / "efeler",
        "raw_dir": ROOT_DIR / "raw_data" / "efeler",
        "top_tv_teams": {
            "ZİRAAT BANKKART",
            "HALKBANK",
            "FENERBAHÇE MEDICANA",
            "GALATASARAY MADEŞ MOBİLYA",
            "SPOR TOTO",
        },
        "teams": {
            "ZİRAAT BANKKART": {"full_name": "Ziraat Bankkart Voleybol", "short_name": "Ziraat Bankkart", "code": "ZIR", "color": "#D90429", "logo": "assets/logos/efeler_zir.png"},
            "HALKBANK": {"full_name": "Halkbank Spor Kulübü", "short_name": "Halkbank", "code": "HLK", "color": "#0055A4", "logo": "assets/logos/efeler_hlk.png"},
            "FENERBAHÇE MEDICANA": {"full_name": "Fenerbahçe Medicana Erkek Voleybol", "short_name": "Fenerbahçe", "code": "FB", "color": "#002B66", "logo": "assets/logos/efeler_fb.png"},
            "GALATASARAY MADEŞ MOBİLYA": {"full_name": "Galatasaray Madeş Mobilya", "short_name": "Galatasaray", "code": "GS", "color": "#A90429", "logo": "assets/logos/efeler_gs.png"},
            "GEBZE BELEDİYESİ SPOR": {"full_name": "Gebze Belediyesi Spor Kulübü", "short_name": "Gebze Bld.", "code": "GEB", "color": "#0EA5E9", "logo": "assets/logos/efeler_geb.png"},
            "SPOR TOTO": {"full_name": "Spor Toto Spor Kulübü", "short_name": "Spor Toto", "code": "SPT", "color": "#1D4ED8", "logo": "assets/logos/efeler_spt.png"},
            "İBB SPOR KULÜBÜ": {"full_name": "İstanbul Büyükşehir Belediyesi SK", "short_name": "İBB Spor", "code": "IBB", "color": "#F97316", "logo": "assets/logos/efeler_ibb.png"},
            "ON HOTELS ALANYA BELEDİYESPOR": {"full_name": "On Hotels Alanya Belediyespor", "short_name": "Alanya Bld.", "code": "ALA", "color": "#EA580C", "logo": "assets/logos/efeler_ala.png"},
            "ALTEKMA": {"full_name": "Altekma Spor Kulübü", "short_name": "Altekma", "code": "ALT", "color": "#0284C7", "logo": "assets/logos/efeler_alt.png"},
            "SULTANBEYLİ BELEDİYE SPOR": {"full_name": "Sultanbeyli Belediye Spor", "short_name": "Sultanbeyli", "code": "SUL", "color": "#0D9488", "logo": "assets/logos/efeler_sul.png"},
            "GAZİANTEP GENÇLİK SPOR": {"full_name": "Gaziantep Gençlik Spor", "short_name": "Gaziantep GS", "code": "GZG", "color": "#DC2626", "logo": "assets/logos/efeler_gzg.png"},
            "AKEDAŞ ONİKİŞUBAT BELEDİYE SPOR": {"full_name": "Akedaş Onikişubat Belediye Spor", "short_name": "Onikişubat", "code": "ONI", "color": "#7C3AED", "logo": "assets/logos/efeler_oni.png"},
            "İSTANBUL GENÇLİK": {"full_name": "İstanbul Gençlik Spor", "short_name": "İstanbul Gençlik", "code": "IGS", "color": "#2563EB", "logo": "assets/logos/efeler_igs.png"},
            "SUNGURLU BELEDİYESİ SPOR": {"full_name": "Sungurlu Belediyesi Spor", "short_name": "Sungurlu Bld.", "code": "SUN", "color": "#16A34A", "logo": "assets/logos/efeler_sun.png"},
        },
    },
}


def get_league_config(league_key="sultanlar"):
    key = (league_key or "sultanlar").lower().strip()
    if key not in LEAGUES:
        raise ValueError(f"Bilinmeyen lig: {league_key}. Geçerli değerler: {list(LEAGUES.keys())}")
    cfg = LEAGUES[key]
    cfg["data_dir"].mkdir(parents=True, exist_ok=True)
    cfg["raw_dir"].mkdir(parents=True, exist_ok=True)
    return cfg


def resolve_leagues(league_arg="all"):
    if (league_arg or "all").lower().strip() == "all":
        return list(LEAGUES.keys())
    return [get_league_config(league_arg)["key"]]
