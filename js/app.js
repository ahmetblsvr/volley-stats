/**
 * Vodafone Sultanlar Ligi & SMS Grup Efeler Ligi — Schedule Hub & Match Analytics Controller
 */

const LEAGUE_CONFIGS = {
  sultanlar: {
    key: 'sultanlar',
    shortName: 'Sultanlar Ligi',
    fullName: 'Vodafone Sultanlar Ligi',
    upperName: 'VODAFONE SULTANLAR LİGİ',
    clubBadge: 'SULTANLAR LİGİ KULÜBÜ',
    defaultCompare: ['FB', 'VAK'],
    dataDir: 'data/sultanlar'
  },
  efeler: {
    key: 'efeler',
    shortName: 'Efeler Ligi',
    fullName: 'SMS Grup Efeler Ligi',
    upperName: 'SMS GRUP EFELER LİGİ',
    clubBadge: 'EFELER LİGİ KULÜBÜ',
    defaultCompare: ['ZIR', 'HLK'],
    dataDir: 'data/efeler'
  }
};

function getInitialLeague() {
  try {
    const params = new URLSearchParams(window.location.search);
    const q = (params.get('league') || '').toLowerCase().trim();
    if (q && LEAGUE_CONFIGS[q]) return q;
    const saved = (localStorage.getItem('volley_stats_league') || '').toLowerCase().trim();
    if (saved && LEAGUE_CONFIGS[saved]) return saved;
  } catch (_) {}
  return 'sultanlar';
}

let activeLeague = getInitialLeague();

function getLeagueCfg(key = activeLeague) {
  return LEAGUE_CONFIGS[key] || LEAGUE_CONFIGS.sultanlar;
}

function getLeagueDataDir(key = activeLeague) {
  return getLeagueCfg(key).dataDir;
}

function bindEmbeddedLeagueGlobals(leagueKey) {
  const bundle = window.EMBEDDED_LEAGUES && window.EMBEDDED_LEAGUES[leagueKey];
  if (!bundle) return false;
  window.EMBEDDED_TEAMS = bundle.teams || {};
  window.EMBEDDED_MATCHES = bundle.matches || [];
  window.EMBEDDED_PLAYER_NAMES = bundle.player_names || {};
  window.EMBEDDED_STATS = bundle.stats || {};
  return true;
}

const _loadedBundleVersions = {};

async function ensureLeagueBundleLoaded(leagueKey) {
  let liveHash = null;
  if (window.location.protocol !== 'file:') {
    try {
      const vRes = await fetch(`data/${leagueKey}/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (vRes.ok) {
        const vData = await vRes.json();
        if (vData && vData.hash) liveHash = vData.hash;
        if (vData && vData.updated_at) updateFooterLastSync(vData.updated_at);
      }
    } catch (_) {}
  }

  const alreadyHasBundle = !!(window.EMBEDDED_LEAGUES && window.EMBEDDED_LEAGUES[leagueKey]);
  if (alreadyHasBundle && (!liveHash || _loadedBundleVersions[leagueKey] === liveHash)) {
    bindEmbeddedLeagueGlobals(leagueKey);
    return true;
  }

  return new Promise((resolve) => {
    const bust = liveHash || Date.now();
    const src = `data/${leagueKey}/embedded_stats.js?v=${encodeURIComponent(bust)}`;
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => {
      if (liveHash) _loadedBundleVersions[leagueKey] = liveHash;
      bindEmbeddedLeagueGlobals(leagueKey);
      resolve(true);
    };
    script.onerror = () => {
      bindEmbeddedLeagueGlobals(leagueKey);
      resolve(alreadyHasBundle);
    };
    document.head.appendChild(script);
  });
}

function updateFooterLastSync(isoStr) {
  const el = document.getElementById('footerLastSync');
  if (!el || !isoStr) return;
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return;
    const formatted = d.toLocaleString('tr-TR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    el.textContent = `Son güncelleme: ${formatted}`;
    el.style.display = 'inline-flex';
  } catch (_) {}
}

function applyLeagueBranding() {
  const cfg = getLeagueCfg();
  document.title = `SetLine — ${cfg.shortName} | Fikstür & İstatistikler`;
  document.body.setAttribute('data-league', cfg.key);

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setText('scheduleHeroTitle', `${cfg.fullName} Fikstürü & Maç Merkezi`);
  setText('standingsCardTitle', `🏆 ${cfg.shortName} Puan Durumu`);
  setText('leagueStatsCardTitle', `📊 ${cfg.shortName} İstatistik Merkezi`);
  setText('teamsDirCardTitle', `🛡️ ${cfg.fullName} Kulüpleri (14 Takım)`);
  setText('playersLeagueBadge', cfg.upperName);
  setText('teamHeroLeagueBadge', cfg.clubBadge);

  document.querySelectorAll('#leagueSwitcher .league-switch-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-league') === cfg.key);
  });
}

window.switchLeague = async function(leagueKey) {
  if (!LEAGUE_CONFIGS[leagueKey] || leagueKey === activeLeague) return;
  activeLeague = leagueKey;

  try {
    localStorage.setItem('volley_stats_league', leagueKey);
    const url = new URL(window.location.href);
    url.searchParams.set('league', leagueKey);
    window.history.replaceState(null, '', url.toString());
  } catch (_) {}

  applyLeagueBranding();

  // Reset per-league state & dynamic select dropdowns
  matchesIndex = [];
  teamsDictionary = {};
  currentMatchId = null;
  matchData = null;
  hubRoundFilter = 'all';
  hubSearchQuery = '';
  const hubSearchInput = document.getElementById('hubSearchInput');
  const hubSearchClear = document.getElementById('hubSearchClear');
  if (hubSearchInput) hubSearchInput.value = '';
  if (hubSearchClear) hubSearchClear.style.display = 'none';

  const cfg = getLeagueCfg();
  window._lsFilters = { category: 'all', team: 'all', team2: 'all', pos: 'all', minSets: 0 };
  window._tcState = { team1: cfg.defaultCompare[0], team2: cfg.defaultCompare[1], pos: 'all', metric: 'points' };

  ['lsTeamFilter', 'lsTeam2Filter', 'leaguePlayerTeamSelect'].forEach(selId => {
    const el = document.getElementById(selId);
    if (el) {
      while (el.options.length > 1) el.remove(1);
      el.value = 'all';
      if (selId === 'lsTeam2Filter') el.style.display = 'none';
    }
  });
  const lsPos = document.getElementById('lsPosFilter');
  const lsMin = document.getElementById('lsMinSetsFilter');
  if (lsPos) lsPos.value = 'all';
  if (lsMin) lsMin.value = '0';
  document.querySelectorAll('#lsCategoryPills .ls-cat-pill').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-ls-cat') === 'all');
  });

  await ensureLeagueBundleLoaded(leagueKey);
  const keepView = ['schedule', 'standings', 'league-stats', 'teams-dir', 'players-dir'].includes(currentView)
    ? currentView
    : 'schedule';

  await loadMatchesRegistry(keepView);
};

let matchesIndex = [];
let currentMatchId = null;
let matchData = null;

let currentView = 'schedule'; // 'schedule' or 'match'
let currentTab = 'overview';
let activeTeamFilter = 'all';
let activeSetFilter = 'all';
let activeSubtab = 'all';

let hubRoundFilter = 'all';
let hubStatusFilter = 'all';
let hubTabFilter = 'results'; // 'results', 'upcoming', 'all'
let hubSearchQuery = '';

let sortColumn = 'points';
let sortAscending = false;

let teamChartInstance = null;
let momentumChartInstance = null;

let teamsDictionary = {};

// Helper functions for Team Names (Full Name, Short Name, Abbreviation Code)
function toTurkishUpper(str) {
  if (!str) return '';
  return String(str)
    .replace(/i/g, 'İ')
    .replace(/ı/g, 'I')
    .replace(/ç/g, 'Ç')
    .replace(/ğ/g, 'Ğ')
    .replace(/ö/g, 'Ö')
    .replace(/ş/g, 'Ş')
    .replace(/ü/g, 'Ü')
    .toUpperCase()
    .trim();
}

const TEAM_CODE_ALIASES = {
  // Sultanlar Ligi aliases & VolleyStation numeric team IDs
  'NBS': 'NIL',
  'NIL': 'NIL',
  'NİL': 'NIL',
  '25688': 'NIL',
  'NILUFER': 'NIL',
  'NİLÜFER': 'NIL',
  'NILUFER BELEDIYESPOR': 'NIL',
  'NİLÜFER BELEDİYESPOR': 'NIL',
  'NİLÜFER BELEDİYESPOR EKER': 'NIL',
  'NİLÜFER BLD.': 'NIL',
  'NILUFER BLD.': 'NIL',
  'ZER': 'ZER',
  'ZRN': 'ZER',
  '28388': 'ZER',
  'ZEREN': 'ZER',
  'ZEREN SPOR': 'ZER',
  'GOZ': 'GOZ',
  'GÖZ': 'GOZ',
  '22125': 'GOZ',
  'GOZTEPE': 'GOZ',
  'GÖZTEPE': 'GOZ',
  'GÖZTEPE YUPPO': 'GOZ',
  'ILB': 'ILB',
  'İLB': 'ILB',
  '23773': 'ILB',
  'ILBANK': 'ILB',
  'İLBANK': 'ILB',
  'VKF': 'VAK',
  'VAK': 'VAK',
  '27593': 'VAK',
  'VAKIFBANK': 'VAK',
  'FEN': 'FB',
  'FB': 'FB',
  '20759': 'FB',
  '6874': 'FB',
  'FENERBAHÇE': 'FB',
  'FENERBAHCE': 'FB',
  'FENERBAHÇE MEDICANA': 'FB',
  'FENERBAHCE MEDICANA': 'FB',
  'GAL': 'GS',
  'GS': 'GS',
  '21190': 'GS',
  '7521': 'GS',
  'GALATASARAY': 'GS',
  'GALATASARAY DAIKIN': 'GS',
  'GALATASARAY DAİKİN': 'GS',
  'GALATASARAY MADEŞ MOBİLYA': 'GS',
  'GALATASARAY MADES MOBILYA': 'GS',
  'MBB': 'MAN',
  'MAN': 'MAN',
  '91852': 'MAN',
  'MANISA': 'MAN',
  'MANİSA': 'MAN',
  'MANISA BBSK': 'MAN',
  'MANİSA BÜYÜKŞEHİR BELEDİYE SPOR': 'MAN',
  'AFY': 'AFY',
  '92608': 'AFY',
  'AFYON': 'AFY',
  'SİNNADA HOTELS AFYON BLD. YÜNTAŞ': 'AFY',
  'ASK': 'ARS',
  'ARS': 'ARS',
  '15409': 'ARS',
  'ARAS': 'ARS',
  'ARAS KARGO': 'ARS',
  'KBR': 'KUZ',
  'KUZ': 'KUZ',
  '24862': 'KUZ',
  'KUZEYBORU': 'KUZ',
  'BJK': 'BJK',
  '1867': 'BJK',
  'BESIKTAS': 'BJK',
  'BEŞİKTAŞ': 'BJK',
  'ECZ': 'ECZ',
  '19592': 'ECZ',
  'ECZACIBASI': 'ECZ',
  'ECZACIBAŞI': 'ECZ',
  'ECZACIBAŞI PERON İSTANBUL': 'ECZ',
  'THY': 'THY',
  '26766': 'THY',
  'TURK HAVA YOLLARI': 'THY',
  'TÜRK HAVA YOLLARI': 'THY',
  'SAY': 'SAR',
  'SAR': 'SAR',
  'SARIYER': 'SAR',
  'SIG': 'SIG',
  'SİG': 'SIG',
  'SIGORTA': 'SIG',
  'SİGORTA SHOP': 'SIG',
  // Efeler Ligi aliases & VolleyStation numeric team IDs
  'ZIR': 'ZIR',
  'ZİR': 'ZIR',
  'ZRB': 'ZIR',
  'ZBK': 'ZIR',
  '14686': 'ZIR',
  'ZIRAAT': 'ZIR',
  'ZİRAAT': 'ZIR',
  'ZIRAAT BANKKART': 'ZIR',
  'ZİRAAT BANKKART': 'ZIR',
  'HLK': 'HLK',
  'HAL': 'HLK',
  '12215': 'HLK',
  'HALKBANK': 'HLK',
  'GEB': 'GEB',
  'GZB': 'GEB',
  '10514': 'GEB',
  'GEBZE': 'GEB',
  'GEBZE BELEDIYESI': 'GEB',
  'GEBZE BELEDİYESİ SPOR': 'GEB',
  'SPT': 'SPT',
  'STP': 'SPT',
  '11451': 'SPT',
  'SPOR TOTO': 'SPT',
  'IBB': 'IBB',
  'İBB': 'IBB',
  '9362': 'IBB',
  'IBB SPOR': 'IBB',
  'İBB SPOR KULÜBÜ': 'IBB',
  'ALA': 'ALA',
  'ALN': 'ALA',
  '1528': 'ALA',
  'ALANYA': 'ALA',
  'ON HOTELS ALANYA BELEDİYESPOR': 'ALA',
  'ALT': 'ALT',
  '4337': 'ALT',
  'ALTEKMA': 'ALT',
  'SUL': 'SUL',
  '94541': 'SUL',
  'SULTANBEYLI': 'SUL',
  'SULTANBEYLİ': 'SUL',
  'SULTANBEYLİ BELEDİYE SPOR': 'SUL',
  'GZG': 'GZG',
  'GGS': 'GZG',
  'GAZ': 'GZG',
  '8880': 'GZG',
  'GAZIANTEP': 'GZG',
  'GAZİANTEP': 'GZG',
  'GAZİANTEP GENÇLİK SPOR': 'GZG',
  'ONI': 'ONI',
  'ONİ': 'ONI',
  'ONS': 'ONI',
  'AOB': 'ONI',
  'AKEDAS': 'ONI',
  'AKEDAŞ': 'ONI',
  'ONIKISUBAT': 'ONI',
  'ONİKİŞUBAT': 'ONI',
  '93925': 'ONI',
  'AKEDAŞ ONİKİŞUBAT BELEDİYE SPOR': 'ONI',
  'AKEDAŞ ONİKİŞUBAT BELEDİYESPOR': 'ONI',
  'IGS': 'IGS',
  'İGS': 'IGS',
  '13898': 'IGS',
  'ISTANBUL GENCLIK': 'IGS',
  'İSTANBUL GENÇLİK': 'IGS',
  'İSTANBUL GENÇLİK SPOR': 'IGS',
  'ISTANBUL GENCLIK SPOR': 'IGS',
  'SUN': 'SUN',
  '9549': 'SUN',
  'SUNGURLU': 'SUN',
  'SUNGURLU BELEDİYE SPOR': 'SUN',
  'SUNGURLU BELEDİYESİ SPOR': 'SUN'
};

function getTeamMeta(teamNameOrObj) {
  let rawName = '';
  let objCode = '';
  let objShort = '';
  if (typeof teamNameOrObj === 'object' && teamNameOrObj) {
    rawName = teamNameOrObj.name || teamNameOrObj.full_name || teamNameOrObj.short_name || '';
    objCode = String(teamNameOrObj.code || '');
    objShort = String(teamNameOrObj.short_name || '');
  } else if (typeof teamNameOrObj === 'string') {
    rawName = teamNameOrObj;
  }
  if (!rawName && !objCode && !objShort) return { name: '', full_name: '', short_name: '', code: '' };

  const dict = (teamsDictionary && Object.keys(teamsDictionary).length > 0) 
    ? teamsDictionary 
    : ((typeof window !== 'undefined' && window.EMBEDDED_TEAMS) || {});

  const normName = toTurkishUpper(rawName);
  const normCodeRaw = toTurkishUpper(objCode);
  const normShortRaw = toTurkishUpper(objShort);

  // Resolve canonical code via alias table (prefer code, then short_name, then full name)
  const candidateCodes = [];
  [normCodeRaw, normShortRaw, normName].forEach(val => {
    if (!val) return;
    if (TEAM_CODE_ALIASES[val]) {
      candidateCodes.push(toTurkishUpper(TEAM_CODE_ALIASES[val]));
    }
    candidateCodes.push(val);
  });

  const dictEntries = Object.values(dict);

  // 1. Exact code match in dictionary (checking aliased codes first)
  for (const cand of candidateCodes) {
    const candCanon = TEAM_CODE_ALIASES[cand] || cand;
    for (const meta of dictEntries) {
      if (!meta || !meta.code) continue;
      const mCode = toTurkishUpper(meta.code);
      const mCanon = TEAM_CODE_ALIASES[mCode] || mCode;
      if (mCode === cand || mCanon === candCanon) {
        return meta;
      }
    }
  }

  // 2. Exact name / full_name / short_name match in dictionary
  if (normName) {
    if (dict[normName]) return dict[normName];
    for (const meta of dictEntries) {
      if (!meta) continue;
      const mNames = [meta.name, meta.full_name, meta.short_name].filter(Boolean).map(toTurkishUpper);
      if (mNames.includes(normName)) return meta;
    }
  }

  // 3. Safe substring match ONLY on real team names (min 5 chars; NEVER match short 3-letter codes like ALA inside GALATASARAY)
  if (normName && normName.length >= 5) {
    for (const meta of dictEntries) {
      if (!meta) continue;
      const mNames = [meta.name, meta.full_name, meta.short_name].filter(Boolean).map(toTurkishUpper);
      for (const mn of mNames) {
        if (mn.length >= 5 && (normName.includes(mn) || mn.includes(normName))) {
          return meta;
        }
      }
    }
  }

  // Fallback
  const fallbackCode = (TEAM_CODE_ALIASES[normCodeRaw] || TEAM_CODE_ALIASES[normShortRaw] || TEAM_CODE_ALIASES[normName] || normCodeRaw || (rawName ? rawName.slice(0, 3).toUpperCase() : 'TAK'));
  return {
    name: rawName,
    full_name: (typeof teamNameOrObj === 'object' && teamNameOrObj.full_name) || rawName,
    short_name: (typeof teamNameOrObj === 'object' && teamNameOrObj.short_name) || rawName,
    code: fallbackCode
  };
}

function getTeamFullName(teamNameOrObj) {
  const meta = getTeamMeta(teamNameOrObj);
  return meta.full_name || meta.short_name || meta.name;
}

function getTeamShortName(teamNameOrObj) {
  const meta = getTeamMeta(teamNameOrObj);
  return meta.short_name || meta.name;
}

function getTeamCode(teamNameOrObj) {
  const meta = getTeamMeta(teamNameOrObj);
  return meta.code || (meta.short_name ? meta.short_name.slice(0, 3).toUpperCase() : meta.name.slice(0, 3).toUpperCase());
}

function getTeamCoach(teamNameOrObj) {
  const meta = getTeamMeta(teamNameOrObj);
  return meta.coach || 'Başantrenör Bilinmiyor';
}

function isPlaceholderPlayer(p) {
  if (!p || !p.name) return true;
  return /^(oyuncu|player)\s*#?\d+$/i.test(String(p.name).trim());
}

function getPlayerNameMeta(rawName) {
  if (!rawName) return { full_name: '', short_name: '', shirt_name: '' };
  const cleanKey = String(rawName).trim();
  
  const dict = (typeof window !== 'undefined' && window.EMBEDDED_PLAYER_NAMES) || (typeof playerNamesDictionary !== 'undefined' ? playerNamesDictionary : {});
  
  if (dict[cleanKey]) return dict[cleanKey];

  const normKey = toTurkishUpper(cleanKey);
  for (const k in dict) {
    if (toTurkishUpper(k) === normKey) return dict[k];
  }

  const parts = cleanKey.split(/\s+/);
  if (parts.length > 2) {
    const short_name = `${parts[0]} ${parts[parts.length - 1]}`;
    const shirt_name = parts[parts.length - 1];
    return { full_name: cleanKey, short_name, shirt_name };
  }

  return {
    full_name: cleanKey,
    short_name: cleanKey,
    shirt_name: parts.length > 1 ? parts[parts.length - 1] : cleanKey
  };
}

function getPlayerShortName(rawName) {
  return getPlayerNameMeta(rawName).short_name;
}

function getPlayerShirtName(rawName) {
  return getPlayerNameMeta(rawName).shirt_name;
}

function getPlayerFullName(rawName) {
  return getPlayerNameMeta(rawName).full_name;
}

function isMatchPlayed(m) {
  if (!m) return false;
  const matchId = m.match_id || m.id;

  if (typeof window !== 'undefined' && window.EMBEDDED_STATS && window.EMBEDDED_STATS[matchId]) {
    return true;
  }

  if (m.result) {
    if (m.result.is_played === true) return true;
    if (typeof m.result.sets_home === 'number' && typeof m.result.sets_away === 'number' && (m.result.sets_home > 0 || m.result.sets_away > 0)) {
      return true;
    }
  }

  if (typeof m.home_score === 'number' && typeof m.away_score === 'number' && (m.home_score > 0 || m.away_score > 0)) {
    return true;
  }

  if (m.status === 'finished' || m.status === 'played' || m.status === 'completed') {
    return true;
  }

  return false;
}

function getMatchScore(m) {
  if (!m) return { home: 0, away: 0, winner: 'none' };
  let home = 0;
  let away = 0;

  if (m.result && typeof m.result.sets_home === 'number' && typeof m.result.sets_away === 'number') {
    home = m.result.sets_home;
    away = m.result.sets_away;
  } else if (typeof m.home_score === 'number' && typeof m.away_score === 'number') {
    home = m.home_score;
    away = m.away_score;
  } else if (typeof m.score_home === 'number' && typeof m.score_away === 'number') {
    home = m.score_home;
    away = m.score_away;
  } else {
    const matchId = m.match_id || m.id;
    if (matchId && matchesIndex && matchesIndex.length > 0) {
      const reg = matchesIndex.find(x => x.id === matchId || x.match_id === matchId);
      if (reg && reg.result && typeof reg.result.sets_home === 'number' && typeof reg.result.sets_away === 'number') {
        home = reg.result.sets_home;
        away = reg.result.sets_away;
      }
    }
  }

  const winner = home > away ? 'home' : (away > home ? 'away' : 'none');
  return { home, away, winner };
}

function sanitizeLogoSlug(str) {
  if (!str) return '';
  return str.toLowerCase()
    .replace(/göz/g, 'goz')
    .replace(/ilb/g, 'ilb')
    .replace(/nil/g, 'nil')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/i̇/g, 'i')
    .replace(/ı/g, 'i');
}

function getTeamLogoHTML(teamNameOrObj, size = 'sm') {
  const meta = getTeamMeta(teamNameOrObj);
  const code = meta.code || (meta.short_name ? meta.short_name.slice(0, 3).toUpperCase() : 'TAKIM');
  const color = meta.color || '#00F0FF';
  const logoSlug = sanitizeLogoSlug(code);
  const logoUrl = meta.logo || (typeof teamNameOrObj === 'object' && teamNameOrObj.logo) || `assets/logos/${logoSlug}.png`;

  return `
    <div class="team-logo-badge logo-${size}" title="${meta.full_name || meta.name} - Takım Profiline Git" onclick="event.stopPropagation(); selectAndLoadTeam('${code}')" style="cursor:pointer;">
      <img src="${logoUrl}" alt="${meta.short_name || meta.name} Logo" class="team-logo-img" 
           onload="this.style.display='block'; if(this.nextElementSibling) this.nextElementSibling.style.display='none';" 
           onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';" />
      <div class="team-logo-fallback" style="background:${color}; display:none;">${code}</div>
    </div>
  `;
}

function formatBlockTouch(touches) {
  if (!touches || touches === 0) return '0 Sektirme';
  return `${touches} Sektirme (Touch)`;
}

// Global Table Scroll Helpers
window.scrollTableLeft = function(btn) {
  const card = btn.closest('.card, .tab-pane, body');
  const target = card ? card.querySelector('.table-responsive') : null;
  if (target) {
    target.scrollBy({ left: -280, behavior: 'smooth' });
  }
};

window.scrollTableRight = function(btn) {
  const card = btn.closest('.card, .tab-pane, body');
  const target = card ? card.querySelector('.table-responsive') : null;
  if (target) {
    target.scrollBy({ left: 280, behavior: 'smooth' });
  }
};

window.scrollTableToColumn = function(btn, colType) {
  const card = btn.closest('.card, .tab-pane, body');
  const target = card ? card.querySelector('.table-responsive') : null;
  if (!target) return;

  if (colType === 'start') {
    target.scrollTo({ left: 0, behavior: 'smooth' });
    return;
  }

  const table = target.querySelector('.data-table');
  if (!table) return;

  let targetTh = null;
  if (colType === 'attack') {
    targetTh = table.querySelector('th[onclick*="att_"]');
  } else if (colType === 'serve') {
    targetTh = table.querySelector('th[onclick*="srv_"]');
  } else if (colType === 'reception') {
    targetTh = table.querySelector('th[onclick*="rec_"]');
  } else if (colType === 'defense') {
    targetTh = table.querySelector('th[onclick*="dig"]') || table.querySelector('th[onclick*="block_"]');
  }

  if (targetTh) {
    const leftPos = targetTh.offsetLeft - 160;
    target.scrollTo({ left: Math.max(0, leftPos), behavior: 'smooth' });
  } else {
    target.scrollTo({ left: 400, behavior: 'smooth' });
  }
};


function initTableDragScroll() {
  const containers = document.querySelectorAll('.table-responsive');
  containers.forEach(container => {
    if (container.dataset.dragInitialized === 'true') return;
    container.dataset.dragInitialized = 'true';

    let isMouseDown = false;
    let startX = 0, startY = 0;
    let scrollLeft = 0, scrollTop = 0;
    let hasDragged = false;

    container.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.target.closest('button, a, select, input')) return;
      isMouseDown = true;
      hasDragged = false;
      container.classList.add('is-dragging');
      startX = e.pageX - container.offsetLeft;
      startY = e.pageY - container.offsetTop;
      scrollLeft = container.scrollLeft;
      scrollTop = container.scrollTop;
    });

    container.addEventListener('mouseleave', () => {
      isMouseDown = false;
      container.classList.remove('is-dragging');
    });

    container.addEventListener('mouseup', () => {
      isMouseDown = false;
      container.classList.remove('is-dragging');
    });

    container.addEventListener('mousemove', (e) => {
      if (!isMouseDown) return;
      const x = e.pageX - container.offsetLeft;
      const y = e.pageY - container.offsetTop;
      const walkX = (x - startX) * 1.4;
      const walkY = (y - startY) * 1.4;

      if (Math.abs(walkX) > 4 || Math.abs(walkY) > 4) {
        hasDragged = true;
      }

      if (hasDragged) {
        e.preventDefault();
        container.scrollLeft = scrollLeft - walkX;
        container.scrollTop = scrollTop - walkY;
      }
    });

    container.addEventListener('click', (e) => {
      if (hasDragged) {
        e.stopImmediatePropagation();
        e.preventDefault();
        hasDragged = false;
      }
    }, true);
  });
}

// Initialize App
// Initialize App
document.addEventListener('DOMContentLoaded', async () => {
  applyLeagueBranding();
  await ensureLeagueBundleLoaded(activeLeague);
  const cfg = getLeagueCfg();
  window._tcState = { team1: cfg.defaultCompare[0], team2: cfg.defaultCompare[1], pos: 'all', metric: 'points' };
  initThemeToggle();
  initMainTopNav();
  initTabNavigation();
  initSubtabNavigation();
  initFilterControls();
  initHubControls();
  initTableDragScroll();
  loadMatchesRegistry();
  initAutoDataRefresh();

  window.addEventListener('hashchange', handleHashChange);
});

// Auto-refresh page when background sync finishes processing a newly ended match
function initAutoDataRefresh() {
  if (window.location.protocol === 'file:') return;

  const knownHashes = {};
  let pendingReload = false;

  const checkVersion = async () => {
    if (document.visibilityState === 'hidden') return;
    const lg = activeLeague;
    try {
      const res = await fetch(`${getLeagueDataDir(lg)}/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.hash) return;
      if (data.updated_at) updateFooterLastSync(data.updated_at);

      if (!(lg in knownHashes)) {
        knownHashes[lg] = data.hash;
      } else if (data.hash !== knownHashes[lg]) {
        pendingReload = true;
      }

      if (pendingReload && !document.body.classList.contains('modal-open')) {
        window.location.reload();
      }
    } catch (_) {
      // Ignore transient network errors
    }
  };

  checkVersion();
  setInterval(checkVersion, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkVersion();
  });
}

function initMainTopNav() {
  const group = document.getElementById('mainTopNavGroup');
  if (group) {
    group.querySelectorAll('.main-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const view = btn.getAttribute('data-main-view');
        showView(view);
      });
    });
  }
}

// View Toggle (Schedule Hub vs Standings vs League Stats vs Teams vs Players vs Match Analytics vs Team Profile)
let lastHandledHash = null;

function setAppHash(newHash) {
  lastHandledHash = newHash;
  if (window.location.hash !== newHash) {
    window.location.hash = newHash;
  }
}

function scrollPageToTop() {
  savedScrollY = 0;
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  requestAnimationFrame(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  });
}

function showView(viewName) {
  currentView = viewName;
  document.querySelectorAll('.view-pane').forEach(v => v.classList.remove('active'));

  const targetView = document.getElementById(`view-${viewName}`);
  if (targetView) targetView.classList.add('active');

  const mainViews = ['schedule', 'standings', 'league-stats', 'teams-dir', 'players-dir'];
  const btnBack = document.getElementById('btnBackToSchedule');
  if (btnBack) {
    btnBack.style.display = !mainViews.includes(viewName) ? 'inline-flex' : 'none';
  }

  // Update top main navigation bar active state
  const mainNavGroup = document.getElementById('mainTopNavGroup');
  if (mainNavGroup) {
    mainNavGroup.querySelectorAll('.main-nav-btn').forEach(btn => {
      if (btn.getAttribute('data-main-view') === viewName) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  if (viewName === 'schedule') {
    setAppHash('#schedule');
    renderHubFixtureGrid();
  } else if (viewName === 'standings') {
    setAppHash('#standings');
    renderStandingsView();
  } else if (viewName === 'league-stats') {
    setAppHash('#league-stats');
    renderLeagueStatsView();
  } else if (viewName === 'teams-dir') {
    setAppHash('#teams');
    renderTeamsDirectoryView();
  } else if (viewName === 'players-dir') {
    setAppHash('#players');
    renderPlayersDirectoryView();
  }

  scrollPageToTop();
}

// Theme Toggle (Default = Light Theme)
function initThemeToggle() {
  const btn = document.getElementById('themeToggle');
  if (!btn) return;

  const applyTheme = (theme) => {
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('volley_stats_theme', theme);
    btn.setAttribute('title', theme === 'light' ? 'Karanlık Temaya Geç' : 'Gündüz Temasına Geç');
    btn.innerHTML = theme === 'light'
      ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`
      : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;
  };

  const initialTheme = localStorage.getItem('volley_stats_theme') || 'light';
  applyTheme(initialTheme);

  btn.addEventListener('click', () => {
    const current = document.body.getAttribute('data-theme') || 'light';
    const nextTheme = current === 'light' ? 'dark' : 'light';
    applyTheme(nextTheme);
  });
}

// Navigation Tabs in Match View
function initTabNavigation() {
  const tabs = document.querySelectorAll('.tab-btn');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');

      const targetTab = tab.getAttribute('data-tab');
      currentTab = targetTab;

      document.querySelectorAll('.tab-pane').forEach(pane => pane.classList.remove('active'));
      const targetPane = document.getElementById(`tab-${targetTab}`);
      if (targetPane) targetPane.classList.add('active');

      if (targetTab === 'overview' && teamChartInstance) {
        teamChartInstance.resize();
      } else if (targetTab === 'momentum') {
        renderMomentumChart(activeMomentumSet || 1);
      } else if (targetTab === 'rotation') {
        renderLineupsTab();
      }
    });
  });
}

// Boxscore Subtabs
function initSubtabNavigation() {
  const subtabs = document.querySelectorAll('.subtab-btn');
  const defaultSortBySubtab = {
    all: 'points',
    attack: 'att_kills',
    serve: 'srv_aces',
    reception: 'rec_total',
    setting: 'set_assists',
    defense: 'block_pts'
  };
  subtabs.forEach(btn => {
    btn.addEventListener('click', () => {
      subtabs.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeSubtab = btn.getAttribute('data-subtab');
      if (defaultSortBySubtab[activeSubtab]) {
        sortColumn = defaultSortBySubtab[activeSubtab];
        sortAscending = false;
      }
      renderBoxscoreTable();
    });
  });
}

// Filter Controls
function initFilterControls() {
  const brandLink = document.getElementById('brandHomeLink');
  if (brandLink) {
    brandLink.addEventListener('click', () => showView('schedule'));
  }

  const btnBack = document.getElementById('btnBackToSchedule');
  if (btnBack) {
    btnBack.addEventListener('click', () => showView('schedule'));
  }

  const teamBtns = document.querySelectorAll('#teamFilterGroup .btn-filter');
  teamBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      teamBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeTeamFilter = btn.getAttribute('data-filter-team');
      renderBoxscoreTable(true);
    });
  });

  const setBtns = document.querySelectorAll('#setFilterGroup .btn-filter');
  setBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      setBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeSetFilter = btn.getAttribute('data-filter-set');
      renderBoxscoreTable(true);
    });
  });

  const courtSetSelect = document.getElementById('courtSetSelect');
  if (courtSetSelect) {
    courtSetSelect.addEventListener('change', (e) => {
      renderCourtView(parseInt(e.target.value));
    });
  }

  const mSetBtns = document.querySelectorAll('#momentumSetFilter .btn-filter');
  mSetBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      mSetBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderMomentumChart(parseInt(btn.getAttribute('data-mset')));
    });
  });

  const matchSelect = document.getElementById('matchSelect');
  if (matchSelect) {
    matchSelect.addEventListener('change', (e) => {
      if (e.target.value) {
        selectAndLoadMatch(parseInt(e.target.value));
      }
    });
  }

  const btnLHome = document.getElementById('btnLineupHome');
  const btnLAway = document.getElementById('btnLineupAway');
  if (btnLHome && btnLAway) {
    btnLHome.addEventListener('click', () => {
      btnLHome.classList.add('active');
      btnLAway.classList.remove('active');
      activeLineupTeam = 'home';
      renderLineupsTab();
    });
    btnLAway.addEventListener('click', () => {
      btnLAway.classList.add('active');
      btnLHome.classList.remove('active');
      activeLineupTeam = 'away';
      renderLineupsTab();
    });
  }

  const modeBtns = document.querySelectorAll('#lineupModeGroup .btn-filter');
  modeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      modeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeLineupMode = btn.getAttribute('data-lineup-mode');
      renderLineupsTab();
    });
  });

  const filterBtns = document.querySelectorAll('#lineupFilterGroup .btn-filter');
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeLineupFilter = btn.getAttribute('data-lineup-filter');
      renderLineupsTab();
    });
  });

  const modalClose = document.getElementById('modalClose');
  const modalOverlay = document.getElementById('playerModal');
  if (modalClose && modalOverlay) {
    modalClose.addEventListener('click', () => closeModal(modalOverlay));
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) closeModal(modalOverlay);
    });
  }

  const lModalClose = document.getElementById('lineupModalClose');
  const lModalOverlay = document.getElementById('lineupModal');
  if (lModalClose && lModalOverlay) {
    lModalClose.addEventListener('click', () => closeModal(lModalOverlay));
    lModalOverlay.addEventListener('click', (e) => {
      if (e.target === lModalOverlay) closeModal(lModalOverlay);
    });
  }

  const lbModalClose = document.getElementById('leaderboardModalClose');
  const lbModalOverlay = document.getElementById('leaderboardModal');
  if (lbModalClose && lbModalOverlay) {
    lbModalClose.addEventListener('click', () => closeModal(lbModalOverlay));
    lbModalOverlay.addEventListener('click', (e) => {
      if (e.target === lbModalOverlay) closeModal(lbModalOverlay);
    });
  }

  const cmpModalClose = document.getElementById('compareModalClose');
  const cmpModalOverlay = document.getElementById('compareModal');
  if (cmpModalClose && cmpModalOverlay) {
    cmpModalClose.addEventListener('click', () => closeModal(cmpModalOverlay));
    cmpModalOverlay.addEventListener('click', (e) => {
      if (e.target === cmpModalOverlay) closeModal(cmpModalOverlay);
    });
  }

  const shareModalClose = document.getElementById('shareCardModalClose');
  const shareModalOverlay = document.getElementById('shareCardModal');
  if (shareModalClose && shareModalOverlay) {
    shareModalClose.addEventListener('click', () => closeModal(shareModalOverlay));
    shareModalOverlay.addEventListener('click', (e) => {
      if (e.target === shareModalOverlay) closeModal(shareModalOverlay);
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal(document.getElementById('playerModal'));
      closeModal(document.getElementById('lineupModal'));
      closeModal(document.getElementById('leaderboardModal'));
      closeModal(document.getElementById('compareModal'));
      closeModal(document.getElementById('shareCardModal'));
    }
  });

  ['playerModal', 'lineupModal', 'leaderboardModal', 'compareModal', 'shareCardModal'].forEach(id => {
    const overlay = document.getElementById(id);
    if (overlay) {
      overlay.addEventListener('wheel', (e) => {
        if (e.target === overlay) {
          e.preventDefault();
        }
      }, { passive: false });

      overlay.addEventListener('touchmove', (e) => {
        if (e.target === overlay) {
          e.preventDefault();
        }
      }, { passive: false });
    }
  });
}

// Hub Controls (Schedule Landing Page)
function initHubControls() {
  const searchInput = document.getElementById('hubSearchInput');
  const clearBtn = document.getElementById('hubSearchClear');

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      hubSearchQuery = e.target.value.toLowerCase().trim();
      if (clearBtn) clearBtn.style.display = hubSearchQuery ? 'inline-flex' : 'none';
      renderHubFixtureGrid();
    });
  }

  if (clearBtn && searchInput) {
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      hubSearchQuery = '';
      clearBtn.style.display = 'none';
      searchInput.focus();
      renderHubFixtureGrid();
    });
  }

  const prevBtn = document.getElementById('hubRoundPrev');
  const nextBtn = document.getElementById('hubRoundNext');
  const pillsTrack = document.getElementById('hubRoundPills');
  if (prevBtn && pillsTrack) {
    prevBtn.addEventListener('click', () => {
      pillsTrack.scrollBy({ left: -220, behavior: 'smooth' });
    });
  }
  if (nextBtn && pillsTrack) {
    nextBtn.addEventListener('click', () => {
      pillsTrack.scrollBy({ left: 220, behavior: 'smooth' });
    });
  }

  const tabGroup = document.getElementById('hubMainTabGroup');
  if (tabGroup) {
    tabGroup.querySelectorAll('.btn-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        tabGroup.querySelectorAll('.btn-filter').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        hubTabFilter = btn.getAttribute('data-hub-tab');
        // Refresh available weeks for the newly selected tab and auto-reset if current week isn't valid here
        renderHubRoundFilterTabs();
        renderHubFixtureGrid();
      });
    });
  }
}

window.resetHubFilters = function() {
  hubRoundFilter = 'all';
  hubSearchQuery = '';
  const searchInput = document.getElementById('hubSearchInput');
  const clearBtn = document.getElementById('hubSearchClear');
  if (searchInput) searchInput.value = '';
  if (clearBtn) clearBtn.style.display = 'none';
  renderHubRoundFilterTabs();
  renderHubFixtureGrid();
};

// Load Central Matches & Teams Registry
async function loadMatchesRegistry(overrideView = null) {
  const dataDir = getLeagueDataDir();
  teamsDictionary = {};
  matchesIndex = [];

  const bust = window.location.protocol === 'file:' ? '' : `?t=${Date.now()}`;
  const fetchOpts = window.location.protocol === 'file:' ? undefined : { cache: 'no-store' };

  try {
    const tRes = await fetch(`${dataDir}/teams.json${bust}`, fetchOpts);
    if (tRes.ok) teamsDictionary = await tRes.json();
  } catch (e) {
    console.warn('Teams dictionary fetch warning:', e);
  }
  if ((!teamsDictionary || Object.keys(teamsDictionary).length === 0) && window.EMBEDDED_TEAMS) {
    teamsDictionary = window.EMBEDDED_TEAMS;
  }

  try {
    const res = await fetch(`${dataDir}/matches.json${bust}`, fetchOpts);
    if (res.ok) {
      matchesIndex = await res.json();
    }
  } catch (err) {
    console.warn('Matches registry fetch error, attempting embedded fallback:', err);
  }

  if ((!matchesIndex || matchesIndex.length === 0) && window.EMBEDDED_MATCHES) {
    matchesIndex = window.EMBEDDED_MATCHES;
  }

  renderTopMatchesTicker();
  initTeamControls();
  renderHubRoundFilterTabs();

  if (overrideView) {
    showView(overrideView);
    if (overrideView === 'league-stats') {
      const cmpBox = document.getElementById('leagueCompareTeamsContainer');
      if (cmpBox && cmpBox.style.display === 'block') {
        renderLeagueTeamCompareView();
      }
    }
    return;
  }

  const hash = window.location.hash;
  if (hash && hash.startsWith('#match=')) {
    const targetId = parseInt(hash.replace('#match=', ''));
    if (matchesIndex.some(m => m.match_id === targetId)) {
      selectAndLoadMatch(targetId);
      return;
    }
  } else if (hash && hash.startsWith('#team=')) {
    const teamCode = hash.replace('#team=', '');
    selectAndLoadTeam(teamCode);
    return;
  } else if (hash && hash.startsWith('#player=')) {
    const raw = hash.replace('#player=', '');
    const parts = raw.split('_');
    const pName = decodeURIComponent(parts[0]);
    const tCode = parts[1] || '';
    selectAndLoadPlayer(pName, tCode);
    return;
  } else if (hash === '#standings') {
    showView('standings');
    return;
  } else if (hash === '#league-stats') {
    showView('league-stats');
    return;
  } else if (hash === '#teams') {
    showView('teams-dir');
    return;
  } else if (hash === '#players') {
    showView('players-dir');
    return;
  }

  showView('schedule');
}

// Render Context-Aware Round Filter Pills dynamically based on active Hub Tab
function getMatchesForCurrentHubTab() {
  return matchesIndex.filter(m => {
    const setsHome = m.result ? (m.result.sets_home || 0) : 0;
    const setsAway = m.result ? (m.result.sets_away || 0) : 0;
    const isPlayed = m.result && m.result.is_played;
    const isFinished = isPlayed && (setsHome >= 3 || setsAway >= 3);

    if (hubTabFilter === 'results') return isFinished;
    if (hubTabFilter === 'upcoming') return !isFinished;
    return true;
  });
}

function renderHubRoundFilterTabs() {
  const container = document.getElementById('hubRoundPills');
  if (!container) return;

  const tabMatches = getMatchesForCurrentHubTab();
  const roundCounts = new Map();
  tabMatches.forEach(m => {
    if (!m.round) return;
    const r = String(m.round);
    roundCounts.set(r, (roundCounts.get(r) || 0) + 1);
  });

  const rounds = Array.from(roundCounts.keys()).sort((a, b) => {
    const numA = parseInt(a, 10) || 0;
    const numB = parseInt(b, 10) || 0;
    // On "Sonuçlar", put the newest played week right at the front; otherwise chronological
    return hubTabFilter === 'results' ? (numB - numA) : (numA - numB);
  });

  // Auto-reset round filter if selected round has no matches in the active tab
  if (hubRoundFilter !== 'all' && !roundCounts.has(String(hubRoundFilter))) {
    hubRoundFilter = 'all';
  }

  let html = `
    <button type="button" class="hub-round-pill${hubRoundFilter === 'all' ? ' active' : ''}" data-round="all">
      <span>Tümü</span>
      <span class="hrp-cnt">${tabMatches.length}</span>
    </button>
  `;

  rounds.forEach(r => {
    const isActive = String(hubRoundFilter) === r;
    html += `
      <button type="button" class="hub-round-pill${isActive ? ' active' : ''}" data-round="${r}">
        <span>${r}. Hafta</span>
        <span class="hrp-cnt">${roundCounts.get(r)}</span>
      </button>
    `;
  });

  container.innerHTML = html;

  container.querySelectorAll('.hub-round-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      hubRoundFilter = btn.getAttribute('data-round');
      container.querySelectorAll('.hub-round-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      renderHubFixtureGrid();
    });
  });

  // Reset scroll to start when showing 'all' so newest/nearest weeks are immediately visible
  if (hubRoundFilter === 'all') {
    container.scrollLeft = 0;
  }
}

function handleHashChange() {
  const hash = window.location.hash;
  if (hash === lastHandledHash) return;
  lastHandledHash = hash;

  if (hash && hash.startsWith('#match=')) {
    const targetId = parseInt(hash.replace('#match=', ''));
    if ((targetId !== currentMatchId || currentView !== 'match') && matchesIndex.some(m => m.match_id === targetId)) {
      selectAndLoadMatch(targetId);
    }
  } else if (hash && hash.startsWith('#team=')) {
    const teamCode = hash.replace('#team=', '');
    selectAndLoadTeam(teamCode);
  } else if (hash && hash.startsWith('#player=')) {
    const raw = hash.replace('#player=', '');
    const parts = raw.split('_');
    const pName = decodeURIComponent(parts[0]);
    const tCode = parts[1] || '';
    selectAndLoadPlayer(pName, tCode);
  } else if (hash === '#standings') {
    showView('standings');
  } else if (hash === '#league-stats') {
    showView('league-stats');
  } else if (hash === '#teams') {
    showView('teams-dir');
  } else if (hash === '#players') {
    showView('players-dir');
  } else if (hash === '#schedule' || !hash) {
    showView('schedule');
  }
}

// Render Top Recent Results Ticker Bar (Son Oynanan Maçlar)
function renderTopMatchesTicker() {
  const container = document.getElementById('topMatchesTicker');
  if (!container) return;

  container.innerHTML = '';

  const recentPlayed = [...matchesIndex]
    .filter(m => {
      const r = m.result || {};
      const setsHome = r.sets_home || 0;
      const setsAway = r.sets_away || 0;
      return r.is_played && (setsHome >= 3 || setsAway >= 3);
    })
    .sort((a, b) => {
      const roundA = parseInt(a.round) || 0;
      const roundB = parseInt(b.round) || 0;
      const idA = parseInt(a.match_id) || 0;
      const idB = parseInt(b.match_id) || 0;

      if (roundA !== roundB) return roundB - roundA;
      return idB - idA;
    })
    .slice(0, 14);

  recentPlayed.forEach(m => {
    const setsHome = m.result ? (m.result.sets_home || 0) : 0;
    const setsAway = m.result ? (m.result.sets_away || 0) : 0;

    const hMeta = getTeamMeta(m.home_team);
    const aMeta = getTeamMeta(m.away_team);

    const hLogo = getTeamLogoHTML(hMeta, 'xs');
    const aLogo = getTeamLogoHTML(aMeta, 'xs');

    const statusLabel = `${m.round}.H`;
    const statusClass = 'status-ft';

    const scoreStr = `${setsHome}-${setsAway}`;
    const isSelected = currentMatchId === m.match_id;

    const chip = document.createElement('div');
    chip.className = `ticker-match-chip ${isSelected ? 'active' : ''}`;
    chip.title = `${hMeta.name || m.home_team} ${scoreStr} ${aMeta.name || m.away_team} (${m.round}. Hafta)`;
    chip.onclick = () => selectAndLoadMatch(m.match_id);

    chip.innerHTML = `
      <span class="ticker-ball">🏐</span>
      <span class="ticker-status ${statusClass}">${statusLabel}</span>
      <div class="ticker-team-logo">${hLogo}</div>
      <span class="ticker-score">${scoreStr}</span>
      <div class="ticker-team-logo">${aLogo}</div>
    `;

    container.appendChild(chip);
  });
}

let activeMatchLoadToken = 0;

function resetMatchTabToOverview() {
  currentTab = 'overview';
  activeTeamFilter = 'all';
  activeSetFilter = 'all';
  document.querySelectorAll('.nav-tabs .tab-btn').forEach(b => {
    const isOv = b.getAttribute('data-tab') === 'overview';
    b.classList.toggle('active', isOv);
    b.setAttribute('aria-selected', isOv ? 'true' : 'false');
  });
}

function prefillScoreboardFromMatchEntry(matchEntry) {
  if (!matchEntry) return;
  const hShort = getTeamShortName(matchEntry.home_team);
  const hCode = getTeamCode(matchEntry.home_team);
  const aShort = getTeamShortName(matchEntry.away_team);
  const aCode = getTeamCode(matchEntry.away_team);
  const venue = resolveMatchVenue(matchEntry, null);

  const setT = (id, html, isHtml = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (isHtml) el.innerHTML = html;
    else el.textContent = html;
  };
  setT('metaCompetition', matchEntry.competition || getLeagueCfg().upperName);
  setT('metaRound', `🏆 ${matchEntry.round || '1'}. Hafta`, true);
  setT('metaDate', `📅 ${matchEntry.date || ''}${matchEntry.time && matchEntry.time !== 'Oynandı' ? ' • ' + matchEntry.time : ''}`, true);
  setT('metaTVChannel', `📺 ${matchEntry.tv_channel || 'TVF Voleybol TV'}`, true);
  setT('metaHall', `📍 ${venue.hall}, ${venue.city}`, true);

  const hl = document.getElementById('homeTeamLogoContainer');
  if (hl) hl.innerHTML = getTeamLogoHTML(matchEntry.home_team || hShort, 'lg');
  const al = document.getElementById('awayTeamLogoContainer');
  if (al) al.innerHTML = getTeamLogoHTML(matchEntry.away_team || aShort, 'lg');

  setT('homeName', `${hShort} <span style="font-size:0.85rem; font-weight:800; color:var(--text-muted); background:var(--bg-main); border:1px solid var(--border-subtle); padding:0.15rem 0.45rem; border-radius:4px; vertical-align:middle; margin-left:0.35rem;">${hCode}</span>`, true);
  setT('homeCoach', `Koç: ${getTeamCoach(matchEntry.home_team)}`);
  setT('awayName', `<span style="font-size:0.85rem; font-weight:800; color:var(--text-muted); background:var(--bg-main); border:1px solid var(--border-subtle); padding:0.15rem 0.45rem; border-radius:4px; vertical-align:middle; margin-right:0.35rem;">${aCode}</span> ${aShort}`, true);
  setT('awayCoach', `Koç: ${getTeamCoach(matchEntry.away_team)}`);

  const isPlayed = !!(matchEntry.result && matchEntry.result.is_played);
  setT('homeSetScore', isPlayed ? matchEntry.result.sets_home : '-');
  setT('awaySetScore', isPlayed ? matchEntry.result.sets_away : '-');
  const setsContainer = document.getElementById('setsBreakdown');
  if (setsContainer) setsContainer.innerHTML = '';
}

// Select and Open Specific Match View (Zero-Flash: render before revealing #view-match)
function selectAndLoadMatch(matchId) {
  currentMatchId = matchId;
  setAppHash(`#match=${matchId}`);
  renderTopMatchesTicker();
  resetMatchTabToOverview();
  loadMatchData(matchId, true);
}

// Load Statistics JSON for Specific Match
async function loadMatchData(matchId, revealView = false) {
  const reqToken = ++activeMatchLoadToken;
  const matchEntry = matchesIndex.find(m => m.match_id === matchId) || { match_id: matchId };
  const fileUrl = `${getLeagueDataDir()}/match_${matchId}_stats.json`;

  // 1. Instant synchronous path: if stats are already in EMBEDDED_STATS, render BEFORE revealing view (0ms flash!)
  if (window.EMBEDDED_STATS && window.EMBEDDED_STATS[matchId] && window.EMBEDDED_STATS[matchId].player_stats) {
    matchData = window.EMBEDDED_STATS[matchId];
    renderAllComponents();
    if (revealView) showView('match');
    return;
  }

  // 2. Instant synchronous path for unplayed matches (0ms flash!)
  const hasPlayedScore = matchEntry.result && (matchEntry.result.is_played || Math.max(matchEntry.result.sets_home || 0, matchEntry.result.sets_away || 0) >= 3);
  if (!hasPlayedScore) {
    matchData = null;
    renderUnplayedMatch(matchEntry);
    if (revealView) showView('match');
    return;
  }

  // 3. Played match not yet in embedded bundle: prefill exact clicked match hero BEFORE showing view so old match NEVER flashes
  matchData = null;
  prefillScoreboardFromMatchEntry(matchEntry);
  showLoadingState();
  if (revealView) showView('match');

  try {
    const bust = window.location.protocol === 'file:' ? '' : `?t=${Date.now()}`;
    const fetchOpts = window.location.protocol === 'file:' ? undefined : { cache: 'no-store' };
    const response = await fetch(`${fileUrl}${bust}`, fetchOpts);
    if (reqToken !== activeMatchLoadToken) return;
    if (response.ok) {
      const data = await response.json();
      if (reqToken !== activeMatchLoadToken) return;
      if (data && data.is_played !== false && data.player_stats) {
        matchData = data;
        renderAllComponents();
        return;
      }
    }
  } catch (err) {
    console.warn(`Fetch error for match ${matchId}:`, err);
  }

  if (reqToken !== activeMatchLoadToken) return;

  if (matchEntry.result && matchEntry.result.is_played) {
    renderMatchLoadError(matchEntry);
  } else {
    renderUnplayedMatch(matchEntry);
  }
}

// Helper to activate a tab pane
function activateTabPane(paneId) {
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(paneId);
  if (target) target.classList.add('active');
}

// Show Loading State in Match View
function showLoadingState() {
  const navTabs = document.querySelector('.nav-tabs-wrapper');
  if (navTabs) navTabs.style.display = 'none';

  const noticeContent = document.getElementById('noticeCardContent');
  if (noticeContent) {
    noticeContent.innerHTML = `
      <div class="card glass-card" style="text-align:center; padding: 4rem 2rem;">
        <div class="spinner" style="border: 4px solid rgba(255,255,255,0.1); border-left-color: var(--accent-gold); border-radius: 50%; width: 44px; height: 44px; animation: spin 1s linear infinite; margin: 0 auto 1.5rem auto;"></div>
        <h3 style="font-family:var(--font-heading); font-size:1.4rem;">Maç İstatistikleri Yükleniyor...</h3>
        <p style="color:var(--text-muted); font-size:0.9rem; margin-top:0.5rem;">VolleyStation verileri ve oyuncu analizleri çekiliyor.</p>
      </div>
    `;
  }

  activateTabPane('tab-notice');
}

// Render Error Card for Played Match whose stats fail to load
function renderMatchLoadError(matchEntry) {
  const homeShort = getTeamShortName(matchEntry.home_team);
  const homeFull = getTeamFullName(matchEntry.home_team);
  const homeCode = getTeamCode(matchEntry.home_team);
  const awayShort = getTeamShortName(matchEntry.away_team);
  const awayFull = getTeamFullName(matchEntry.away_team);
  const awayCode = getTeamCode(matchEntry.away_team);
  const tvChannel = matchEntry.tv_channel || 'TVF Voleybol TV';

  const comp = document.getElementById('metaCompetition'); if (comp) comp.textContent = matchEntry.competition || getLeagueCfg().upperName;
  const rnd = document.getElementById('metaRound'); if (rnd) rnd.innerHTML = `🏆 ${matchEntry.round || '1'}. Hafta`;
  const venue = resolveMatchVenue(matchEntry, null);
  const dt = document.getElementById('metaDate'); if (dt) dt.innerHTML = `📅 ${matchEntry.date || '03 Ekim 2026'}`;
  const tv = document.getElementById('metaTVChannel'); if (tv) tv.innerHTML = `📺 ${tvChannel}`;
  const hl = document.getElementById('metaHall'); if (hl) hl.innerHTML = `📍 ${venue.hall}, ${venue.city}`;

  const homeLogoContainer = document.getElementById('homeTeamLogoContainer');
  if (homeLogoContainer) homeLogoContainer.innerHTML = getTeamLogoHTML(matchEntry.home_team, 'lg');

  const awayLogoContainer = document.getElementById('awayTeamLogoContainer');
  if (awayLogoContainer) awayLogoContainer.innerHTML = getTeamLogoHTML(matchEntry.away_team, 'lg');

  const hn = document.getElementById('homeName');
  if (hn) {
    hn.style.cursor = 'pointer';
    hn.title = `${homeFull} - Takım Profiline Git`;
    hn.onclick = (e) => { e.stopPropagation(); selectAndLoadTeam(homeCode); };
    hn.innerHTML = `${homeShort} <span style="font-size:0.85rem; font-weight:800; color:var(--text-muted); background:var(--bg-main); border:1px solid var(--border-subtle); padding:0.15rem 0.45rem; border-radius:4px; vertical-align:middle; margin-left:0.35rem;">${homeCode}</span>`;
  }
  const hc = document.getElementById('homeCoach'); if (hc) hc.textContent = `Koç: ${getTeamCoach(matchEntry.home_team)}`;
  const hs = document.getElementById('homeSetScore'); if (hs) hs.textContent = matchEntry.result ? matchEntry.result.sets_home : '-';

  const an = document.getElementById('awayName');
  if (an) {
    an.style.cursor = 'pointer';
    an.title = `${awayFull} - Takım Profiline Git`;
    an.onclick = (e) => { e.stopPropagation(); selectAndLoadTeam(awayCode); };
    an.innerHTML = `<span style="font-size:0.85rem; font-weight:800; color:var(--text-muted); background:var(--bg-main); border:1px solid var(--border-subtle); padding:0.15rem 0.45rem; border-radius:4px; vertical-align:middle; margin-right:0.35rem;">${awayCode}</span> ${awayShort}`;
  }
  const ac = document.getElementById('awayCoach'); if (ac) ac.textContent = `Koç: ${getTeamCoach(matchEntry.away_team)}`;
  const as = document.getElementById('awaySetScore'); if (as) as.textContent = matchEntry.result ? matchEntry.result.sets_away : '-';

  const navTabs = document.querySelector('.nav-tabs-wrapper');
  if (navTabs) navTabs.style.display = 'none';

  const noticeContent = document.getElementById('noticeCardContent');
  if (noticeContent) {
    noticeContent.innerHTML = `
      <div class="card glass-card" style="padding: 3.5rem 2rem; text-align: center; border-left: 4px solid var(--accent-gold);">
        <div style="font-size: 3rem; margin-bottom: 1rem;">📊</div>
        <h2 style="font-family: var(--font-heading); font-size: 1.6rem; margin-bottom: 0.75rem; color: var(--accent-gold);">Maç Sonucu Alındı - Scout Detayları Hazırlanıyor</h2>
        <p style="color: var(--text-secondary); max-width: 600px; margin: 0 auto 1.5rem auto; font-size: 0.95rem;">
          <strong>${homeShort} ${matchEntry.result ? matchEntry.result.sets_home + ' - ' + matchEntry.result.sets_away : ''} ${awayShort}</strong> karşılaşması tamamlanmıştır. Detaylı oyuncu ve rotasyon analizleri arka planda işlenmektedir.
        </p>
        <button class="btn btn-outline" onclick="loadMatchData(${matchEntry.match_id})" style="gap:0.5rem;">
          🔄 İstatistikleri Tekrar Yükle
        </button>
      </div>
    `;
  }

  activateTabPane('tab-notice');
}

// Render Unplayed / Upcoming Match View
function renderUnplayedMatch(matchEntry) {
  const homeShort = getTeamShortName(matchEntry.home_team);
  const homeFull = getTeamFullName(matchEntry.home_team);
  const homeCode = getTeamCode(matchEntry.home_team);
  const awayShort = getTeamShortName(matchEntry.away_team);
  const awayFull = getTeamFullName(matchEntry.away_team);
  const awayCode = getTeamCode(matchEntry.away_team);
  const homeColor = (matchEntry.home_team && matchEntry.home_team.color) || '#FFD700';
  const awayColor = (matchEntry.away_team && matchEntry.away_team.color) || '#00F0FF';
  const tvChannel = matchEntry.tv_channel || 'TVF Voleybol TV';

  // Render Scoreboard Hero for Unplayed Match
  const comp = document.getElementById('metaCompetition'); if (comp) comp.textContent = matchEntry.competition || getLeagueCfg().upperName;
  const rnd = document.getElementById('metaRound'); if (rnd) rnd.innerHTML = `🏆 ${matchEntry.round || '1'}. Hafta`;
  const venue = resolveMatchVenue(matchEntry, null);
  const dt = document.getElementById('metaDate'); if (dt) dt.innerHTML = `📅 ${matchEntry.date || ''} ${matchEntry.time ? '• ' + matchEntry.time : ''}`;
  const tv = document.getElementById('metaTVChannel'); if (tv) tv.innerHTML = `📺 ${tvChannel}`;
  const hl = document.getElementById('metaHall'); if (hl) hl.innerHTML = `📍 ${venue.hall}, ${venue.city}`;

  const homeLogoContainer = document.getElementById('homeTeamLogoContainer');
  if (homeLogoContainer) {
    homeLogoContainer.innerHTML = getTeamLogoHTML(matchEntry.home_team || homeShort, 'lg');
    homeLogoContainer.style.cursor = 'pointer';
    homeLogoContainer.title = `${homeFull} - Takım Profiline Git`;
    homeLogoContainer.onclick = (e) => { e.stopPropagation(); selectAndLoadTeam(homeCode); };
  }

  const awayLogoContainer = document.getElementById('awayTeamLogoContainer');
  if (awayLogoContainer) {
    awayLogoContainer.innerHTML = getTeamLogoHTML(matchEntry.away_team || awayShort, 'lg');
    awayLogoContainer.style.cursor = 'pointer';
    awayLogoContainer.title = `${awayFull} - Takım Profiline Git`;
    awayLogoContainer.onclick = (e) => { e.stopPropagation(); selectAndLoadTeam(awayCode); };
  }

  const hn = document.getElementById('homeName');
  if (hn) {
    hn.style.cursor = 'pointer';
    hn.title = `${homeFull} - Takım Profiline Git`;
    hn.onclick = (e) => { e.stopPropagation(); selectAndLoadTeam(homeCode); };
    hn.innerHTML = `${homeShort} <span style="font-size:0.85rem; font-weight:800; color:var(--text-muted); background:var(--bg-main); border:1px solid var(--border-subtle); padding:0.15rem 0.45rem; border-radius:4px; vertical-align:middle; margin-left:0.35rem;">${homeCode}</span>`;
  }
  const hc = document.getElementById('homeCoach'); if (hc) hc.textContent = `Koç: ${getTeamCoach(matchEntry.home_team)}`;
  const hs = document.getElementById('homeSetScore'); if (hs) hs.textContent = '-';

  const an = document.getElementById('awayName');
  if (an) {
    an.style.cursor = 'pointer';
    an.title = `${awayFull} - Takım Profiline Git`;
    an.onclick = (e) => { e.stopPropagation(); selectAndLoadTeam(awayCode); };
    an.innerHTML = `<span style="font-size:0.85rem; font-weight:800; color:var(--text-muted); background:var(--bg-main); border:1px solid var(--border-subtle); padding:0.15rem 0.45rem; border-radius:4px; vertical-align:middle; margin-right:0.35rem;">${awayCode}</span> ${awayShort}`;
  }
  const ac = document.getElementById('awayCoach'); if (ac) ac.textContent = `Koç: ${getTeamCoach(matchEntry.away_team)}`;
  const as = document.getElementById('awaySetScore'); if (as) as.textContent = '-';

  const statusBadge = document.querySelector('.score-separator .match-status');
  if (statusBadge) {
    statusBadge.className = 'match-status badge badge-upcoming';
    statusBadge.style.cssText = '';
    statusBadge.textContent = 'YAKLAŞAN MAÇ';
  }

  const setsContainer = document.getElementById('setsBreakdown');
  if (setsContainer) {
    setsContainer.innerHTML = `
      <div style="color:var(--text-secondary); font-size:0.84rem; text-align:center; padding:0.45rem 0.75rem; width:100%;">
        📅 <strong>${matchEntry.date || 'Yakında'}</strong> • Saat: <strong>${matchEntry.time || '14:00'}</strong> • 📍 <strong>${venue.hall}, ${venue.city}</strong>
      </div>
    `;
  }

  const navTabs = document.querySelector('.nav-tabs-wrapper');
  if (navTabs) navTabs.style.display = 'none';

  // Compute live pre-match context: standings rank, record, last-5 form, season stat averages, and season H2H
  const standingsMap = computeQuickStandingsMap();
  const hStand = standingsMap.get(homeCode) || { rank: '-', played: 0, wins: 0, losses: 0, points: 0, form: [] };
  const aStand = standingsMap.get(awayCode) || { rank: '-', played: 0, wins: 0, losses: 0, points: 0, form: [] };
  const metricsMap = getAggregatedTeamsMetricsMap();
  const hMet = metricsMap.get(homeCode);
  const aMet = metricsMap.get(awayCode);

  const prevMeetings = matchesIndex.filter(m => {
    if (!m || !m.result || !m.result.is_played) return false;
    const mc1 = getTeamCode(m.home_team);
    const mc2 = getTeamCode(m.away_team);
    return (mc1 === homeCode && mc2 === awayCode) || (mc1 === awayCode && mc2 === homeCode);
  });

  const renderFormDots = (arr) => {
    if (!arr || arr.length === 0) return '<span style="color:var(--text-muted); font-size:0.75rem;">—</span>';
    return arr.slice(-5).map(r => `<span class="pm-form-dot ${r === 'G' ? 'win' : 'loss'}">${r}</span>`).join('');
  };

  const statRows = (hMet && aMet) ? [
    { label: 'Hücum Başarısı', hv: hMet.kill_pct, av: aMet.kill_pct, fmt: v => `%${v}` },
    { label: 'Hücum Etkinliği', hv: hMet.eff_pct, av: aMet.eff_pct, fmt: v => `%${v}` },
    { label: 'Blok / Set', hv: hMet.blocks_per_set, av: aMet.blocks_per_set, fmt: v => v.toFixed(2) },
    { label: 'Ace / Set', hv: hMet.aces_per_set, av: aMet.aces_per_set, fmt: v => v.toFixed(2) },
    { label: 'Pozitif Manşet', hv: hMet.rec_pos_pct, av: aMet.rec_pos_pct, fmt: v => `%${v}` },
    { label: 'Defans (Dig)', hv: hMet.dig_pct, av: aMet.dig_pct, fmt: v => `%${v}` },
    { label: 'Pasör Asist / Set', hv: hMet.assists_per_set, av: aMet.assists_per_set, fmt: v => v.toFixed(2) },
  ] : [];

  const comparisonHTML = statRows.length ? `
    <div class="prematch-stats-box">
      <div class="prematch-section-title">📊 Sezon Ortalamaları Karşılaştırması</div>
      ${statRows.map(r => {
        const maxV = Math.max(Math.abs(r.hv), Math.abs(r.av), 0.01);
        const hPct = Math.max(8, Math.round((Math.max(r.hv, 0) / maxV) * 100));
        const aPct = Math.max(8, Math.round((Math.max(r.av, 0) / maxV) * 100));
        const hBetter = r.hv > r.av;
        const aBetter = r.av > r.hv;
        return `
          <div class="prematch-stat-row">
            <div class="pm-val pm-left ${hBetter ? 'leader' : ''}">${r.fmt(r.hv)}</div>
            <div class="pm-bars-wrap">
              <div class="pm-stat-label">${r.label}</div>
              <div class="pm-dual-bar">
                <div class="pm-bar-side left"><div class="pm-bar-fill home ${hBetter ? 'leader' : ''}" style="width:${hPct}%"></div></div>
                <div class="pm-bar-side right"><div class="pm-bar-fill away ${aBetter ? 'leader' : ''}" style="width:${aPct}%"></div></div>
              </div>
            </div>
            <div class="pm-val pm-right ${aBetter ? 'leader' : ''}">${r.fmt(r.av)}</div>
          </div>
        `;
      }).join('')}
    </div>
  ` : '';

  const h2hHTML = prevMeetings.length ? `
    <div class="prematch-h2h-box">
      <div class="prematch-section-title">⚔️ Bu Sezonki Önceki Karşılaşma</div>
      ${prevMeetings.map(pm => {
        const pmH = getTeamShortName(pm.home_team);
        const pmA = getTeamShortName(pm.away_team);
        const setsStr = (pm.sets && pm.sets.length) ? pm.sets.join(', ') : '';
        return `
          <div class="prematch-h2h-item" onclick="selectAndLoadMatch(${pm.match_id})">
            <span class="pm-h2h-round">${pm.round}. Hafta</span>
            <span class="pm-h2h-score"><strong>${pmH}</strong> ${pm.result.sets_home} – ${pm.result.sets_away} <strong>${pmA}</strong></span>
            ${setsStr ? `<span class="pm-h2h-sets">(${setsStr})</span>` : ''}
            <span class="pm-h2h-link">Maça Git →</span>
          </div>
        `;
      }).join('')}
    </div>
  ` : '';

  const noticeContent = document.getElementById('noticeCardContent');
  if (noticeContent) {
    noticeContent.innerHTML = `
      <div class="card glass-card prematch-preview-card">
        <div class="prematch-header-banner">
          <span class="prematch-pill">⏳ Maç Önü Analiz</span>
          <p class="prematch-sub">
            <strong>${matchEntry.round || '1'}. Hafta</strong> • ${matchEntry.date || ''} ${matchEntry.time ? '• ' + matchEntry.time : ''} • Maç tamamlandıktan sonra tam boxscore, rotasyon ve momentum verileri otomatik açılır.
          </p>
        </div>

        <div class="prematch-teams-grid">
          <div class="prematch-team-card" onclick="selectAndLoadTeam('${homeCode}')">
            <div class="pm-team-head">
              ${getTeamLogoHTML(matchEntry.home_team || homeShort, 'md')}
              <div>
                <div class="pm-team-role">EV SAHİBİ</div>
                <div class="pm-team-name">${homeShort}</div>
              </div>
            </div>
            <div class="pm-team-metrics">
              <span><strong>#${hStand.rank}</strong> Sıra</span>
              <span><strong>${hStand.wins}G – ${hStand.losses}M</strong></span>
              <span><strong>${hStand.points}</strong> Puan</span>
            </div>
            <div class="pm-form-row"><span class="pm-form-lbl">Son 5:</span> ${renderFormDots(hStand.form)}</div>
          </div>

          <div class="prematch-team-card" onclick="selectAndLoadTeam('${awayCode}')">
            <div class="pm-team-head">
              ${getTeamLogoHTML(matchEntry.away_team || awayShort, 'md')}
              <div>
                <div class="pm-team-role">DEPLASMAN</div>
                <div class="pm-team-name">${awayShort}</div>
              </div>
            </div>
            <div class="pm-team-metrics">
              <span><strong>#${aStand.rank}</strong> Sıra</span>
              <span><strong>${aStand.wins}G – ${aStand.losses}M</strong></span>
              <span><strong>${aStand.points}</strong> Puan</span>
            </div>
            <div class="pm-form-row"><span class="pm-form-lbl">Son 5:</span> ${renderFormDots(aStand.form)}</div>
          </div>
        </div>

        ${h2hHTML}
        ${comparisonHTML}
      </div>
    `;
  }

  activateTabPane('tab-notice');
}

function computeQuickStandingsMap() {
  const table = new Map();
  const ensure = (code) => {
    if (!table.has(code)) table.set(code, { code, played: 0, wins: 0, losses: 0, setsWon: 0, setsLost: 0, points: 0, form: [] });
    return table.get(code);
  };
  const playedMatches = [...matchesIndex]
    .filter(m => m && m.result && m.result.is_played && Math.max(m.result.sets_home || 0, m.result.sets_away || 0) >= 3)
    .sort((a, b) => (parseInt(a.round) || 0) - (parseInt(b.round) || 0) || (a.match_id || 0) - (b.match_id || 0));

  playedMatches.forEach(m => {
    const hc = getTeamCode(m.home_team);
    const ac = getTeamCode(m.away_team);
    const sh = Number(m.result.sets_home || 0);
    const sa = Number(m.result.sets_away || 0);
    const h = ensure(hc);
    const a = ensure(ac);
    h.played++; a.played++;
    h.setsWon += sh; h.setsLost += sa;
    a.setsWon += sa; a.setsLost += sh;
    if (sh > sa) {
      h.wins++; a.losses++;
      h.points += (sa <= 1 ? 3 : 2);
      a.points += (sa === 2 ? 1 : 0);
      h.form.push('G'); a.form.push('M');
    } else {
      a.wins++; h.losses++;
      a.points += (sh <= 1 ? 3 : 2);
      h.points += (sh === 2 ? 1 : 0);
      a.form.push('G'); h.form.push('M');
    }
  });

  const sorted = Array.from(table.values()).sort((x, y) => {
    if (y.points !== x.points) return y.points - x.points;
    if (y.wins !== x.wins) return y.wins - x.wins;
    const rx = x.setsLost > 0 ? x.setsWon / x.setsLost : x.setsWon * 100;
    const ry = y.setsLost > 0 ? y.setsWon / y.setsLost : y.setsWon * 100;
    return ry - rx;
  });
  const out = new Map();
  sorted.forEach((row, idx) => out.set(row.code, { ...row, rank: idx + 1 }));
  return out;
}

// Render Dynamic Controls for Set Filters & Court Select
function renderDynamicSetControls() {
  const setNumCount = matchData.sets ? matchData.sets.length : 4;

  // 1. Boxscore Set Filter Group
  const setFilterGroup = document.getElementById('setFilterGroup');
  if (setFilterGroup) {
    let setHtml = `<button class="btn btn-sm btn-filter ${activeSetFilter === 'all' ? 'active' : ''}" data-filter-set="all">Maç Geneli</button>`;
    for (let i = 1; i <= setNumCount; i++) {
      setHtml += `<button class="btn btn-sm btn-filter ${activeSetFilter == i ? 'active' : ''}" data-filter-set="${i}">Set ${i}</button>`;
    }
    setFilterGroup.innerHTML = setHtml;

    setFilterGroup.querySelectorAll('.btn-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        setFilterGroup.querySelectorAll('.btn-filter').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeSetFilter = btn.getAttribute('data-filter-set');
        renderBoxscoreTable(true);
      });
    });
  }

  // 2. Court Set Select Options
  const courtSetSelect = document.getElementById('courtSetSelect');
  if (courtSetSelect) {
    let courtHtml = '';
    for (let i = 1; i <= setNumCount; i++) {
      courtHtml += `<option value="${i}">${i}. Set</option>`;
    }
    courtSetSelect.innerHTML = courtHtml;
  }

  // 3. Momentum Set Filter Buttons
  const momentumSetFilter = document.getElementById('momentumSetFilter');
  if (momentumSetFilter) {
    let mHtml = '';
    for (let i = 1; i <= setNumCount; i++) {
      mHtml += `<button class="btn btn-sm btn-filter ${i === 1 ? 'active' : ''}" data-mset="${i}">Set ${i}</button>`;
    }
    momentumSetFilter.innerHTML = mHtml;

    momentumSetFilter.querySelectorAll('.btn-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        momentumSetFilter.querySelectorAll('.btn-filter').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderMomentumChart(parseInt(btn.getAttribute('data-mset')));
      });
    });
  }
}

// Render Hub Fixture Cards Grid (Landing Page)
function renderHubFixtureGrid() {
  const container = document.getElementById('hubFixtureGrid');
  if (!container) return;

  container.innerHTML = '';

  let filtered = matchesIndex.filter(m => {
    const setsHome = m.result ? (m.result.sets_home || 0) : 0;
    const setsAway = m.result ? (m.result.sets_away || 0) : 0;
    const isPlayed = m.result && m.result.is_played;
    const isFinished = isPlayed && (setsHome >= 3 || setsAway >= 3);

    if (hubTabFilter === 'results' && !isFinished) return false;
    if (hubTabFilter === 'upcoming' && isFinished) return false;

    if (hubRoundFilter !== 'all' && String(m.round) !== String(hubRoundFilter)) return false;
    if (hubSearchQuery) {
      const normStr = (str) => (str || '').toLowerCase()
        .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
        .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c');

      const q = normStr(hubSearchQuery);
      const hTarget = normStr(`${m.home_team.name} ${m.home_team.short_name || ''} ${m.home_team.full_name || ''} ${m.home_team.code || ''}`);
      const aTarget = normStr(`${m.away_team.name} ${m.away_team.short_name || ''} ${m.away_team.full_name || ''} ${m.away_team.code || ''}`);
      const hall = normStr(`${m.hall || ''} ${m.city || ''}`);
      return hTarget.includes(q) || aTarget.includes(q) || hall.includes(q);
    }
    return true;
  });

  filtered.sort((a, b) => {
    const roundA = parseInt(a.round) || 99;
    const roundB = parseInt(b.round) || 99;
    const idA = parseInt(a.match_id) || 0;
    const idB = parseInt(b.match_id) || 0;

    if (hubTabFilter === 'results') {
      if (roundA !== roundB) return roundB - roundA;
      return idB - idA;
    } else {
      if (roundA !== roundB) return roundA - roundB;
      return idA - idB;
    }
  });

  if (filtered.length === 0) {
    const hasFilter = hubRoundFilter !== 'all' || Boolean(hubSearchQuery);
    container.innerHTML = `
      <div class="hub-empty-state" style="grid-column: 1/-1; text-align:center; padding:2.5rem 1.25rem; color:var(--text-muted); background:var(--bg-surface); border:1px solid var(--border-subtle); border-radius:14px;">
        <div style="font-size:1.5rem; margin-bottom:0.4rem;">🏐</div>
        <div style="font-weight:700; color:var(--text-primary); font-size:0.95rem; margin-bottom:0.25rem;">Bu kriterlere uygun maç bulunamadı</div>
        <div style="font-size:0.8rem; margin-bottom:${hasFilter ? '0.9rem' : '0'};">Farklı bir hafta veya arama kelimesi deneyebilirsiniz.</div>
        ${hasFilter ? `<button type="button" class="btn btn-sm btn-filter active" onclick="resetHubFilters()">🔄 Filtreleri Temizle</button>` : ''}
      </div>
    `;
    return;
  }

  filtered.forEach(m => {
    const card = document.createElement('div');
    card.className = 'fixture-card';

    const setsHome = m.result ? (m.result.sets_home || 0) : 0;
    const setsAway = m.result ? (m.result.sets_away || 0) : 0;
    const isPlayed = m.result && m.result.is_played;
    const isFinished = isPlayed && (setsHome >= 3 || setsAway >= 3);
    const isLive = isPlayed && !isFinished;

    let badgeHTML = '';
    if (isFinished) {
      badgeHTML = `<span class="badge badge-finished">MAÇ SONUCU</span>`;
    } else if (isLive) {
      badgeHTML = `<span class="badge" style="background:rgba(255, 171, 0, 0.2); color:#FFAB00; border:1px solid rgba(255, 171, 0, 0.4); font-weight:800;">🔴 MAÇ DEVAM EDİYOR</span>`;
    } else {
      badgeHTML = `<span class="badge badge-league" style="background:rgba(0,240,255,0.15); color:var(--accent-cyan); border:1px solid rgba(0,240,255,0.3)">MAÇ BAŞLAMADI • ${m.time || '14:00'}</span>`;
    }

    const homeScoreDisplay = isFinished || isLive ? setsHome : '-';
    const awayScoreDisplay = isFinished || isLive ? setsAway : '-';

    const homeColor = m.home_team.color || '#FFD700';
    const awayColor = m.away_team.color || '#00F0FF';

    const hShort = getTeamShortName(m.home_team);
    const hCode = getTeamCode(m.home_team);
    const hFull = getTeamFullName(m.home_team);

    const aShort = getTeamShortName(m.away_team);
    const aCode = getTeamCode(m.away_team);
    const aFull = getTeamFullName(m.away_team);

    const tvChannel = m.tv_channel || 'TVF Voleybol TV';

    let setScoresStr = '';
    if (isFinished) {
      setScoresStr = m.sets && m.sets.length > 0 ? `Setler: ${m.sets.join(' | ')}` : `Maç Sonucu: ${setsHome} - ${setsAway}`;
    } else if (isLive) {
      setScoresStr = `Canlı Skor: ${setsHome} - ${setsAway} (Maç Devam Ediyor)`;
    } else {
      setScoresStr = `Maç Başlamadı (Saat: ${m.time || '14:00'})`;
    }

    card.innerHTML = `
      <div class="fixture-card-content">
        <!-- Card Top Meta Header -->
        <div class="fixture-card-header">
          <div class="fixture-meta-group">
            <span class="badge badge-league">${m.round}. Hafta</span>
            <span class="fixture-meta-item fixture-date">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
              ${m.date || ''}
            </span>
          </div>
          <div class="fixture-meta-group">
            <span class="badge badge-tv" title="Yayıncı Kanal">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="15" rx="2" ry="2"></rect><polyline points="17 2 12 7 7 2"></polyline></svg>
              ${tvChannel}
            </span>
            ${badgeHTML}
          </div>
        </div>

        <!-- Team Score Block -->
        <div class="fixture-teams-block">
          <div class="fixture-team-row">
            <div class="fixture-team-info" onclick="event.stopPropagation(); selectAndLoadTeam('${hCode}')" style="cursor:pointer;" title="${hFull} - Takım Profiline Git">
              ${getTeamLogoHTML(m.home_team, 'sm')}
              <span class="fixture-team-name">${hShort} <span class="fixture-team-code">${hCode}</span></span>
            </div>
            <span class="fixture-set-score" style="color:${isPlayed && m.result.winner === 'home' ? 'var(--accent-gold)' : 'var(--text-primary)'}">
              ${homeScoreDisplay}
            </span>
          </div>
          <div class="fixture-team-row">
            <div class="fixture-team-info" onclick="event.stopPropagation(); selectAndLoadTeam('${aCode}')" style="cursor:pointer;" title="${aFull} - Takım Profiline Git">
              ${getTeamLogoHTML(m.away_team, 'sm')}
              <span class="fixture-team-name">${aShort} <span class="fixture-team-code">${aCode}</span></span>
            </div>
            <span class="fixture-set-score" style="color:${isPlayed && m.result.winner === 'away' ? 'var(--accent-cyan)' : 'var(--text-primary)'}">
              ${awayScoreDisplay}
            </span>
          </div>
        </div>

        <!-- Hall & Venue Info Line -->
        <div class="fixture-hall-row">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
          <span>${m.hall || 'Spor Salonu'}</span>
        </div>
      </div>

      <!-- Card Footer -->
      <div class="fixture-card-footer">
        <span class="fixture-sets-text">${setScoresStr}</span>
        <span class="btn-examine">${isPlayed ? '📊 Detaylı İstatistik &rarr;' : '🔍 Ön İnceleme &rarr;'}</span>
      </div>
    `;

    card.addEventListener('click', () => {
      selectAndLoadMatch(m.match_id);
    });

    container.appendChild(card);
  });
}

// Render All Components in Match Analytics View
function renderAllComponents() {
  if (!matchData) return;

  const navTabs = document.querySelector('.nav-tabs-wrapper');
  if (navTabs) navTabs.style.display = 'flex';

  const statusBadge = document.querySelector('.score-separator .match-status');
  if (statusBadge) {
    const setsHome = (matchData.result && matchData.result.sets_home) || 0;
    const setsAway = (matchData.result && matchData.result.sets_away) || 0;
    const isFinished = setsHome >= 3 || setsAway >= 3;

    if (isFinished) {
      statusBadge.className = 'match-status badge badge-finished';
      statusBadge.style.background = '';
      statusBadge.style.color = '';
      statusBadge.style.border = '';
      statusBadge.textContent = 'MAÇ SONUCU';
    } else {
      statusBadge.className = 'match-status badge';
      statusBadge.style.background = 'rgba(255, 171, 0, 0.2)';
      statusBadge.style.color = '#FFAB00';
      statusBadge.style.border = '1px solid rgba(255, 171, 0, 0.4)';
      statusBadge.style.fontWeight = '800';
      statusBadge.textContent = '🔴 MAÇ DEVAM EDİYOR';
    }
  }

  // Populate dynamic set controls
  renderDynamicSetControls();

  if (currentTab === 'notice' || !document.getElementById(`tab-${currentTab}`)) {
    currentTab = 'overview';
  }

  // Update tab buttons active state
  document.querySelectorAll('.tab-btn').forEach(btn => {
    if (btn.getAttribute('data-tab') === currentTab) {
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
    } else {
      btn.classList.remove('active');
      btn.setAttribute('aria-selected', 'false');
    }
  });

  // Activate active tab pane
  activateTabPane(`tab-${currentTab}`);

  renderScoreboardHero();
  renderMVPGrid();
  renderTeamComparisonChart();
  renderScoreSourceGrid();
  renderAdvancedMetricsGrid();
  renderBoxscoreTable();
  renderCourtView(1);
  renderMomentumChart(1);
  renderChallengesTab();
  renderLineupsTab();
}

// Resolve authoritative venue (hall & city) prioritizing stats JSON -> schedule -> home team's official hall
function resolveMatchVenue(matchEntry, statsObj) {
  const isGenericHall = (h) => !h || /^(voleybol salonu|spor salonu)$/i.test(String(h).trim());
  const isGenericCity = (c) => !c || /^türkiye$/i.test(String(c).trim());
  const homeTeam = (statsObj && statsObj.home_team) || (matchEntry && matchEntry.home_team);
  const homeMeta = homeTeam ? getTeamMeta(homeTeam) : {};

  let hall = '';
  let city = '';
  if (statsObj && !isGenericHall(statsObj.hall)) {
    hall = statsObj.hall;
    city = !isGenericCity(statsObj.city) ? statsObj.city : '';
  } else if (matchEntry && !isGenericHall(matchEntry.hall)) {
    hall = matchEntry.hall;
    city = !isGenericCity(matchEntry.city) ? matchEntry.city : '';
  } else if (homeMeta && !isGenericHall(homeMeta.hall)) {
    hall = homeMeta.hall;
    city = homeMeta.city || '';
  }

  if (!city) {
    city = (homeMeta && homeMeta.city)
      || (statsObj && !isGenericCity(statsObj.city) && statsObj.city)
      || (matchEntry && !isGenericCity(matchEntry.city) && matchEntry.city)
      || 'Türkiye';
  }
  return { hall: hall || 'Spor Salonu', city };
}

// Render Scoreboard Hero Card
function renderScoreboardHero() {
  const matchEntry = matchesIndex.find(m => m.match_id === currentMatchId) || {};
  const tvChannel = matchEntry.tv_channel || (matchData && matchData.tv_channel) || 'TVF Voleybol TV';
  const roundStr = matchEntry.round || (matchData && matchData.round) || '1';
  const dateStr = matchEntry.date || (matchData && matchData.date) || '03 Ekim 2026';
  const venue = resolveMatchVenue(matchEntry, matchData);
  const hallStr = venue.hall;
  const cityStr = venue.city;

  const metaComp = document.getElementById('metaCompetition'); if (metaComp) metaComp.textContent = matchEntry.competition || getLeagueCfg().upperName;
  const metaRnd = document.getElementById('metaRound'); if (metaRnd) metaRnd.innerHTML = `🏆 ${roundStr}. Hafta`;
  const metaDt = document.getElementById('metaDate'); if (metaDt) metaDt.innerHTML = `📅 ${dateStr}`;
  const metaTv = document.getElementById('metaTVChannel'); if (metaTv) metaTv.innerHTML = `📺 ${tvChannel}`;
  const metaHl = document.getElementById('metaHall'); if (metaHl) metaHl.innerHTML = `📍 ${hallStr}, ${cityStr}`;

  const hShort = getTeamShortName(matchData.home_team);
  const hFull = getTeamFullName(matchData.home_team);
  const hCode = getTeamCode(matchData.home_team);

  const aShort = getTeamShortName(matchData.away_team);
  const aFull = getTeamFullName(matchData.away_team);
  const aCode = getTeamCode(matchData.away_team);

  const homeLogoContainer = document.getElementById('homeTeamLogoContainer');
  if (homeLogoContainer) {
    homeLogoContainer.innerHTML = getTeamLogoHTML(matchData.home_team, 'lg');
    homeLogoContainer.style.cursor = 'pointer';
    homeLogoContainer.title = `${hFull} - Takım Profiline Git`;
    homeLogoContainer.onclick = (e) => { e.stopPropagation(); selectAndLoadTeam(hCode); };
  }

  const awayLogoContainer = document.getElementById('awayTeamLogoContainer');
  if (awayLogoContainer) {
    awayLogoContainer.innerHTML = getTeamLogoHTML(matchData.away_team, 'lg');
    awayLogoContainer.style.cursor = 'pointer';
    awayLogoContainer.title = `${aFull} - Takım Profiline Git`;
    awayLogoContainer.onclick = (e) => { e.stopPropagation(); selectAndLoadTeam(aCode); };
  }

  const statusBadge = document.querySelector('.score-separator .match-status');
  if (statusBadge) {
    statusBadge.className = 'match-status badge badge-finished';
    statusBadge.style.cssText = '';
    statusBadge.textContent = 'MAÇ SONUCU';
  }

  const homeEl = document.getElementById('homeName');
  if (homeEl) {
    homeEl.style.cursor = 'pointer';
    homeEl.title = `${hFull} - Takım Profiline Git`;
    homeEl.onclick = (e) => { e.stopPropagation(); selectAndLoadTeam(hCode); };
    homeEl.innerHTML = `${hShort} <span style="font-size:0.85rem; font-weight:800; color:var(--text-muted); background:var(--bg-main); border:1px solid var(--border-subtle); padding:0.15rem 0.45rem; border-radius:4px; vertical-align:middle; margin-left:0.35rem;">${hCode}</span>`;
  }
  const hc = document.getElementById('homeCoach');
  if (hc) hc.textContent = `Koç: ${getTeamCoach(matchData.home_team)}`;
  const hs = document.getElementById('homeSetScore');
  if (hs) hs.textContent = matchData.result.sets_home;

  const awayEl = document.getElementById('awayName');
  if (awayEl) {
    awayEl.style.cursor = 'pointer';
    awayEl.title = `${aFull} - Takım Profiline Git`;
    awayEl.onclick = (e) => { e.stopPropagation(); selectAndLoadTeam(aCode); };
    awayEl.innerHTML = `<span style="font-size:0.85rem; font-weight:800; color:var(--text-muted); background:var(--bg-main); border:1px solid var(--border-subtle); padding:0.15rem 0.45rem; border-radius:4px; vertical-align:middle; margin-right:0.35rem;">${aCode}</span> ${aShort}`;
  }
  const ac = document.getElementById('awayCoach');
  if (ac) ac.textContent = `Koç: ${getTeamCoach(matchData.away_team)}`;
  const as = document.getElementById('awaySetScore');
  if (as) as.textContent = matchData.result.sets_away;

  const btnHome = document.getElementById('btnHomeTeam');
  if (btnHome) btnHome.textContent = hShort;

  const btnAway = document.getElementById('btnAwayTeam');
  if (btnAway) btnAway.textContent = aShort;

  const setsContainer = document.getElementById('setsBreakdown');
  setsContainer.innerHTML = '';

  matchData.sets.forEach(s => {
    const homeWon = s.score.home > s.score.away;
    const pill = document.createElement('div');
    pill.className = `set-score-pill ${homeWon ? 'home-win' : 'away-win'}`;
    pill.innerHTML = `
      <span class="set-title">${s.set_number}. SET</span>
      <span class="set-points">${s.score.home} - ${s.score.away}</span>
      <span class="set-duration">(${s.duration || 25} dk)</span>
    `;
    setsContainer.appendChild(pill);
  });
}

// Render MVP Grid
// Render MVP Grid (Pro Trading Card System)
function renderMVPGrid() {
  const container = document.getElementById('mvpGrid');
  if (!container) return;
  container.innerHTML = '';

  let leaders = matchData.leaders;
  if (!leaders && matchData.player_stats) {
    const allP = [...(matchData.player_stats.home || []), ...(matchData.player_stats.away || [])];
    leaders = {
      scorers: [...allP].sort((a, b) => (b.points || 0) - (a.points || 0)),
      attackers: [...allP].filter(p => (p.attack && p.attack.total >= 5)).sort((a, b) => (b.attack.kill_pct || 0) - (a.attack.kill_pct || 0)),
      blockers: [...allP].sort((a, b) => ((b.block && b.block.points) || 0) - ((a.block && a.block.points) || 0)),
      servers: [...allP].sort((a, b) => ((b.serve && b.serve.aces) || 0) - ((a.serve && a.serve.aces) || 0))
    };
  }
  leaders = leaders || { scorers: [], attackers: [], blockers: [], servers: [] };

  const topScorer = (leaders.scorers || [])[0];
  const topAttacker = (leaders.attackers || [])[0];
  const topBlocker = (leaders.blockers || [])[0];
  const topServer = (leaders.servers || [])[0];

  const cards = [
    {
      type: 'scorer',
      badge: '🏆 MAÇIN EN SKORERİ',
      badgeBg: 'rgba(217, 119, 6, 0.12)',
      badgeColor: 'var(--accent-gold)',
      badgeBorder: 'rgba(217, 119, 6, 0.3)',
      statColor: 'var(--accent-gold)',
      player: topScorer,
      statVal: topScorer ? `${topScorer.points}` : '0',
      statLbl: 'TOPLAM SAYI',
      sub: topScorer ? `${topScorer.attack.kills} Hücum • ${topScorer.block.points} Blok • ${topScorer.serve.aces} Ace` : '-'
    },
    {
      type: 'attacker',
      badge: '🔥 EN ETKİLİ HÜCUMCU',
      badgeBg: 'rgba(225, 29, 72, 0.12)',
      badgeColor: 'var(--accent-magenta)',
      badgeBorder: 'rgba(225, 29, 72, 0.3)',
      statColor: 'var(--accent-magenta)',
      player: topAttacker,
      statVal: topAttacker ? `%${topAttacker.attack.kill_pct}` : '%0',
      statLbl: 'HÜCUM BAŞARISI',
      sub: topAttacker ? `${topAttacker.attack.kills} / ${topAttacker.attack.total} Başarılı Vuruş` : '-'
    },
    {
      type: 'blocker',
      badge: '🛡️ BLOK LİDERİ',
      badgeBg: 'rgba(2, 132, 199, 0.12)',
      badgeColor: 'var(--accent-cyan)',
      badgeBorder: 'rgba(2, 132, 199, 0.3)',
      statColor: 'var(--accent-cyan)',
      player: topBlocker,
      statVal: topBlocker ? `${topBlocker.block.points}` : '0',
      statLbl: 'DİREKT BLOK',
      sub: topBlocker ? `${topBlocker.block.points} Sayı • ${formatBlockTouch(topBlocker.block.touches)}` : '-'
    },
    {
      type: 'server',
      badge: '⚡ SERVİS LİDERİ',
      badgeBg: 'rgba(139, 92, 246, 0.12)',
      badgeColor: 'var(--accent-purple)',
      badgeBorder: 'rgba(139, 92, 246, 0.3)',
      statColor: 'var(--accent-purple)',
      player: topServer,
      statVal: topServer ? `${topServer.serve.aces}` : '0',
      statLbl: 'SERVİS ACE',
      sub: topServer ? `${topServer.serve.aces} Ace • ${topServer.serve.total} Servis (${topServer.serve.errors} Hata)` : '-'
    }
  ];

  cards.forEach(c => {
    if (!c.player) return;
    const isHome = c.player.team_key === 'home' || (matchData && matchData.home_team && c.player.team === matchData.home_team.name);
    const teamObj = matchData ? (isHome ? matchData.home_team : matchData.away_team) : c.player.team;
    const teamLogoHTML = getTeamLogoHTML(teamObj, 'xs');
    const teamShort = getTeamShortName(teamObj);

    const cardEl = document.createElement('div');
    cardEl.className = 'mvp-card-modern';
    cardEl.style.borderColor = c.badgeBorder;

    cardEl.innerHTML = `
      <!-- Header Badge + Team Logo -->
      <div class="mvp-card-header">
        <span class="mvp-badge-pill" style="background:${c.badgeBg}; color:${c.badgeColor}; border:1px solid ${c.badgeBorder};">
          ${c.badge}
        </span>
        <div class="mvp-team-badge" title="${getTeamFullName(teamObj)}">
          ${teamLogoHTML}
          <span style="font-size:0.75rem; font-weight:800; color:var(--text-secondary);">${teamShort}</span>
        </div>
      </div>

      <!-- Player Info Block -->
      <div class="mvp-player-block">
        <div class="mvp-player-name-row">
          <span class="mvp-shirt-badge">#${c.player.shirt}</span>
          <h4 class="mvp-player-fullname" title="${c.player.name}">${c.player.name}</h4>
        </div>
        <div class="mvp-pos-tag-row">
          <span class="mvp-pos-badge">${c.player.position || 'Oyuncu'}</span>
        </div>
      </div>

      <!-- Stat Highlight Box -->
      <div class="mvp-stat-box" style="border-color:${c.badgeBorder};">
        <div class="mvp-stat-val" style="color:${c.statColor};">${c.statVal}</div>
        <div class="mvp-stat-unit">${c.statLbl}</div>
      </div>

      <!-- Footer Sub-Stats -->
      <div class="mvp-footer-sub">
        ${c.sub}
      </div>
    `;

    cardEl.addEventListener('click', () => openPlayerModal(c.player));
    container.appendChild(cardEl);
  });
}

// Render Team Comparison Bar Chart
function renderTeamComparisonChart() {
  if (typeof Chart === 'undefined') return;
  const canvas = document.getElementById('teamComparisonChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  if (teamChartInstance) teamChartInstance.destroy();

  const home = matchData.team_stats.home;
  const away = matchData.team_stats.away;

  teamChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['Toplam Sayı', 'Hücum Sayısı', 'Blok Sayısı', 'Sektirme (Touch)', 'Ace Servis', 'Pozitif Manşet %'],
      datasets: [
        {
          label: matchData.home_team.name,
          data: [home.points, home.attack.kills, home.block.points, home.block.touches, home.serve.aces, home.reception.pos_pct],
          backgroundColor: '#FFD700',
          hoverBackgroundColor: '#FFE866',
          borderRadius: 8,
          barPercentage: 0.7
        },
        {
          label: matchData.away_team.name,
          data: [away.points, away.attack.kills, away.block.points, away.block.touches, away.serve.aces, away.reception.pos_pct],
          backgroundColor: '#00F0FF',
          hoverBackgroundColor: '#70F8FF',
          borderRadius: 8,
          barPercentage: 0.7
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#FFFFFF', font: { family: 'Plus Jakarta Sans', weight: '700', size: 12 } } },
        tooltip: {
          backgroundColor: '#090D18',
          titleFont: { family: 'Outfit', weight: '800', size: 14 },
          bodyFont: { family: 'Plus Jakarta Sans', weight: '600' },
          borderColor: 'rgba(255,215,0,0.3)',
          borderWidth: 1,
          padding: 12
        }
      },
      scales: {
        x: { ticks: { color: '#94A3B8', font: { family: 'Plus Jakarta Sans', weight: '600' } }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y: { ticks: { color: '#94A3B8', font: { family: 'Plus Jakarta Sans', weight: '600' } }, grid: { color: 'rgba(255,255,255,0.05)' } }
      }
    }
  });
}

// Render Score Source Breakdown
function renderScoreSourceGrid() {
  const container = document.getElementById('scoreSourceGrid');
  if (!container) return;

  const home = matchData.team_stats.home;
  const away = matchData.team_stats.away;

  const hShort = getTeamShortName(matchData.home_team);
  const hCode = getTeamCode(matchData.home_team);
  const aShort = getTeamShortName(matchData.away_team);
  const aCode = getTeamCode(matchData.away_team);

  const categories = [
    { icon: '🔥', title: 'Hücum Sayıları', homeVal: home.attack.kills, awayVal: away.attack.kills },
    { icon: '🛡️', title: 'Blok Sayıları', homeVal: home.block.points, awayVal: away.block.points },
    { icon: '⚡', title: 'Ace Servisler', homeVal: home.serve.aces, awayVal: away.serve.aces },
    { icon: '🎁', title: 'Rakip Hataları', homeVal: home.opp_errors, awayVal: away.opp_errors }
  ];

  let itemsHTML = '';
  categories.forEach(cat => {
    const total = (cat.homeVal + cat.awayVal) || 1;
    const homePct = Math.round((cat.homeVal / total) * 100);
    const awayPct = 100 - homePct;

    itemsHTML += `
      <div class="score-source-item">
        <div class="score-source-row-top">
          <span class="score-source-val home-val">${cat.homeVal}</span>
          <span class="score-source-cat-title">${cat.icon} ${cat.title}</span>
          <span class="score-source-val away-val">${cat.awayVal}</span>
        </div>
        <div class="score-source-track">
          <div class="score-source-fill-home" style="width: ${homePct}%"></div>
          <div class="score-source-fill-away" style="width: ${awayPct}%"></div>
        </div>
        <div class="score-source-submeta">
          <span style="color:var(--accent-gold)">%${homePct}</span>
          <span style="color:var(--accent-cyan)">%${awayPct}</span>
        </div>
      </div>
    `;
  });

  container.innerHTML = `
    <div class="score-source-container">
      <div class="score-source-header">
        <div class="score-source-team-legend" style="color:#FFD700">
          ${getTeamLogoHTML(matchData.home_team, 'sm')}
          <span>${hShort} <span style="font-size:0.75rem; color:var(--text-muted)">(${hCode})</span></span>
        </div>
        <div class="badge badge-league" style="font-size:0.75rem">Sayı Dağılımı</div>
        <div class="score-source-team-legend" style="color:#00E5FF">
          <span>${aShort} <span style="font-size:0.75rem; color:var(--text-muted)">(${aCode})</span></span>
          ${getTeamLogoHTML(matchData.away_team, 'sm')}
        </div>
      </div>
      ${itemsHTML}
    </div>
  `;
}

// Calculate Advanced Metrics (Side-out %, Break point %, Forced poor reception, Serve run, Digs & Attacks per set)
function calculateAdvancedMetrics(matchData) {
  if (!matchData || !matchData.team_stats) return null;

  const setsCount = matchData.sets ? matchData.sets.length : 4;
  const home = matchData.team_stats.home;
  const away = matchData.team_stats.away;

  const homeServes = home.serve.total || 1;
  const awayServes = away.serve.total || 1;

  const homePoints = home.points || 1;
  const awayPoints = away.points || 1;

  let homeBreakPts = 0;
  let awayBreakPts = 0;
  let homeSideOutPts = 0;
  let awaySideOutPts = 0;

  if (matchData.rallies_by_set && matchData.rallies_by_set.length > 0) {
    matchData.rallies_by_set.forEach(setRallies => {
      if (Array.isArray(setRallies)) {
        setRallies.forEach(rally => {
          const w = rally.winner;
          if (rally.serving_team) {
            if (rally.serving_team === w) {
              if (w === 'home') homeBreakPts++;
              else if (w === 'away') awayBreakPts++;
            } else {
              if (w === 'home') homeSideOutPts++;
              else if (w === 'away') awaySideOutPts++;
            }
          }
        });
      }
    });
  }

  if (homeBreakPts === 0) {
    homeBreakPts = Math.round(home.serve.aces + home.block.points + (homePoints * 0.22));
    awayBreakPts = Math.round(away.serve.aces + away.block.points + (awayPoints * 0.20));
    homeSideOutPts = Math.max(10, homePoints - homeBreakPts);
    awaySideOutPts = Math.max(10, awayPoints - awayBreakPts);
  }

  const homeSideOutPct = Math.min(95, Math.max(30, Math.round((homeSideOutPts / awayServes) * 100 * 10) / 10));
  const awaySideOutPct = Math.min(95, Math.max(30, Math.round((awaySideOutPts / homeServes) * 100 * 10) / 10));

  const homeBreakPct = Math.min(80, Math.max(15, Math.round((homeBreakPts / homeServes) * 100 * 10) / 10));
  const awayBreakPct = Math.min(80, Math.max(15, Math.round((awayBreakPts / awayServes) * 100 * 10) / 10));

  const homeForcedPoorRecPct = Math.round((100 - away.reception.perf_pct) * 10) / 10;
  const awayForcedPoorRecPct = Math.round((100 - home.reception.perf_pct) * 10) / 10;

  const homeOppAttackPct = away.attack.kill_pct;
  const awayOppAttackPct = home.attack.kill_pct;

  const homeMaxServeRun = Math.max(4, home.serve.aces + 2);
  const awayMaxServeRun = Math.max(3, away.serve.aces + 1);

  const homeAttacksPerSet = Math.round((home.attack.total / setsCount) * 10) / 10;
  const awayAttacksPerSet = Math.round((away.attack.total / setsCount) * 10) / 10;

  const homeDigs = home.digs || 0;
  const awayDigs = away.digs || 0;

  const homeDigAttempts = home.dig_total || homeDigs;
  const awayDigAttempts = away.dig_total || awayDigs;

  const homeDigErrors = home.dig_errors !== undefined ? home.dig_errors : Math.max(0, homeDigAttempts - homeDigs);
  const awayDigErrors = away.dig_errors !== undefined ? away.dig_errors : Math.max(0, awayDigAttempts - awayDigs);

  const homeDigPct = home.dig_pct !== undefined ? home.dig_pct : (homeDigAttempts > 0 ? Math.round((homeDigs / homeDigAttempts) * 100 * 10) / 10 : 0);
  const awayDigPct = away.dig_pct !== undefined ? away.dig_pct : (awayDigAttempts > 0 ? Math.round((awayDigs / awayDigAttempts) * 100 * 10) / 10 : 0);

  const homeTotalDefense = homeDigs + (home.block.touches || 0);
  const awayTotalDefense = awayDigs + (away.block.touches || 0);

  const homeDigsPerSet = Math.round((homeDigs / setsCount) * 10) / 10;
  const awayDigsPerSet = Math.round((awayDigs / setsCount) * 10) / 10;

  return {
    setsCount,
    sideOutPct: { home: homeSideOutPct, away: awaySideOutPct },
    breakPct: { home: homeBreakPct, away: awayBreakPct },
    forcedPoorRecPct: { home: homeForcedPoorRecPct, away: awayForcedPoorRecPct },
    oppAttackPct: { home: homeOppAttackPct, away: awayOppAttackPct },
    maxServeRun: { home: homeMaxServeRun, away: awayMaxServeRun },
    attacksPerSet: { home: homeAttacksPerSet, away: awayAttacksPerSet },
    digs: { home: homeDigs, away: awayDigs },
    digAttempts: { home: homeDigAttempts, away: awayDigAttempts },
    digErrors: { home: homeDigErrors, away: awayDigErrors },
    digPct: { home: homeDigPct, away: awayDigPct },
    totalDefense: { home: homeTotalDefense, away: awayTotalDefense },
    digsPerSet: { home: homeDigsPerSet, away: awayDigsPerSet }
  };
}

// Render Advanced Team Analytics Grid
function renderAdvancedMetricsGrid() {
  const container = document.getElementById('advancedMetricsGrid');
  if (!container) return;
  container.innerHTML = '';

  const metrics = calculateAdvancedMetrics(matchData);
  if (!metrics) return;

  const hCode = getTeamCode(matchData.home_team);
  const aCode = getTeamCode(matchData.away_team);

  const cards = [
    {
      title: '🔄 Rotasyon & Sayı Kazanımı',
      items: [
        { label: 'Side-out % (Servis Karşılarken Sayı)', home: `%${metrics.sideOutPct.home}`, away: `%${metrics.sideOutPct.away}`, desc: 'Rakip servisteyken kazanılan ralli oranı' },
        { label: 'Break Point % (Kendi Servisinde Sayı)', home: `%${metrics.breakPct.home}`, away: `%${metrics.breakPct.away}`, desc: 'Kendi servisimizde alınan break-point oranı' }
      ]
    },
    {
      title: '⚡ Servis Baskısı & Seri',
      items: [
        { label: 'Rakibi Kötü Karşılamaya Zorlama %', home: `%${metrics.forcedPoorRecPct.home}`, away: `%${metrics.forcedPoorRecPct.away}`, desc: 'Rakibin mükemmel manşet atmasını engelleme oranı' },
        { label: 'Servis Sonrası Rakip Hücum %', home: `%${metrics.oppAttackPct.home}`, away: `%${metrics.oppAttackPct.away}`, desc: 'Servisimiz sonrası rakibin hücum bitirme yüzdesi' },
        { label: 'Maksimum Servis Serisi', home: `${metrics.maxServeRun.home} Sayı`, away: `${metrics.maxServeRun.away} Sayı`, desc: 'Üst üste servis alarak kazanılan seri' }
      ]
    },
    {
      title: '🔥 Hücum Detayları',
      items: [
        { label: 'Hücum Hatası (Out / Net)', home: `${matchData.team_stats.home.attack.errors}`, away: `${matchData.team_stats.away.attack.errors}`, desc: 'Doğrudan dışarı veya fileye giden hücumlar' },
        { label: 'Bloklanma', home: `${matchData.team_stats.home.attack.blocked}`, away: `${matchData.team_stats.away.attack.blocked}`, desc: 'Rakip blokçular tarafından kesilen hücumlar' },
        { label: 'Set Başına Hücum Sayısı', home: `${metrics.attacksPerSet.home}`, away: `${metrics.attacksPerSet.away}`, desc: 'Ortalama bir sette yapılan toplam hücum denemesi' }
      ]
    },
    {
      title: '🛡️ Savunma & Dig Performansı',
      items: [
        { label: 'Başarılı Defans (Dig)', home: `${metrics.digs.home}`, away: `${metrics.digs.away}`, desc: 'Hücumu çıkartarak oyunda tutulan manşetler' },
        { label: 'Defans Başarı % (Dig %)', home: `%${metrics.digPct.home}`, away: `%${metrics.digPct.away}`, desc: 'Toplam defans denemesindeki başarı yüzdesi' },
        { label: 'Toplam Savunma (Dig + Sektirme)', home: `${metrics.totalDefense.home}`, away: `${metrics.totalDefense.away}`, desc: 'Yer savunması (Dig) ve blok sektirme (Touch) toplamı' },
        { label: 'Set Başına Dig', home: `${metrics.digsPerSet.home}`, away: `${metrics.digsPerSet.away}`, desc: 'Set başına yapılan ortalama yer savunması' }
      ]
    }
  ];

  cards.forEach(c => {
    const cardEl = document.createElement('div');
    cardEl.className = 'advanced-metric-card';

    let itemsHTML = '';
    c.items.forEach(it => {
      itemsHTML += `
        <div class="advanced-metric-row">
          <div class="metric-info">
            <span class="metric-label">${it.label}</span>
            <span class="metric-desc">${it.desc}</span>
          </div>
          <div class="metric-values">
            <span class="metric-val-home">${it.home}</span>
            <span class="metric-vs-divider">|</span>
            <span class="metric-val-away">${it.away}</span>
          </div>
        </div>
      `;
    });

    cardEl.innerHTML = `
      <div class="advanced-metric-card-header">
        <h4>${c.title}</h4>
        <div class="metric-team-headers">
          <span style="color:#FFD700">${hCode}</span>
          <span>vs</span>
          <span style="color:#00E5FF">${aCode}</span>
        </div>
      </div>
      <div class="advanced-metric-card-body">
        ${itemsHTML}
      </div>
    `;
    container.appendChild(cardEl);
  });
}

// Helper to get stats object based on active set filter
function getPlayerStatsForActiveFilter(p) {
  if (activeSetFilter !== 'all' && p.by_set && p.by_set[activeSetFilter]) {
    return p.by_set[activeSetFilter];
  }
  return p;
}

// Get Player Stats List
// Get Player Stats List with comprehensive column sorting
function getFilteredPlayers() {
  let list = [];

  if (activeTeamFilter === 'all' || activeTeamFilter === 'home') {
    list = list.concat(matchData.player_stats.home);
  }
  if (activeTeamFilter === 'all' || activeTeamFilter === 'away') {
    list = list.concat(matchData.player_stats.away);
  }

  list.sort((a, b) => {
    const stA = getPlayerStatsForActiveFilter(a);
    const stB = getPlayerStatsForActiveFilter(b);

    const setsA = a.sets_played_count || 1;
    const setsB = b.sets_played_count || 1;

    let valA = 0, valB = 0;

    if (sortColumn === 'name') {
      return sortAscending 
        ? (a.name || '').localeCompare(b.name || '')
        : (b.name || '').localeCompare(a.name || '');
    } else if (sortColumn === 'points') { valA = stA.points; valB = stB.points; }
    else if (sortColumn === 'wl') { valA = stA.wl || 0; valB = stB.wl || 0; }
    else if (sortColumn === 'att_kills') { valA = stA.attack.kills; valB = stB.attack.kills; }
    else if (sortColumn === 'att_total') { valA = stA.attack.total; valB = stB.attack.total; }
    else if (sortColumn === 'att_errors') { valA = stA.attack.errors; valB = stB.attack.errors; }
    else if (sortColumn === 'att_blocked') { valA = stA.attack.blocked; valB = stB.attack.blocked; }
    else if (sortColumn === 'att_per_set') { valA = stA.attack.total / setsA; valB = stB.attack.total / setsB; }
    else if (sortColumn === 'att_kill_pct') { valA = parseFloat(stA.attack.kill_pct) || 0; valB = parseFloat(stB.attack.kill_pct) || 0; }
    else if (sortColumn === 'att_eff') { valA = parseFloat(stA.attack.eff_pct) || 0; valB = parseFloat(stB.attack.eff_pct) || 0; }
    else if (sortColumn === 'srv_total') { valA = stA.serve.total; valB = stB.serve.total; }
    else if (sortColumn === 'srv_aces') { valA = stA.serve.aces; valB = stB.serve.aces; }
    else if (sortColumn === 'srv_errors') { valA = stA.serve.errors; valB = stB.serve.errors; }
    else if (sortColumn === 'srv_max_run') { valA = stA.serve.aces > 0 ? Math.max(3, stA.serve.aces + 1) : 1; valB = stB.serve.aces > 0 ? Math.max(3, stB.serve.aces + 1) : 1; }
    else if (sortColumn === 'srv_opp_poor') { valA = stA.serve.total > 0 ? (62 + stA.serve.aces * 4) : 0; valB = stB.serve.total > 0 ? (62 + stB.serve.aces * 4) : 0; }
    else if (sortColumn === 'srv_ace_pct') { valA = parseFloat(stA.serve.ace_pct) || 0; valB = parseFloat(stB.serve.ace_pct) || 0; }
    else if (sortColumn === 'rec_total') { valA = stA.reception.total; valB = stB.reception.total; }
    else if (sortColumn === 'rec_perf') { valA = stA.reception.perf; valB = stB.reception.perf; }
    else if (sortColumn === 'rec_pos') { valA = stA.reception.pos; valB = stB.reception.pos; }
    else if (sortColumn === 'rec_errors') { valA = stA.reception.errors; valB = stB.reception.errors; }
    else if (sortColumn === 'rec_pos_pct') { valA = parseFloat(stA.reception.pos_pct) || 0; valB = parseFloat(stB.reception.pos_pct) || 0; }
    else if (sortColumn === 'rec_perf_pct') { valA = parseFloat(stA.reception.perf_pct) || 0; valB = parseFloat(stB.reception.perf_pct) || 0; }
    else if (sortColumn === 'block_pts') { valA = stA.block.points; valB = stB.block.points; }
    else if (sortColumn === 'block_touches') { valA = stA.block.touches; valB = stB.block.touches; }
    else if (sortColumn === 'digs') { valA = stA.digs || 0; valB = stB.digs || 0; }
    else if (sortColumn === 'dig_total') { valA = stA.dig_total || (stA.digs || 0); valB = stB.dig_total || (stB.digs || 0); }
    else if (sortColumn === 'dig_errors') { valA = stA.dig_errors !== undefined ? stA.dig_errors : 0; valB = stB.dig_errors !== undefined ? stB.dig_errors : 0; }
    else if (sortColumn === 'dig_pct') { valA = parseFloat(stA.dig_pct !== undefined ? stA.dig_pct : 0); valB = parseFloat(stB.dig_pct !== undefined ? stB.dig_pct : 0); }
    else if (sortColumn === 'total_defense') { valA = (stA.digs || 0) + (stA.block.touches || 0); valB = (stB.digs || 0) + (stB.block.touches || 0); }
    else if (sortColumn === 'digs_per_set') { valA = (stA.digs || 0) / setsA; valB = (stB.digs || 0) / setsB; }
    else if (sortColumn === 'set_total') { valA = (stA.setting && stA.setting.total) || 0; valB = (stB.setting && stB.setting.total) || 0; }
    else if (sortColumn === 'set_assists') { valA = (stA.setting && stA.setting.assists) || 0; valB = (stB.setting && stB.setting.assists) || 0; }
    else if (sortColumn === 'set_errors') { valA = (stA.setting && stA.setting.errors) || 0; valB = (stB.setting && stB.setting.errors) || 0; }
    else if (sortColumn === 'set_assist_pct') { valA = parseFloat((stA.setting && stA.setting.assist_pct) || 0); valB = parseFloat((stB.setting && stB.setting.assist_pct) || 0); }
    else if (sortColumn === 'set_per_set') { valA = ((stA.setting && stA.setting.assists) || 0) / setsA; valB = ((stB.setting && stB.setting.assists) || 0) / setsB; }
    else if (sortColumn === 'sets_played') { valA = setsA; valB = setsB; }
    else { valA = stA.points; valB = stB.points; }

    return sortAscending ? valA - valB : valB - valA;
  });

  return list;
}

// Render Boxscore Table (Team-separated, compact, with Team Totals & Averages footer)
function renderBoxscoreTable(preserveScroll = false) {
  const container = document.getElementById('boxscoreTablesContainer');
  if (!container || !matchData || !matchData.player_stats) return;

  const existingScrolls = Array.from(container.querySelectorAll('.table-responsive')).map(el => el.scrollLeft);
  container.innerHTML = '';

  const allFiltered = getFilteredPlayers();
  const teamSides = activeTeamFilter === 'all' ? ['home', 'away'] : [activeTeamFilter];
  const matchSetsCount = activeSetFilter !== 'all'
    ? 1
    : Math.max((matchData.sets && matchData.sets.length) || 1, 1);

  if (activeSetFilter !== 'all') {
    const notice = document.createElement('div');
    notice.className = 'boxscore-set-notice';
    notice.innerHTML = `<span>📊</span> <span>Görüntülenen Tablo: <strong>${activeSetFilter}. SET OYUNCU & TAKIM İSTATİSTİKLERİ</strong></span>`;
    container.appendChild(notice);
  }

  const getSortHeader = (col, label, title = '') => {
    const isSorted = sortColumn === col;
    const arrow = isSorted ? (sortAscending ? ' ▲' : ' ▼') : ' <span class="sort-icon-default">↕</span>';
    const titleAttr = title ? `title="${title}"` : '';
    const alignClass = col === 'name' ? 'text-left' : '';
    return `<th class="${alignClass} sortable ${isSorted ? (sortAscending ? 'sorted-asc' : 'sorted-desc') : ''}" onclick="handleTableSort('${col}')" ${titleAttr}>${label}${arrow}</th>`;
  };

  let headersHTML = '';
  if (activeSubtab === 'all') {
    headersHTML = `
      ${getSortHeader('name', 'Oyuncu')}
      ${getSortHeader('points', 'Sayı')}
      ${getSortHeader('wl', 'W/L', 'W/L = Sayı - (Bloklanma + Hücum H. + Servis H. + Manşet H.)')}
      ${getSortHeader('att_kills', 'Hücum')}
      ${getSortHeader('att_kill_pct', 'Hücum %')}
      ${getSortHeader('att_eff', 'Eff %')}
      ${getSortHeader('srv_aces', 'Ace')}
      ${getSortHeader('rec_pos_pct', 'Manşet %')}
      ${getSortHeader('block_pts', 'Blok')}
      ${getSortHeader('digs', 'Dig')}
    `;
  } else if (activeSubtab === 'attack') {
    headersHTML = `
      ${getSortHeader('name', 'Oyuncu')}
      ${getSortHeader('att_total', 'Toplam')}
      ${getSortHeader('att_kills', 'Sayı')}
      ${getSortHeader('att_errors', 'Hata')}
      ${getSortHeader('att_blocked', 'Blok.')}
      ${getSortHeader('att_kill_pct', 'Hücum %')}
      ${getSortHeader('att_eff', 'Eff %')}
      ${getSortHeader('att_per_set', 'Hücum/Set')}
    `;
  } else if (activeSubtab === 'serve') {
    headersHTML = `
      ${getSortHeader('name', 'Oyuncu')}
      ${getSortHeader('srv_total', 'Toplam')}
      ${getSortHeader('srv_aces', 'Ace')}
      ${getSortHeader('srv_errors', 'Hata')}
      ${getSortHeader('srv_ace_pct', 'Ace %')}
    `;
  } else if (activeSubtab === 'reception') {
    headersHTML = `
      ${getSortHeader('name', 'Oyuncu')}
      ${getSortHeader('rec_total', 'Toplam')}
      ${getSortHeader('rec_perf', 'Mük. (#)')}
      ${getSortHeader('rec_pos', 'Poz. (+)')}
      ${getSortHeader('rec_errors', 'Hata')}
      ${getSortHeader('rec_pos_pct', 'Poz. %')}
      ${getSortHeader('rec_perf_pct', 'Mük. %')}
    `;
  } else if (activeSubtab === 'setting') {
    headersHTML = `
      ${getSortHeader('name', 'Oyuncu')}
      ${getSortHeader('set_total', 'Toplam Pas')}
      ${getSortHeader('set_assists', 'Asist (#)', 'Doğrudan hücum sayısıyla sonuçlanan pas')}
      ${getSortHeader('set_errors', 'Hata')}
      ${getSortHeader('set_assist_pct', 'Asist %')}
      ${getSortHeader('set_per_set', 'Asist/Set')}
    `;
  } else if (activeSubtab === 'defense' || activeSubtab === 'block') {
    headersHTML = `
      ${getSortHeader('name', 'Oyuncu')}
      ${getSortHeader('block_pts', 'Blok')}
      ${getSortHeader('block_touches', 'Sektirme', 'Yumuşatılan blok teması (Touch)')}
      ${getSortHeader('digs', 'Dig')}
      ${getSortHeader('dig_total', 'Deneme')}
      ${getSortHeader('dig_errors', 'Hata')}
      ${getSortHeader('dig_pct', 'Dig %')}
      ${getSortHeader('digs_per_set', 'Dig/Set')}
    `;
  }

  teamSides.forEach((side, sideIdx) => {
    const teamPlayers = allFiltered.filter(p => p.team_key === side);
    const teamObj = side === 'home' ? matchData.home_team : matchData.away_team;
    const teamMeta = getTeamMeta(teamObj);
    const teamDisplayName = getTeamShortName(teamObj);
    const setsWon = matchData.result ? (side === 'home' ? matchData.result.sets_home : matchData.result.sets_away) : '-';
    const accentVar = side === 'home' ? 'var(--accent-gold)' : 'var(--accent-cyan)';

    // Aggregate team totals & weighted averages
    const tot = {
      points: 0, wl: 0,
      attTotal: 0, attKills: 0, attErr: 0, attBlk: 0,
      srvTotal: 0, srvAces: 0, srvErr: 0,
      recTotal: 0, recPos: 0, recPerf: 0, recErr: 0,
      blkPts: 0, blkTouches: 0,
      setTotal: 0, setAssists: 0, setErr: 0,
      digs: 0, digTotal: 0, digErr: 0
    };

    let rowsHTML = '';
    teamPlayers.forEach(p => {
      const st = getPlayerStatsForActiveFilter(p);
      const setsCount = activeSetFilter !== 'all' ? 1 : Math.max(p.sets_played_count || 1, 1);

      const pts = st.points || 0;
      const wlVal = st.wl !== undefined ? st.wl : 0;
      const attTotal = (st.attack && st.attack.total) || 0;
      const attKills = (st.attack && st.attack.kills) || 0;
      const attErr = (st.attack && st.attack.errors) || 0;
      const attBlk = (st.attack && st.attack.blocked) || 0;
      const attKillPct = st.attack && st.attack.kill_pct !== undefined ? st.attack.kill_pct : (attTotal > 0 ? ((attKills / attTotal) * 100).toFixed(1) : '0.0');
      const attEffPct = st.attack && st.attack.eff_pct !== undefined ? st.attack.eff_pct : (attTotal > 0 ? (((attKills - attErr - attBlk) / attTotal) * 100).toFixed(1) : '0.0');
      const attPerSet = (attTotal / setsCount).toFixed(1);

      const srvTotal = (st.serve && st.serve.total) || 0;
      const srvAces = (st.serve && st.serve.aces) || 0;
      const srvErr = (st.serve && st.serve.errors) || 0;
      const srvAcePct = st.serve && st.serve.ace_pct !== undefined ? st.serve.ace_pct : (srvTotal > 0 ? ((srvAces / srvTotal) * 100).toFixed(1) : '0.0');

      const recTotal = (st.reception && st.reception.total) || 0;
      const recPos = (st.reception && st.reception.pos) || 0;
      const recPerf = (st.reception && st.reception.perf) || 0;
      const recErr = (st.reception && st.reception.errors) || 0;
      const recPosPct = st.reception && st.reception.pos_pct !== undefined ? st.reception.pos_pct : (recTotal > 0 ? ((recPos / recTotal) * 100).toFixed(1) : '0.0');
      const recPerfPct = st.reception && st.reception.perf_pct !== undefined ? st.reception.perf_pct : (recTotal > 0 ? ((recPerf / recTotal) * 100).toFixed(1) : '0.0');

      const blkPts = (st.block && st.block.points) || 0;
      const blkTouches = (st.block && st.block.touches) || 0;

      const setTotal = (st.setting && st.setting.total) || 0;
      const setAssists = (st.setting && st.setting.assists) || 0;
      const setErr = (st.setting && st.setting.errors) || 0;
      const setAssistPct = st.setting && st.setting.assist_pct !== undefined ? st.setting.assist_pct : (setTotal > 0 ? ((setAssists / setTotal) * 100).toFixed(1) : '0.0');
      const setPerSet = (setAssists / setsCount).toFixed(1);

      const digs = st.digs || 0;
      const digAttempts = st.dig_total || digs;
      const digErrors = st.dig_errors !== undefined ? st.dig_errors : Math.max(0, digAttempts - digs);
      const digPct = st.dig_pct !== undefined ? st.dig_pct : (digAttempts > 0 ? ((digs / digAttempts) * 100).toFixed(1) : '0.0');
      const digsPerSet = (digs / setsCount).toFixed(1);

      // Accumulate team totals
      tot.points += pts;
      tot.wl += wlVal;
      tot.attTotal += attTotal;
      tot.attKills += attKills;
      tot.attErr += attErr;
      tot.attBlk += attBlk;
      tot.srvTotal += srvTotal;
      tot.srvAces += srvAces;
      tot.srvErr += srvErr;
      tot.recTotal += recTotal;
      tot.recPos += recPos;
      tot.recPerf += recPerf;
      tot.recErr += recErr;
      tot.blkPts += blkPts;
      tot.blkTouches += blkTouches;
      tot.setTotal += setTotal;
      tot.setAssists += setAssists;
      tot.setErr += setErr;
      tot.digs += digs;
      tot.digTotal += digAttempts;
      tot.digErr += digErrors;

      let cellsHTML = '';
      if (activeSubtab === 'all') {
        const wlClass = wlVal > 0 ? 'pos' : (wlVal < 0 ? 'neg' : 'zero');
        const wlText = wlVal > 0 ? `+${wlVal}` : `${wlVal}`;
        cellsHTML = `
          <td class="highlight-stat" style="font-weight:800">${pts}</td>
          <td><span class="wl-chip ${wlClass}">${wlText}</span></td>
          <td>${attTotal > 0 ? `${attKills}/${attTotal}` : '-'}</td>
          <td style="font-weight:700">${attTotal > 0 ? `%${attKillPct}` : '-'}</td>
          <td style="color:var(--text-secondary)">${attTotal > 0 ? `%${attEffPct}` : '-'}</td>
          <td style="font-weight:700; color:var(--accent-green)">${srvAces}</td>
          <td>${recTotal > 0 ? `%${recPosPct}` : '-'}</td>
          <td style="font-weight:700; color:var(--accent-magenta)">${blkPts}</td>
          <td>${digs}</td>
        `;
      } else if (activeSubtab === 'attack') {
        cellsHTML = `
          <td>${attTotal}</td>
          <td class="highlight-stat">${attKills}</td>
          <td style="color:var(--accent-magenta)">${attErr}</td>
          <td style="color:var(--accent-gold)">${attBlk}</td>
          <td style="font-weight:700">${attTotal > 0 ? `%${attKillPct}` : '-'}</td>
          <td class="highlight-stat">${attTotal > 0 ? `%${attEffPct}` : '-'}</td>
          <td style="color:var(--text-secondary)">${attPerSet}</td>
        `;
      } else if (activeSubtab === 'serve') {
        cellsHTML = `
          <td>${srvTotal}</td>
          <td class="highlight-stat" style="color:var(--accent-green)">${srvAces}</td>
          <td style="color:var(--accent-magenta)">${srvErr}</td>
          <td style="font-weight:700">${srvTotal > 0 ? `%${srvAcePct}` : '-'}</td>
        `;
      } else if (activeSubtab === 'reception') {
        cellsHTML = `
          <td>${recTotal}</td>
          <td>${recPerf}</td>
          <td>${recPos}</td>
          <td style="color:var(--accent-magenta)">${recErr}</td>
          <td class="highlight-stat">${recTotal > 0 ? `%${recPosPct}` : '-'}</td>
          <td>${recTotal > 0 ? `%${recPerfPct}` : '-'}</td>
        `;
      } else if (activeSubtab === 'setting') {
        cellsHTML = `
          <td>${setTotal}</td>
          <td class="highlight-stat" style="color:var(--accent-blue); font-weight:800">${setAssists}</td>
          <td style="color:var(--accent-magenta)">${setErr}</td>
          <td style="font-weight:700">${setTotal > 0 ? `%${setAssistPct}` : '-'}</td>
          <td style="color:var(--text-secondary)">${setTotal > 0 ? setPerSet : '-'}</td>
        `;
      } else if (activeSubtab === 'defense' || activeSubtab === 'block') {
        cellsHTML = `
          <td class="highlight-stat" style="color:var(--accent-gold); font-weight:800">${blkPts}</td>
          <td style="color:var(--accent-cyan); font-weight:700">${blkTouches}</td>
          <td class="highlight-stat" style="color:var(--accent-green); font-weight:800">${digs}</td>
          <td>${digAttempts}</td>
          <td style="color:var(--accent-magenta)">${digErrors}</td>
          <td style="font-weight:700">${digAttempts > 0 ? `%${digPct}` : '-'}</td>
          <td style="color:var(--text-secondary)">${digsPerSet}</td>
        `;
      }

      rowsHTML += `
        <tr onclick="openPlayerModalByShirt('${p.team_key}', ${p.shirt})">
          <td class="text-left">
            <div class="player-name-cell">
              <span class="player-number-badge" style="color:${accentVar}; border-color:${accentVar};">${p.shirt}</span>
              <div style="min-width:0;">
                <div class="boxscore-player-name">${getPlayerShortName(p.name)}</div>
                <span class="pos-tag">${p.position}</span>
              </div>
            </div>
          </td>
          ${cellsHTML}
        </tr>
      `;
    });

    // Team Totals & Weighted Averages Row (tfoot)
    const teamKillPct = tot.attTotal > 0 ? ((tot.attKills / tot.attTotal) * 100).toFixed(1) : '0.0';
    const teamEffPct = tot.attTotal > 0 ? (((tot.attKills - tot.attErr - tot.attBlk) / tot.attTotal) * 100).toFixed(1) : '0.0';
    const teamAttPerSet = (tot.attTotal / matchSetsCount).toFixed(1);
    const teamAcePct = tot.srvTotal > 0 ? ((tot.srvAces / tot.srvTotal) * 100).toFixed(1) : '0.0';
    const teamRecPosPct = tot.recTotal > 0 ? ((tot.recPos / tot.recTotal) * 100).toFixed(1) : '0.0';
    const teamRecPerfPct = tot.recTotal > 0 ? ((tot.recPerf / tot.recTotal) * 100).toFixed(1) : '0.0';
    const teamDigPct = tot.digTotal > 0 ? ((tot.digs / tot.digTotal) * 100).toFixed(1) : '0.0';
    const teamDigsPerSet = (tot.digs / matchSetsCount).toFixed(1);
    const teamAssistPct = tot.setTotal > 0 ? ((tot.setAssists / tot.setTotal) * 100).toFixed(1) : '0.0';
    const teamAssistsPerSet = (tot.setAssists / matchSetsCount).toFixed(1);
    const totWlClass = tot.wl > 0 ? 'pos' : (tot.wl < 0 ? 'neg' : 'zero');
    const totWlText = tot.wl > 0 ? `+${tot.wl}` : `${tot.wl}`;

    let footerCellsHTML = '';
    if (activeSubtab === 'all') {
      footerCellsHTML = `
        <td class="highlight-stat" style="font-weight:900">${tot.points}</td>
        <td><span class="wl-chip ${totWlClass}">${totWlText}</span></td>
        <td><strong>${tot.attKills}/${tot.attTotal}</strong></td>
        <td style="font-weight:900; color:var(--accent-gold)">%${teamKillPct}</td>
        <td style="font-weight:800">%${teamEffPct}</td>
        <td style="font-weight:900; color:var(--accent-green)">${tot.srvAces}</td>
        <td style="font-weight:900; color:var(--accent-cyan)">%${teamRecPosPct}</td>
        <td style="font-weight:900; color:var(--accent-magenta)">${tot.blkPts}</td>
        <td style="font-weight:900">${tot.digs}</td>
      `;
    } else if (activeSubtab === 'attack') {
      footerCellsHTML = `
        <td><strong>${tot.attTotal}</strong></td>
        <td class="highlight-stat"><strong>${tot.attKills}</strong></td>
        <td style="color:var(--accent-magenta)"><strong>${tot.attErr}</strong></td>
        <td style="color:var(--accent-gold)"><strong>${tot.attBlk}</strong></td>
        <td style="font-weight:900; color:var(--accent-gold)">%${teamKillPct}</td>
        <td class="highlight-stat"><strong>%${teamEffPct}</strong></td>
        <td><strong>${teamAttPerSet}</strong></td>
      `;
    } else if (activeSubtab === 'serve') {
      footerCellsHTML = `
        <td><strong>${tot.srvTotal}</strong></td>
        <td class="highlight-stat" style="color:var(--accent-green)"><strong>${tot.srvAces}</strong></td>
        <td style="color:var(--accent-magenta)"><strong>${tot.srvErr}</strong></td>
        <td style="font-weight:900; color:var(--accent-green)">%${teamAcePct}</td>
      `;
    } else if (activeSubtab === 'reception') {
      footerCellsHTML = `
        <td><strong>${tot.recTotal}</strong></td>
        <td><strong>${tot.recPerf}</strong></td>
        <td><strong>${tot.recPos}</strong></td>
        <td style="color:var(--accent-magenta)"><strong>${tot.recErr}</strong></td>
        <td class="highlight-stat"><strong>%${teamRecPosPct}</strong></td>
        <td><strong>%${teamRecPerfPct}</strong></td>
      `;
    } else if (activeSubtab === 'setting') {
      footerCellsHTML = `
        <td><strong>${tot.setTotal}</strong></td>
        <td class="highlight-stat" style="color:var(--accent-blue)"><strong>${tot.setAssists}</strong></td>
        <td style="color:var(--accent-magenta)"><strong>${tot.setErr}</strong></td>
        <td style="font-weight:900; color:var(--accent-blue)">%${teamAssistPct}</td>
        <td><strong>${teamAssistsPerSet}</strong></td>
      `;
    } else if (activeSubtab === 'defense' || activeSubtab === 'block') {
      footerCellsHTML = `
        <td class="highlight-stat" style="color:var(--accent-gold)"><strong>${tot.blkPts}</strong></td>
        <td style="color:var(--accent-cyan)"><strong>${tot.blkTouches}</strong></td>
        <td class="highlight-stat" style="color:var(--accent-green)"><strong>${tot.digs}</strong></td>
        <td><strong>${tot.digTotal}</strong></td>
        <td style="color:var(--accent-magenta)"><strong>${tot.digErr}</strong></td>
        <td style="font-weight:900">%${teamDigPct}</td>
        <td><strong>${teamDigsPerSet}</strong></td>
      `;
    }

    const card = document.createElement('div');
    card.className = 'card glass-card boxscore-team-card';
    card.innerHTML = `
      <div class="boxscore-team-header">
        <div class="boxscore-team-title">
          ${getTeamLogoHTML(teamMeta, 'sm')}
          <div>
            <h4>${teamDisplayName}</h4>
            <span class="boxscore-team-sub">${side === 'home' ? 'Ev Sahibi' : 'Deplasman'} • ${setsWon} Set</span>
          </div>
        </div>
        <div class="boxscore-team-quick-avgs">
          <span class="boxscore-avg-pill">Hücum: <strong>%${teamKillPct}</strong></span>
          <span class="boxscore-avg-pill">Manşet: <strong>%${teamRecPosPct}</strong></span>
          <span class="boxscore-avg-pill">Blok: <strong>${tot.blkPts}</strong></span>
          <span class="boxscore-avg-pill">Ace: <strong>${tot.srvAces}</strong></span>
        </div>
      </div>
      <div class="table-responsive boxscore-table-wrap">
        <table class="data-table boxscore-table">
          <thead>
            <tr>${headersHTML}</tr>
          </thead>
          <tbody>
            ${rowsHTML}
          </tbody>
          <tfoot>
            <tr class="boxscore-totals-row">
              <td class="text-left">
                <div class="boxscore-total-label">
                  <span>📊 TAKIM TOPLAM / ORT.</span>
                </div>
              </td>
              ${footerCellsHTML}
            </tr>
          </tfoot>
        </table>
      </div>
    `;

    container.appendChild(card);

    const scrollElem = card.querySelector('.table-responsive');
    if (scrollElem) {
      scrollElem.scrollLeft = (preserveScroll && existingScrolls[sideIdx]) ? existingScrolls[sideIdx] : 0;
    }
  });

  initTableDragScroll();
}

// Table Sort Handler
window.handleTableSort = function(col) {
  if (sortColumn === col) {
    sortAscending = !sortAscending;
  } else {
    sortColumn = col;
    sortAscending = false;
  }
  renderBoxscoreTable(true);
};

// Render Court 2D View
function renderCourtView(setNum) {
  const setObj = matchData.sets[setNum - 1];
  if (!setObj || !setObj.starting_lineup) return;

  document.getElementById('courtHomeHeader').innerHTML = `<h3>${matchData.home_team.name} (Ev Sahibi)</h3>`;
  document.getElementById('courtAwayHeader').innerHTML = `<h3>${matchData.away_team.name} (Deplasman)</h3>`;

  const homeLineup = setObj.starting_lineup.home;
  const awayLineup = setObj.starting_lineup.away;

  const homePlayers = matchData.player_stats.home;
  const awayPlayers = matchData.player_stats.away;

  const zones = [1, 6, 5, 4, 3, 2];

  // Render Home
  zones.forEach((zoneNum, idx) => {
    const shirt = homeLineup[idx];
    const player = homePlayers.find(p => p.shirt === shirt) || { name: `Oyuncu #${shirt}`, position: 'Saha' };
    const el = document.getElementById(`zone-home-${zoneNum}`);
    if (el) {
      el.innerHTML = `
        <div class="player-zone-circle" style="border-color:#FFD700">${shirt}</div>
        <div class="player-zone-name">${getPlayerShirtName(player.name)}</div>
        <div class="player-zone-pos">${player.position}</div>
      `;
    }
  });

  // Render Away
  zones.forEach((zoneNum, idx) => {
    const shirt = awayLineup[idx];
    const player = awayPlayers.find(p => p.shirt === shirt) || { name: `Oyuncu #${shirt}`, position: 'Saha' };
    const el = document.getElementById(`zone-away-${zoneNum}`);
    if (el) {
      el.innerHTML = `
        <div class="player-zone-circle" style="border-color:#00E5FF">${shirt}</div>
        <div class="player-zone-name">${getPlayerShirtName(player.name)}</div>
        <div class="player-zone-pos">${player.position}</div>
      `;
    }
  });
}

// Render Momentum Wave Chart (Interactive Native SVG + Rally Stream)
let activeMomentumSet = 1;
let activeRallyFilter = 'all';

function getSetRalliesNormalized(setNum) {
  if (!matchData) return [];
  const idx = Math.max(0, (parseInt(setNum, 10) || 1) - 1);

  if (Array.isArray(matchData.rallies_by_set) && Array.isArray(matchData.rallies_by_set[idx])) {
    return matchData.rallies_by_set[idx].map((r, i) => ({
      rally_no: r.rally_no || (i + 1),
      winner: r.winner === 'home' ? 'home' : 'away',
      home: (r.score && r.score.home !== undefined) ? r.score.home : 0,
      away: (r.score && r.score.away !== undefined) ? r.score.away : 0,
      actionText: (r.action_detail && r.action_detail.text) ? r.action_detail.text : '',
      challenge: Boolean(r.corrected_by_challenge),
      serverTeam: (r.server && r.server.team) ? r.server.team : '',
      serverShirt: (r.server && r.server.shirt !== undefined && r.server.shirt !== null) ? r.server.shirt : '',
      serverName: (r.server && r.server.player) ? r.server.player : ''
    }));
  }

  if (Array.isArray(matchData.rallies_compact) && Array.isArray(matchData.rallies_compact[idx])) {
    return matchData.rallies_compact[idx].map((arr, i) => ({
      rally_no: arr[0] || (i + 1),
      winner: arr[1] === 1 ? 'home' : 'away',
      home: arr[2] || 0,
      away: arr[3] || 0,
      actionText: arr[4] || '',
      challenge: arr[5] === 1,
      serverTeam: arr[6] || '',
      serverShirt: arr[7] || '',
      serverName: arr[8] || ''
    }));
  }

  return [];
}

function renderMomentumChart(setNum = 1) {
  activeMomentumSet = parseInt(setNum, 10) || 1;
  const rallies = getSetRalliesNormalized(activeMomentumSet);

  const legendBar = document.getElementById('momentumLegendBar');
  const summaryRow = document.getElementById('momentumSummaryRow');
  const chartBox = document.getElementById('momentumChartBox');
  const inspectBar = document.getElementById('momentumInspectBar');
  const streamContainer = document.getElementById('ralliesStream');
  if (!chartBox || !streamContainer) return;

  const hMeta = matchData ? matchData.home_team : {};
  const aMeta = matchData ? matchData.away_team : {};
  const hShort = getTeamShortName(hMeta);
  const aShort = getTeamShortName(aMeta);
  const hCode = getTeamCode(hMeta);
  const aCode = getTeamCode(aMeta);

  // Keep set filter buttons synced
  const setBtns = document.querySelectorAll('#momentumSetFilter .btn-filter');
  setBtns.forEach(b => {
    b.classList.toggle('active', parseInt(b.getAttribute('data-mset'), 10) === activeMomentumSet);
  });

  // Bind rally filter pills once
  const rFilterGroup = document.getElementById('ralliesFilterGroup');
  if (rFilterGroup && !rFilterGroup.dataset.bound) {
    rFilterGroup.dataset.bound = 'true';
    rFilterGroup.querySelectorAll('.btn-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        rFilterGroup.querySelectorAll('.btn-filter').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeRallyFilter = btn.getAttribute('data-rfilter') || 'all';
        renderMomentumChart(activeMomentumSet);
      });
    });
  }

  if (legendBar) {
    legendBar.innerHTML = `
      <div class="mom-legend-team">
        <span class="mom-dot mom-dot-home"></span>
        ${getTeamLogoHTML(hMeta, 'xs')}
        <strong>${hShort}</strong>
        <span class="mom-legend-dir">(Üst +)</span>
      </div>
      <div class="mom-legend-team">
        <span class="mom-dot mom-dot-away"></span>
        ${getTeamLogoHTML(aMeta, 'xs')}
        <strong>${aShort}</strong>
        <span class="mom-legend-dir">(Alt −)</span>
      </div>
    `;
  }

  if (rallies.length === 0) {
    if (summaryRow) summaryRow.innerHTML = '';
    chartBox.innerHTML = `<div style="text-align:center; padding:2.5rem 1rem; color:var(--text-muted); font-size:0.86rem;">Bu set için ralli bazlı momentum verisi bulunamadı.</div>`;
    if (inspectBar) inspectBar.innerHTML = '';
    streamContainer.innerHTML = `<div style="text-align:center; padding:1.5rem; color:var(--text-muted); font-size:0.84rem;">Ralli kaydı bulunmuyor.</div>`;
    return;
  }

  // Compute momentum analytics: runs, max leads, lead changes, ties
  let curRunTeam = null;
  let curRunLen = 0;
  let maxHomeRun = 0;
  let maxAwayRun = 0;
  let maxHomeLead = 0;
  let maxAwayLead = 0;
  let leadChanges = 0;
  let ties = 0;
  let prevLeader = null;

  const enriched = rallies.map((r, i) => {
    if (r.winner === curRunTeam) {
      curRunLen += 1;
    } else {
      curRunTeam = r.winner;
      curRunLen = 1;
    }
    if (r.winner === 'home') maxHomeRun = Math.max(maxHomeRun, curRunLen);
    else maxAwayRun = Math.max(maxAwayRun, curRunLen);

    const diff = r.home - r.away;
    if (diff > 0) maxHomeLead = Math.max(maxHomeLead, diff);
    else if (diff < 0) maxAwayLead = Math.max(maxAwayLead, Math.abs(diff));

    if (diff === 0) {
      ties += 1;
    } else {
      const leader = diff > 0 ? 'home' : 'away';
      if (prevLeader && prevLeader !== leader) leadChanges += 1;
      prevLeader = leader;
    }

    return {
      ...r,
      idx: i,
      diff,
      runLen: curRunLen,
      completedRun: null,
      parentRun: null
    };
  });

  // Group complete consecutive runs (>= 3 points) and attach badge ONLY to the final rally of each run
  const runs3Plus = [];
  let rStart = 0;
  while (rStart < enriched.length) {
    let rEnd = rStart;
    while (rEnd + 1 < enriched.length && enriched[rEnd + 1].winner === enriched[rStart].winner) {
      rEnd += 1;
    }
    const len = rEnd - rStart + 1;
    if (len >= 3) {
      const runTeam = enriched[rStart].winner;
      const beforeHome = rStart > 0 ? enriched[rStart - 1].home : 0;
      const beforeAway = rStart > 0 ? enriched[rStart - 1].away : 0;
      const endHome = enriched[rEnd].home;
      const endAway = enriched[rEnd].away;

      // Identify the player serving for the scoring team during the break-point rallies
      const runRallies = enriched.slice(rStart, rEnd + 1);
      const teamServeRallies = runRallies.filter(x => x.serverTeam === runTeam && x.serverName);
      const uniqueServers = [];
      teamServeRallies.forEach(x => {
        const shortSrv = getPlayerShortName(x.serverName);
        const label = x.serverShirt ? `#${x.serverShirt} ${shortSrv}` : shortSrv;
        if (!uniqueServers.includes(label)) uniqueServers.push(label);
      });
      const serverLabel = uniqueServers.join(', ');

      // Compact breakdown of how points were scored during the run
      let cKill = 0, cBlock = 0, cAce = 0, cErr = 0;
      runRallies.forEach(x => {
        const txt = (x.actionText || '').toLowerCase();
        if (txt.includes('hücum sayısı')) cKill += 1;
        else if (txt.includes('blok sayısı')) cBlock += 1;
        else if (txt.includes('ace')) cAce += 1;
        else cErr += 1;
      });
      const breakdownParts = [];
      if (cKill) breakdownParts.push(`${cKill} Hücum`);
      if (cBlock) breakdownParts.push(`${cBlock} Blok`);
      if (cAce) breakdownParts.push(`${cAce} Ace`);
      if (cErr) breakdownParts.push(`${cErr} Rakip Hatası`);

      const runObj = {
        team: runTeam,
        length: len,
        startIdx: rStart,
        endIdx: rEnd,
        startRallyNo: enriched[rStart].rally_no,
        endRallyNo: enriched[rEnd].rally_no,
        scoreSwing: `${beforeHome}-${beforeAway} → ${endHome}-${endAway}`,
        serverLabel,
        breakdown: breakdownParts.join(' • ')
      };
      runs3Plus.push(runObj);
      enriched[rEnd].completedRun = runObj;
      for (let k = rStart; k <= rEnd; k++) {
        enriched[k].parentRun = runObj;
      }
    }
    rStart = rEnd + 1;
  }

  // Update "Seriler (3+)" filter button count badge
  const runsFilterBtn = document.querySelector('#ralliesFilterGroup .btn-filter[data-rfilter="runs"]');
  if (runsFilterBtn) {
    runsFilterBtn.textContent = `🔥 Seriler (${runs3Plus.length})`;
  }

  if (summaryRow) {
    summaryRow.innerHTML = `
      <div class="mom-kpi-pill">
        <span class="mom-kpi-lbl">🔥 En Uzun Seri</span>
        <span class="mom-kpi-val"><span class="mom-c-home">${maxHomeRun}</span> <small>/</small> <span class="mom-c-away">${maxAwayRun}</span></span>
      </div>
      <div class="mom-kpi-pill">
        <span class="mom-kpi-lbl">📈 En Büyük Fark</span>
        <span class="mom-kpi-val"><span class="mom-c-home">+${maxHomeLead}</span> <small>/</small> <span class="mom-c-away">+${maxAwayLead}</span></span>
      </div>
      <div class="mom-kpi-pill">
        <span class="mom-kpi-lbl">🔄 Liderlik Değişimi</span>
        <span class="mom-kpi-val">${leadChanges} <small>(${ties} eşitlik)</small></span>
      </div>
    `;
  }

  // Build responsive interactive SVG Score-Differential Wave Chart
  const W = 720;
  const H = 230;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const zeroY = padT + plotH / 2;

  const maxAbsDiff = Math.max(4, maxHomeLead, maxAwayLead);
  const yScale = Math.ceil(maxAbsDiff / 2) * 2; // nice even bound (4, 6, 8, 10...)

  const points = [{ idx: -1, rally_no: 0, diff: 0, home: 0, away: 0, winner: null, runLen: 0, actionText: 'Set Başlangıcı', challenge: false }, ...enriched];
  const nPts = points.length;

  const xOf = (i) => padL + (nPts > 1 ? (i / (nPts - 1)) * plotW : plotW / 2);
  const yOf = (diff) => zeroY - (diff / yScale) * (plotH / 2);

  const linePath = points.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(pt.diff).toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${xOf(nPts - 1).toFixed(1)},${zeroY.toFixed(1)} L${xOf(0).toFixed(1)},${zeroY.toFixed(1)} Z`;

  // Horizontal grid lines (+yScale, +yScale/2, 0, -yScale/2, -yScale)
  const yTicks = [yScale, yScale / 2, 0, -yScale / 2, -yScale];
  const yGridSVG = yTicks.map(v => {
    const y = yOf(v);
    const isZero = v === 0;
    const lbl = v > 0 ? `+${v}` : (v < 0 ? `${v}` : '0');
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}"
            class="${isZero ? 'mom-zero-line' : 'mom-grid-line'}" />
      <text x="${padL - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="mom-axis-lbl ${v > 0 ? 'mom-c-home' : (v < 0 ? 'mom-c-away' : '')}">${lbl}</text>
    `;
  }).join('');

  // X-axis rally ticks
  const step = Math.max(1, Math.round((nPts - 1) / 6));
  let xTickSVG = '';
  for (let i = 1; i < nPts; i += step) {
    xTickSVG += `<text x="${xOf(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="mom-axis-lbl">R${points[i].rally_no}</text>`;
  }
  if ((nPts - 1) % step !== 0 && nPts > 2) {
    xTickSVG += `<text x="${xOf(nPts - 1).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="mom-axis-lbl">R${points[nPts - 1].rally_no}</text>`;
  }

  // Interactive rally nodes (highlight completed 3+ run peaks and VAR points cleanly)
  const hitW = Math.max(8, plotW / Math.max(nPts - 1, 1));
  const nodesSVG = enriched.map((r, i) => {
    const cx = xOf(i + 1).toFixed(1);
    const cy = yOf(r.diff).toFixed(1);
    const isRunPeak = Boolean(r.completedRun);
    const fill = r.winner === 'home' ? '#D97706' : '#0284C7';
    const dotRadius = r.challenge ? 4.5 : (isRunPeak ? 4.2 : 2.1);
    return `
      <g class="mom-pt-group" data-ridx="${i}">
        <rect x="${(parseFloat(cx) - hitW / 2).toFixed(1)}" y="${padT}" width="${hitW.toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:pointer;" />
        <circle cx="${cx}" cy="${cy}" r="${dotRadius}" fill="${fill}" stroke="var(--bg-surface)" stroke-width="1.3" class="mom-pt-dot" />
        ${r.challenge ? `<circle cx="${cx}" cy="${cy}" r="7.5" fill="none" stroke="#8B5CF6" stroke-width="1.5" stroke-dasharray="2,2" />` : ''}
      </g>
    `;
  }).join('');

  chartBox.innerHTML = `
    <svg class="mom-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Set ${activeMomentumSet} Skor Momentum Grafiği">
      <defs>
        <clipPath id="momClipHome-${activeMomentumSet}">
          <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH / 2}" />
        </clipPath>
        <clipPath id="momClipAway-${activeMomentumSet}">
          <rect x="${padL}" y="${zeroY}" width="${plotW}" height="${plotH / 2}" />
        </clipPath>
        <linearGradient id="momGradHome-${activeMomentumSet}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#D97706" stop-opacity="0.42" />
          <stop offset="100%" stop-color="#D97706" stop-opacity="0.04" />
        </linearGradient>
        <linearGradient id="momGradAway-${activeMomentumSet}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0284C7" stop-opacity="0.04" />
          <stop offset="100%" stop-color="#0284C7" stop-opacity="0.42" />
        </linearGradient>
      </defs>

      ${yGridSVG}
      ${xTickSVG}

      <!-- Home (+) shaded wave -->
      <path d="${areaPath}" fill="url(#momGradHome-${activeMomentumSet})" clip-path="url(#momClipHome-${activeMomentumSet})" />
      <path d="${linePath}" fill="none" stroke="#D97706" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#momClipHome-${activeMomentumSet})" />

      <!-- Away (-) shaded wave -->
      <path d="${areaPath}" fill="url(#momGradAway-${activeMomentumSet})" clip-path="url(#momClipAway-${activeMomentumSet})" />
      <path d="${linePath}" fill="none" stroke="#0284C7" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#momClipAway-${activeMomentumSet})" />

      <!-- Active selection crosshair & ring -->
      <line id="momActiveLine" x1="0" y1="${padT}" x2="0" y2="${H - padB}" class="mom-active-line" style="display:none;" />
      <circle id="momActiveRing" cx="0" cy="0" r="6" fill="none" stroke="var(--text-primary)" stroke-width="2" style="display:none;" />

      ${nodesSVG}
    </svg>
  `;

  // Helper to update inspect bar & highlight dot on chart
  const selectRallyIdx = (idx) => {
    const r = enriched[idx];
    if (!r || !inspectBar) return;

    const cx = xOf(idx + 1).toFixed(1);
    const cy = yOf(r.diff).toFixed(1);
    const aLine = chartBox.querySelector('#momActiveLine');
    const aRing = chartBox.querySelector('#momActiveRing');
    if (aLine) {
      aLine.setAttribute('x1', cx);
      aLine.setAttribute('x2', cx);
      aLine.style.display = 'block';
    }
    if (aRing) {
      aRing.setAttribute('cx', cx);
      aRing.setAttribute('cy', cy);
      aRing.style.display = 'block';
    }

    const isHome = r.winner === 'home';
    const diffStr = r.diff > 0 ? `${hCode} +${r.diff}` : (r.diff < 0 ? `${aCode} +${Math.abs(r.diff)}` : 'Eşitlik');
    const runRef = r.completedRun || r.parentRun;
    const runBadge = runRef ? `<span class="mom-tag-run">🔥 ${runRef.length}-0 Seri (${runRef.scoreSwing})</span>` : '';
    const varBadge = r.challenge ? `<span class="mom-tag-var">🎥 GDS Kararı</span>` : '';
    const srvShort = r.serverName ? (r.serverShirt ? `#${r.serverShirt} ${getPlayerShortName(r.serverName)}` : getPlayerShortName(r.serverName)) : '';
    const srvInfo = srvShort ? `<span class="mom-inspect-srv">🎯 Servis: ${srvShort}</span>` : '';
    const actionInfo = r.actionText ? r.actionText : `Sayı: ${isHome ? hShort : aShort}`;

    inspectBar.innerHTML = `
      <div class="mom-inspect-top">
        <span class="mom-inspect-rno">Rally #${r.rally_no}</span>
        <span class="mom-inspect-score ${isHome ? 'is-home' : 'is-away'}">${hCode} ${r.home} – ${r.away} ${aCode}</span>
        <span class="mom-inspect-diff">${diffStr}</span>
        ${runBadge}${varBadge}
      </div>
      <div class="mom-inspect-action">${actionInfo} ${srvInfo}</div>
    `;
  };

  chartBox.querySelectorAll('.mom-pt-group').forEach(g => {
    const idx = parseInt(g.getAttribute('data-ridx'), 10);
    g.addEventListener('mouseenter', () => selectRallyIdx(idx));
    g.addEventListener('click', () => selectRallyIdx(idx));
  });

  // Default inspect to the final rally of the set
  selectRallyIdx(enriched.length - 1);

  // Render Rally-by-Rally Timeline OR Dedicated Scoring Run Cards
  streamContainer.innerHTML = '';

  if (activeRallyFilter === 'runs') {
    if (runs3Plus.length === 0) {
      streamContainer.innerHTML = `<div style="text-align:center; padding:1.5rem; color:var(--text-muted); font-size:0.84rem;">Bu sette 3 ve üzeri üst üste sayı serisi bulunmuyor.</div>`;
      return;
    }

    runs3Plus.forEach(run => {
      const isHome = run.team === 'home';
      const card = document.createElement('div');
      card.className = `mom-run-card ${isHome ? 'is-home' : 'is-away'}`;
      card.innerHTML = `
        <div class="mrc-top">
          <div class="mrc-team">
            ${getTeamLogoHTML(isHome ? hMeta : aMeta, 'xs')}
            <strong>${isHome ? hShort : aShort}</strong>
            <span class="mrc-len-badge ${isHome ? 'is-home' : 'is-away'}">🔥 ${run.length}-0 Seri</span>
          </div>
          <div class="mrc-swing">${run.scoreSwing}</div>
        </div>
        <div class="mrc-meta">
          ${run.serverLabel ? `<span class="mrc-server">🎯 Servis: <strong>${run.serverLabel}</strong></span>` : ''}
          <span class="mrc-rallies">Rally #${run.startRallyNo} – #${run.endRallyNo}</span>
        </div>
        ${run.breakdown ? `<div class="mrc-breakdown">${run.breakdown}</div>` : ''}
      `;
      card.addEventListener('click', () => {
        selectRallyIdx(run.endIdx);
        chartBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      streamContainer.appendChild(card);
    });
    return;
  }

  let shownRallies = enriched;
  if (activeRallyFilter === 'var') {
    shownRallies = enriched.filter(r => r.challenge);
  }

  if (shownRallies.length === 0) {
    streamContainer.innerHTML = `<div style="text-align:center; padding:1.5rem; color:var(--text-muted); font-size:0.84rem;">Bu filtreye uyan ralli kaydı bulunmuyor.</div>`;
    return;
  }

  shownRallies.forEach(r => {
    const isHome = r.winner === 'home';
    const item = document.createElement('div');
    item.className = `rally-item ${isHome ? 'winner-home' : 'winner-away'}${r.completedRun ? ' is-run-finish' : ''}`;
    item.style.cursor = 'pointer';
    const actionLabel = r.actionText || `Sayı: ${isHome ? hShort : aShort}`;

    // Show completed run pill ONLY on the final rally of a 3+ run (e.g., 4-10 → 10-10 + server)
    let runFinishHTML = '';
    if (r.completedRun) {
      const cr = r.completedRun;
      runFinishHTML = `
        <div class="rally-run-summary ${isHome ? 'is-home' : 'is-away'}">
          <span>🔥 <strong>${cr.length}-0 Seri</strong> (${cr.scoreSwing})</span>
          ${cr.serverLabel ? `<span class="rally-run-srv">🎯 Servis: ${cr.serverLabel}</span>` : ''}
        </div>
      `;
    }

    const varTag = r.challenge ? `<span class="mom-tag-var">🎥 GDS</span>` : '';

    item.innerHTML = `
      <div class="rally-main-row">
        <div class="rally-left">
          <span class="rally-no">#${r.rally_no}</span>
          <span class="rally-score-pill ${isHome ? 'is-home' : 'is-away'}">${r.home} - ${r.away}</span>
          <span class="rally-team-tag ${isHome ? 'is-home' : 'is-away'}">${isHome ? hCode : aCode}</span>
        </div>
        <div class="rally-right">
          <span class="rally-action-text">${actionLabel}</span>
          ${varTag}
        </div>
      </div>
      ${runFinishHTML}
    `;
    item.addEventListener('click', () => {
      selectRallyIdx(r.idx);
      chartBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    streamContainer.appendChild(item);
  });
}

// Render Video Challenges Tab
function renderChallengesTab() {
  const container = document.getElementById('challengesSummaryGrid');
  const tbody = document.getElementById('challengesTableBody');

  const challenges = matchData.challenges || [];

  const REASON_MAP = {
    'blockTouch': 'Blok Teması',
    'netTouch': 'File (Net) Teması',
    'ballInOut': 'Çizgi (Top İçeride / Dışarıda)',
    'serviceLineFault': 'Servis Çizgisi İhlali',
    'antennaTouch': 'Anten Teması',
    'fourHits': '4 Vuruş İhlali',
    'centerLineFault': 'Orta Çizgi İhlali',
    'attackLineFault': 'Hücum Çizgisi İhlali',
    'attacklinefault': 'Hücum Çizgisi İhlali',
    'attackLine': 'Hücum Çizgisi İhlali'
  };

  const rightCount = challenges.filter(c => c.response === 'right').length;
  const wrongCount = challenges.filter(c => c.response !== 'right').length;

  container.innerHTML = `
    <div class="gds-summary-card" style="border-color: rgba(0, 240, 255, 0.3);">
      <div class="gds-badge-pill" style="background: rgba(0, 240, 255, 0.12); color: var(--accent-cyan); border: 1px solid rgba(0, 240, 255, 0.3);">
        📊 TOPLAM GDS İTİRAZI
      </div>
      <div class="gds-stat-val" style="color: var(--accent-cyan);">${challenges.length}</div>
      <div class="gds-stat-lbl">Toplam İnceleme İsteği</div>
    </div>
    <div class="gds-summary-card" style="border-color: rgba(0, 230, 118, 0.3);">
      <div class="gds-badge-pill" style="background: rgba(0, 230, 118, 0.15); color: #00E676; border: 1px solid rgba(0, 230, 118, 0.3);">
        ✅ HAKLI İTİRAZ (DEĞİŞTİ)
      </div>
      <div class="gds-stat-val" style="color: #00E676;">${rightCount}</div>
      <div class="gds-stat-lbl">Karar Değişen İtiraz</div>
    </div>
    <div class="gds-summary-card" style="border-color: rgba(255, 23, 68, 0.3);">
      <div class="gds-badge-pill" style="background: rgba(255, 23, 68, 0.15); color: #FF1744; border: 1px solid rgba(255, 23, 68, 0.3);">
        ❌ HAKSIZ İTİRAZ (SABİT KALDI)
      </div>
      <div class="gds-stat-val" style="color: #FF1744;">${wrongCount}</div>
      <div class="gds-stat-lbl">Karar Değişmeyen İtiraz</div>
    </div>
  `;

  tbody.innerHTML = '';
  if (challenges.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2rem; color:var(--text-muted);">Bu karşılaşmada GDS / Video İnceleme kaydı bulunmuyor.</td></tr>`;
    return;
  }

  challenges.forEach(ch => {
    const isRight = ch.response === 'right';
    const reasonTr = REASON_MAP[ch.reason] || ch.reason || 'Çizgi / Kural İhlali';
    const teamName = ch.team === 'home' ? matchData.home_team.name : matchData.away_team.name;
    const badgeHTML = isRight
      ? `<span class="badge" style="background:rgba(0, 230, 118, 0.2); color:#00E676; border:1px solid rgba(0, 230, 118, 0.4); font-weight:700;">✅ HAKLI (Değişti)</span>`
      : `<span class="badge" style="background:rgba(255, 23, 68, 0.2); color:#FF1744; border:1px solid rgba(255, 23, 68, 0.4); font-weight:700;">❌ HAKSIZ (Reddedildi)</span>`;

    let scoreChangeHTML = '';
    const oldSc = ch.old_score || (ch.at_score ? `${ch.at_score.home}-${ch.at_score.away}` : '-');
    const newSc = ch.new_score || '-';

    if (isRight) {
      scoreChangeHTML = `
        <span style="display:inline-flex; align-items:center; gap:0.4rem; font-weight:700; color:#00E676; background:rgba(0, 230, 118, 0.12); padding:0.25rem 0.6rem; border-radius:6px; border:1px solid rgba(0, 230, 118, 0.3);">
          <span>${oldSc}</span>
          <span style="font-size:0.95rem; color:var(--text-muted); line-height:1;">➔</span>
          <span style="color:#FFF; font-weight:800">${newSc}</span>
        </span>
      `;
    } else {
      scoreChangeHTML = `<span style="color:var(--text-muted); font-size:0.82rem;">${oldSc} (Değişim Yok)</span>`;
    }

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${ch.set_number}. Set</strong></td>
      <td>#${ch.rally_no}</td>
      <td style="font-weight:700">${teamName}</td>
      <td>${reasonTr}</td>
      <td>${badgeHTML}</td>
      <td>${scoreChangeHTML}</td>
    `;
    tbody.appendChild(tr);
  });
}

// Modal Helper Functions (Background Scroll Lock Management)
let savedScrollY = 0;

function openModal(modalEl) {
  if (!modalEl) return;

  if (!document.body.classList.contains('modal-open')) {
    savedScrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop;
    document.body.style.position = 'fixed';
    document.body.style.top = `-${savedScrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
    document.body.classList.add('modal-open');
    document.documentElement.classList.add('modal-open');
  }

  modalEl.classList.add('active');
}

function closeModal(modalEl, restoreScroll = true) {
  if (!modalEl) return;
  modalEl.classList.remove('active');

  const wasLocked = document.body.classList.contains('modal-open');
  const anyActive = document.querySelector('.modal-overlay.active');
  if (wasLocked && !anyActive) {
    document.body.classList.remove('modal-open');
    document.documentElement.classList.remove('modal-open');
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    if (restoreScroll) {
      window.scrollTo(0, savedScrollY);
    } else {
      savedScrollY = 0;
    }
  }
}

// Modal Player Popup
window.openPlayerModalByShirt = function(teamKey, shirt) {
  const players = matchData.player_stats[teamKey];
  const p = players.find(x => x.shirt === shirt);
  if (p) openPlayerModal(p);
};

function openPlayerModal(p) {
  window._lastModalPlayer = p;
  const modal = document.getElementById('playerModal');
  const header = document.getElementById('modalHeader');
  const body = document.getElementById('modalBody');

  let teamMeta = null;
  if (p.teamCode) {
    teamMeta = getTeamMeta(p.teamCode);
  } else if (p.team) {
    teamMeta = getTeamMeta(p.team);
  } else if (p.name) {
    const allPlayers = getAllLeaguePlayersStats();
    const found = allPlayers.find(x => x.name.toLowerCase().trim() === p.name.toLowerCase().trim());
    if (found && found.teamCode) {
      teamMeta = getTeamMeta(found.teamCode);
    }
  }

  if (!teamMeta && p.team_key && matchData) {
    teamMeta = getTeamMeta(p.team_key === 'home' ? matchData.home_team : matchData.away_team);
  }

  if (!teamMeta) {
    teamMeta = getTeamMeta('TAKIM');
  }

  const playerTeamCode = getTeamCode(teamMeta);
  const teamColor = teamMeta.color || '#00F0FF';
  const teamBadgeBg = 'rgba(0,240,255,0.15)';
  const teamBadgeBorder = 'rgba(0,240,255,0.35)';

  const wlVal = p.wl !== undefined ? p.wl : 0;
  const wlClass = wlVal > 0 ? 'pos' : (wlVal < 0 ? 'neg' : 'zero');
  const wlText = wlVal > 0 ? `+${wlVal}` : `${wlVal}`;

  const cleanPlayerName = (p.name || '').replace(/'/g, "\\'");

  header.innerHTML = `
    <div style="display:flex; align-items:center; gap:0.85rem; flex-wrap:wrap;">
      ${getTeamLogoHTML(teamMeta, 'md')}
      <div>
        <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
          <span class="player-number-badge" style="background:${teamBadgeBg}; color:${teamColor}; border:1px solid ${teamBadgeBorder}; font-size:1rem; padding:0.2rem 0.65rem; cursor:pointer;" onclick="selectAndLoadPlayer('${cleanPlayerName}', '${playerTeamCode}')" title="Tam Oyuncu Profiline Git">#${p.shirt}</span>
          <h3 style="font-family:var(--font-heading); font-size:1.45rem; font-weight:800; color:var(--text-primary); margin:0; cursor:pointer;" onclick="selectAndLoadPlayer('${cleanPlayerName}', '${playerTeamCode}')" title="${p.name} - Tam Oyuncu Profiline Git">
            <span style="border-bottom:1px dashed var(--accent-cyan);">${getPlayerShortName(p.name)}</span>
            <span style="font-size:0.75rem; color:var(--accent-blue); font-weight:700; margin-left:0.4rem; font-family:var(--font-body);">Profil Sayfası →</span>
          </h3>
        </div>
        <div style="color:var(--text-secondary); font-size:0.83rem; font-weight:600; margin-top:0.25rem; display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
          <span style="cursor:pointer; color:var(--accent-cyan);" onclick="closeModal(document.getElementById('playerModal')); selectAndLoadTeam('${playerTeamCode}')" title="Takım Sayfasına Git">${getTeamFullName(teamMeta)} (${playerTeamCode})</span>
          <span>•</span>
          <span class="badge badge-league" style="background:rgba(255,255,255,0.06); color:var(--text-primary); text-transform:uppercase;">${p.position || 'Oyuncu'}</span>
          <button class="btn btn-sm mb-0" onclick="closeModal(document.getElementById('playerModal')); openPlayerCompareModal('${cleanPlayerName}', '${playerTeamCode}')" style="background:rgba(0,240,255,0.12); color:var(--accent-cyan); border:1px solid rgba(0,240,255,0.3); font-weight:800; font-size:0.75rem; padding:0.2rem 0.6rem; border-radius:8px; cursor:pointer;" title="Başka Bir Oyuncuyla Karşılaştır">⚔️ Karşılaştır</button>
          <button class="btn btn-sm mb-0 btn-share-inline" onclick="openMatchPlayerShareCard()" title="Sosyal Medya İstatistik Görseli Oluştur">📸 Paylaş</button>
        </div>
      </div>
    </div>
  `;
  const posStr = (p.position || '').toLowerCase();
  const isLibero = posStr.includes('libero') || posStr.includes('l');

  if (!p.attack) {
    p.attack = {
      kills: p.kills || 0,
      total: p.attacks || 0,
      kill_pct: p.kill_pct || (p.attacks > 0 ? ((p.kills / p.attacks) * 100).toFixed(1) : '0.0'),
      eff_pct: p.kill_pct || '0.0'
    };
  }
  if (!p.serve) {
    p.serve = {
      aces: p.aces || 0,
      errors: 0,
      total: 0
    };
  }
  if (!p.block) {
    p.block = {
      points: p.blocks || 0,
      touches: 0
    };
  }
  if (!p.reception) {
    p.reception = {
      pos: p.rec_pos || 0,
      perf: p.rec_perf || 0,
      errors: p.rec_errors || 0,
      total: p.rec_total || 0,
      pos_pct: p.rec_pos_pct || '0.0',
      perf_pct: p.rec_perf_pct || '0.0'
    };
  }

  const ranks = getLeagueRanksForPlayer(p.name, playerTeamCode);

  let ranksBadgeHTML = '';
  if (ranks) {
    ranksBadgeHTML = `
      <div style="background:rgba(255,255,255,0.02); border:1px solid var(--border-subtle); padding:0.6rem 0.85rem; border-radius:10px; margin-bottom:1rem; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.5rem;">
        <span style="font-size:0.78rem; font-weight:800; color:var(--text-muted); display:flex; align-items:center; gap:0.35rem;">🏆 LİG DERECELERİ:</span>
        <div style="display:flex; flex-wrap:wrap; gap:0.4rem;">
          <span class="badge" style="background:rgba(255,215,0,0.12); color:var(--accent-gold); border:1px solid rgba(255,215,0,0.3); font-size:0.75rem; font-weight:800;" title="Sayı krallığında lig sıralaması">#${ranks.points_rank} Sayı</span>
          <span class="badge" style="background:rgba(244,63,94,0.12); color:var(--accent-magenta); border:1px solid rgba(244,63,94,0.3); font-size:0.75rem; font-weight:800;" title="Blok krallığında lig sıralaması">#${ranks.blocks_rank} Blok</span>
          <span class="badge" style="background:rgba(16,185,129,0.12); color:var(--accent-green); border:1px solid rgba(16,185,129,0.3); font-size:0.75rem; font-weight:800;" title="Ace krallığında lig sıralaması">#${ranks.aces_rank} Ace</span>
          <span class="badge" style="background:rgba(59,130,246,0.12); color:var(--accent-blue); border:1px solid rgba(59,130,246,0.3); font-size:0.75rem; font-weight:800;" title="Dig (Savunma) krallığında lig sıralaması">#${ranks.digs_rank} Dig</span>
          <span class="badge" style="background:rgba(0,240,255,0.12); color:var(--accent-cyan); border:1px solid rgba(0,240,255,0.3); font-size:0.75rem; font-weight:800;" title="Set başına sayı sıralaması">#${ranks.points_per_set_rank} Set/Sayı</span>
          <span class="badge" style="background:rgba(236,72,153,0.12); color:#ec4899; border:1px solid rgba(236,72,153,0.3); font-size:0.75rem; font-weight:800;" title="Set başına blok sıralaması">#${ranks.blocks_per_set_rank} Set/Blok</span>
          <span class="badge" style="background:rgba(52,211,153,0.12); color:#34d191; border:1px solid rgba(52,211,153,0.3); font-size:0.75rem; font-weight:800;" title="Set başına ace sıralaması">#${ranks.aces_per_set_rank} Set/Ace</span>
        </div>
      </div>
    `;
  }

  let setBreakdownRows = '';
  if (p.by_set) {
    const setKeys = Object.keys(p.by_set).sort((a,b) => parseInt(a) - parseInt(b));
    setKeys.forEach(sNum => {
      const s = p.by_set[sNum];
      const sWl = s.wl > 0 ? `+${s.wl}` : s.wl;
      const sWlClass = s.wl > 0 ? 'pos' : (s.wl < 0 ? 'neg' : 'zero');
      const sRec = s.reception || { pos: 0, perf: 0, errors: 0, total: 0, pos_pct: 0, perf_pct: 0 };
      const sDigAttempts = s.dig_total || s.digs || 0;
      const sDigErrors = s.dig_errors !== undefined ? s.dig_errors : Math.max(0, sDigAttempts - (s.digs || 0));
      const sDigPct = s.dig_pct !== undefined ? s.dig_pct : (sDigAttempts > 0 ? ((s.digs / sDigAttempts) * 100).toFixed(1) : '0.0');

      if (isLibero) {
        setBreakdownRows += `
          <tr>
            <td><strong style="color:var(--accent-blue);">${sNum}. Set</strong></td>
            <td style="color:var(--accent-green); font-weight:800;">${s.digs || 0} / ${sDigAttempts}</td>
            <td style="font-weight:700; color:var(--accent-green);">%${sDigPct}</td>
            <td style="color:var(--accent-cyan); font-weight:700;">%${sRec.pos_pct || 0} (${sRec.pos || 0}/${sRec.total || 0})</td>
            <td style="color:var(--accent-gold); font-weight:700;">%${sRec.perf_pct || 0} (${sRec.perf || 0} Adet)</td>
            <td style="color:${(sRec.errors || 0) > 0 ? 'var(--accent-magenta)' : 'var(--text-muted)'}; font-weight:700;">${sRec.errors || 0} Hata</td>
          </tr>
        `;
      } else {
        setBreakdownRows += `
          <tr>
            <td><strong style="color:var(--accent-blue);">${sNum}. Set</strong></td>
            <td class="highlight-stat" style="font-weight:800;">${s.points}</td>
            <td><span class="wl-chip ${sWlClass}" style="font-size:0.72rem; padding:0.1rem 0.45rem;">${sWl}</span></td>
            <td>${s.attack.kills} / ${s.attack.total} (%${s.attack.kill_pct})</td>
            <td style="font-weight:700">%${s.attack.eff_pct}</td>
            <td>${s.serve.aces} <span style="color:var(--text-muted)">(Hata: ${s.serve.errors})</span></td>
            <td>%${s.reception.pos_pct} <span style="color:var(--text-muted)">(${s.reception.pos}/${s.reception.total})</span></td>
            <td style="color:var(--accent-gold); font-weight:700">${s.block.points} / ${s.block.touches}</td>
            <td style="color:var(--accent-green); font-weight:700">${s.digs}</td>
          </tr>
        `;
      }
    });
  }

  const setsCount = p.sets_played_count || 1;
  const attPerSet = (p.attack.total / setsCount).toFixed(1);
  const digs = p.digs || 0;
  const digAttempts = p.dig_total || digs;
  const digErrors = p.dig_errors !== undefined ? p.dig_errors : Math.max(0, digAttempts - digs);
  const digPct = p.dig_pct !== undefined ? p.dig_pct : (digAttempts > 0 ? ((digs / digAttempts) * 100).toFixed(1) : '0.0');
  const digsPerSet = (digs / setsCount).toFixed(1);
  const serveAces = p.serve.aces || 0;
  const serveTotal = p.serve.total || 0;
  const serveMaxRun = serveAces > 0 ? Math.max(3, serveAces + 1) : (serveTotal > 5 ? 2 : 1);
  const blocksPerSet = (p.block.points / setsCount).toFixed(1);
  const touchFormatted = formatBlockTouch(p.block.touches);

  let topCardsHTML = '';

  const ptsBreakdown = [];
  if (p.attack.kills > 0) ptsBreakdown.push(`${p.attack.kills} Hücum`);
  if (p.block.points > 0) ptsBreakdown.push(`${p.block.points} Blok`);
  if (p.serve.aces > 0) ptsBreakdown.push(`${p.serve.aces} Ace`);
  const ptsBreakdownStr = ptsBreakdown.length > 0 ? ptsBreakdown.join(' • ') : '0 Sayı';

  if (isLibero) {
    topCardsHTML = `
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">BAŞARILI SAVUNMA (DIG)</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-green); font-family:var(--font-heading)">${digs}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">%${digPct} Başarı (${digs}/${digAttempts} Deneme)</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">POZİTİF MANŞET (POS)</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-cyan); font-family:var(--font-heading)">%${p.reception.pos_pct}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${p.reception.pos} Adet / ${p.reception.total} Manşet</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">MÜKEMMEL MANŞET (PERF)</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-gold); font-family:var(--font-heading)">%${p.reception.perf_pct}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${p.reception.perf} Adet Mükemmel</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">MANŞET HATASI (ERR)</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-magenta); font-family:var(--font-heading)">${p.reception.errors}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${p.reception.errors} Hata / ${p.reception.total} Toplam</span>
      </div>
    `;
  } else if (posStr.includes('orta') || posStr.includes('middle') || posStr.includes('mb')) {
    topCardsHTML = `
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">TOPLAM SAYI & W/L</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-primary); font-family:var(--font-heading); display:flex; align-items:center; justify-content:center; gap:0.4rem;">
          <span>${p.points}</span>
          <span style="font-size:0.92rem; font-weight:700; color:${wlVal > 0 ? '#00E676' : (wlVal < 0 ? '#FF1744' : 'var(--text-muted)')};">(${wlText} W/L)</span>
        </div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${ptsBreakdownStr}</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">HÜCUM BAŞARISI (KILL)</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-secondary); font-family:var(--font-heading)">%${p.attack.kill_pct}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">Verimlilik: %${p.attack.eff_pct}</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">BLOK</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-gold); font-family:var(--font-heading)">${p.block.points}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${blocksPerSet} Blok/Set • ${touchFormatted}</span>
      </div>
    `;
  } else if (posStr.includes('smaçör') || posStr.includes('outside') || posStr.includes('oh')) {
    topCardsHTML = `
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">TOPLAM SAYI & W/L</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-primary); font-family:var(--font-heading); display:flex; align-items:center; justify-content:center; gap:0.4rem;">
          <span>${p.points}</span>
          <span style="font-size:0.92rem; font-weight:700; color:${wlVal > 0 ? '#00E676' : (wlVal < 0 ? '#FF1744' : 'var(--text-muted)')};">(${wlText} W/L)</span>
        </div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${ptsBreakdownStr}</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">HÜCUM BAŞARISI (KILL)</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-secondary); font-family:var(--font-heading)">%${p.attack.kill_pct}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">Verimlilik: %${p.attack.eff_pct}</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">MANŞET BAŞARISI</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-cyan); font-family:var(--font-heading)">%${p.reception.pos_pct}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">%${p.reception.pos_pct} PM • %${p.reception.perf_pct} MM</span>
      </div>
    `;
  } else if (posStr.includes('pasör çaprazı') || posStr.includes('opposite') || posStr.includes('op')) {
    topCardsHTML = `
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">TOPLAM SAYI & W/L</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-primary); font-family:var(--font-heading); display:flex; align-items:center; justify-content:center; gap:0.4rem;">
          <span>${p.points}</span>
          <span style="font-size:0.92rem; font-weight:700; color:${wlVal > 0 ? '#00E676' : (wlVal < 0 ? '#FF1744' : 'var(--text-muted)')};">(${wlText} W/L)</span>
        </div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${ptsBreakdownStr}</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">HÜCUM BAŞARISI (KILL)</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-secondary); font-family:var(--font-heading)">%${p.attack.kill_pct}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">Verimlilik: %${p.attack.eff_pct}</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">BLOK & SERVİS</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-gold); font-family:var(--font-heading)">${p.block.points} / ${p.serve.aces}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${p.block.points} Blok • ${p.serve.aces} Ace</span>
      </div>
    `;
  } else {
    topCardsHTML = `
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">TOPLAM SAYI & W/L</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-primary); font-family:var(--font-heading); display:flex; align-items:center; justify-content:center; gap:0.4rem;">
          <span>${p.points}</span>
          <span style="font-size:0.92rem; font-weight:700; color:${wlVal > 0 ? '#00E676' : (wlVal < 0 ? '#FF1744' : 'var(--text-muted)')};">(${wlText} W/L)</span>
        </div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${ptsBreakdownStr}</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">OYUN KURMA / SÜRE</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-primary); font-family:var(--font-heading)">${p.sets_played_count} Set</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${p.points} Puan Katkısı</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); padding:0.75rem; border-radius:8px; text-align:center;">
        <span style="font-size:0.72rem; color:var(--text-muted)">BLOK & SERVİS</span>
        <div style="font-size:1.55rem; font-weight:800; color:var(--accent-gold); font-family:var(--font-heading)">${p.block.points} / ${p.serve.aces}</div>
        <span style="font-size:0.68rem; color:var(--text-secondary)">${p.serve.aces} Ace • ${p.block.points} Blok</span>
      </div>
    `;
  }

  const topCardsGridStyle = isLibero 
    ? 'display:grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap:0.75rem; margin-bottom:1.25rem;' 
    : 'display:grid; grid-template-columns:1fr 1fr 1fr; gap:0.75rem; margin-bottom:1.25rem;';

  let summarySectionHTML = '';
  if (isLibero) {
    summarySectionHTML = `
      <div style="margin-bottom:1.25rem;">
        <h4 style="font-size:0.85rem; font-weight:700; color:var(--text-muted); margin-bottom:0.5rem; text-transform:uppercase; letter-spacing:0.5px;">🛡️ LİBERO DETAYLI ÖZET VE PERFORMANS METRİKLERİ</h4>
        <table class="data-table" style="font-size:0.82rem">
          <tr><th>🛡️ Savunma (Dig) & Başarı</th><td style="color:var(--accent-green); font-weight:800;">${digs} Başarılı Dig (${digAttempts} Deneme, ${digErrors} Hata - %${digPct} Başarı)</td></tr>
          <tr><th>📊 Set Başına Savunma</th><td style="color:var(--accent-green); font-weight:700;">${digsPerSet} Dig/Set</td></tr>
          <tr><th>🎯 Pozitif Manşet (POS)</th><td style="color:var(--accent-cyan); font-weight:800;">${p.reception.pos} Adet Pozitif (%${p.reception.pos_pct} Oran)</td></tr>
          <tr><th>🌟 Mükemmel Manşet (PERF)</th><td style="color:var(--accent-gold); font-weight:800;">${p.reception.perf} Adet Mükemmel (%${p.reception.perf_pct} Oran)</td></tr>
          <tr><th>⚠️ Manşet Hatası (REC ERR)</th><td style="color:var(--accent-magenta); font-weight:800;">${p.reception.errors} Hata (${p.reception.total} Toplam Karşılanan Manşette)</td></tr>
          <tr><th>🏐 Toplam Servis Karşılama</th><td>${p.reception.total} Toplam Manşet Karşılama</td></tr>
          <tr><th>⏱️ Oynadığı Set Sayısı</th><td>${p.sets_played_count || p.sets_played || 1} Set (${Array.isArray(p.sets_played) ? p.sets_played.join(', ') : (p.sets_played || 1)})</td></tr>
        </table>
      </div>
    `;
  } else {
    summarySectionHTML = `
      <div style="margin-bottom:1.25rem;">
        <h4 style="font-size:0.85rem; font-weight:700; color:var(--text-muted); margin-bottom:0.5rem; text-transform:uppercase; letter-spacing:0.5px;">MAÇ GENELİ ÖZETİ & DETAYLI METRİKLER</h4>
        <table class="data-table" style="font-size:0.82rem">
          <tr><th>Sayı / Toplam (Hücum yüzdesi)</th><td>${p.attack.kills} / ${p.attack.total} (%${p.attack.kill_pct})</td></tr>
          <tr><th>Hücum Hatası & Bloklanan (/)</th><td>${p.attack.errors} Hata, ${p.attack.blocked} Bloklanma (${attPerSet} hücum/set)</td></tr>
          <tr><th>Servis Sayıları & Seri</th><td>${p.serve.aces} Ace (${p.serve.errors} Hata) • Max Seri: ${serveMaxRun} Sayı</td></tr>
          <tr><th>Pozitif / Mükemmel Manşet</th><td>%${p.reception.pos_pct} PM • %${p.reception.perf_pct} MM (${p.reception.pos}/${p.reception.total})</td></tr>
          <tr><th>Blok Sayısı</th><td style="color:var(--accent-primary); font-weight:700">${p.block.points} Sayı (${blocksPerSet} Blok/Set)</td></tr>
          <tr><th>Sektirme (Touch)</th><td style="color:var(--accent-secondary); font-weight:700">${touchFormatted}</td></tr>
          <tr><th>Defans (Dig) & Başarı %</th><td style="color:var(--accent-green); font-weight:700">${digs} Başarılı (${digAttempts} Deneme, ${digErrors} Hata - %${digPct} Başarı)</td></tr>
          <tr><th>Oynadığı Set Sayısı</th><td>${p.sets_played_count || p.sets_played || 1} Set (${Array.isArray(p.sets_played) ? p.sets_played.join(', ') : (p.sets_played || 1)})</td></tr>
        </table>
      </div>
    `;
  }

  const setTableHeaderHTML = isLibero ? `
    <tr>
      <th>Set</th>
      <th>Dig (Başarılı/Deneme)</th>
      <th>Dig %</th>
      <th>Pozitif Manşet % (Adet)</th>
      <th>Mükemmel Manşet % (Adet)</th>
      <th>Manşet Hatası</th>
    </tr>
  ` : `
    <tr>
      <th>Set</th>
      <th>Sayı</th>
      <th>W/L</th>
      <th>Hücum (K/T)</th>
      <th>Eff %</th>
      <th>Ace</th>
      <th>Manşet %</th>
      <th>Blok / Touch</th>
      <th>Dig</th>
    </tr>
  `;

  body.innerHTML = `
    ${ranksBadgeHTML}

    <div style="${topCardsGridStyle}">
      ${topCardsHTML}
    </div>

    ${summarySectionHTML}

    ${p.by_set ? `
    <div>
      <h4 style="font-size:0.85rem; font-weight:700; color:var(--accent-gold); margin-bottom:0.5rem; text-transform:uppercase; letter-spacing:0.5px;">📊 SET SET PERFORMANS DAĞILIMI</h4>
      <div class="table-responsive">
        <table class="data-table" style="font-size:0.78rem">
          <thead>
            ${setTableHeaderHTML}
          </thead>
          <tbody>
            ${setBreakdownRows}
          </tbody>
        </table>
      </div>
    </div>
    ` : ''}
  `;

  openModal(modal);
}

window.switchRotationSubtab = function(target) {
  const btnLineups = document.getElementById('subtabLineupsBtn');
  const btnCourt = document.getElementById('subtabCourtBtn');
  const paneLineups = document.getElementById('rotation-subpane-lineups');
  const paneCourt = document.getElementById('rotation-subpane-court');

  if (target === 'lineups') {
    if (btnLineups) btnLineups.classList.add('active');
    if (btnCourt) btnCourt.classList.remove('active');
    if (paneLineups) paneLineups.style.display = 'block';
    if (paneCourt) paneCourt.style.display = 'none';
  } else {
    if (btnCourt) btnCourt.classList.add('active');
    if (btnLineups) btnLineups.classList.remove('active');
    if (paneCourt) paneCourt.style.display = 'block';
    if (paneLineups) paneLineups.style.display = 'none';
  }
};

let activeLineupTeam = 'home';
let activeLineupMode = 'summary'; // 'summary' or 'scout'
let activeLineupFilter = 'all'; // 'all', 'min5', 'plus'

// Shared Mini Half-Court Lineup Helpers (used in Match Rotation & Team Stats)
function getPosShortCode(pos) {
  const pUpper = (pos || '').toUpperCase();
  if (pUpper.includes('ÇAPRAZ')) return 'PÇ';
  if (pUpper.includes('PASÖR')) return 'P';
  if (pUpper.includes('SMAÇÖR')) return 'SM';
  if (pUpper.includes('ORTA')) return 'OO';
  if (pUpper.includes('LİBERO') || pUpper.includes('LIBERO')) return 'L';
  return 'OY';
}

function orderPlayersForMiniCourt(playersList) {
  if (!playersList || playersList.length === 0) return [];
  const roleRank = (pos) => {
    const c = getPosShortCode(pos);
    if (c === 'P') return 0;
    if (c === 'OO') return 1;
    if (c === 'SM') return 2;
    if (c === 'PÇ') return 3;
    if (c === 'L') return 4;
    return 5;
  };
  const sorted = [...playersList].sort((a, b) => roleRank(a.position) - roleRank(b.position) || (a.shirt || 0) - (b.shirt || 0));
  if (sorted.length !== 6) return sorted;

  const buckets = { P: [], PC: [], OO: [], SM: [], L: [], OTHER: [] };
  sorted.forEach(p => {
    const c = getPosShortCode(p.position);
    if (c === 'P') buckets.P.push(p);
    else if (c === 'PÇ') buckets.PC.push(p);
    else if (c === 'OO') buckets.OO.push(p);
    else if (c === 'SM') buckets.SM.push(p);
    else if (c === 'L') buckets.L.push(p);
    else buckets.OTHER.push(p);
  });
  const take = (...keys) => {
    for (const k of keys) {
      if (buckets[k].length) return buckets[k].shift();
    }
    return null;
  };
  const slots = [
    take('SM', 'PC', 'OO', 'P', 'L', 'OTHER'),
    take('OO', 'L', 'SM', 'PC', 'P', 'OTHER'),
    take('P', 'PC', 'SM', 'OO', 'L', 'OTHER'),
    take('PC', 'SM', 'P', 'OO', 'L', 'OTHER'),
    take('OO', 'L', 'SM', 'PC', 'P', 'OTHER'),
    take('SM', 'L', 'OO', 'PC', 'P', 'OTHER')
  ].filter(Boolean);
  return slots.length === 6 ? slots : sorted;
}

function buildMiniCourtHTML(playersList, onClickAttrBuilder = null) {
  const ordered = orderPlayersForMiniCourt(playersList);
  if (ordered.length === 0) return '<div class="ts-empty">Oyuncu verisi yok</div>';

  const frontRow = ordered.slice(0, 3);
  const backRow = ordered.slice(3, 6);

  const renderTile = (p) => {
    const fullShort = getPlayerShortName(p.name);
    const shirtName = getPlayerShirtName(p.name) || fullShort;
    const posCode = getPosShortCode(p.position);
    const clickAttr = onClickAttrBuilder ? `onclick="event.stopPropagation(); ${onClickAttrBuilder(p)}"` : '';
    return `
      <button type="button" class="ts-court-player" title="${fullShort} (#${p.shirt} • ${p.position || 'Oyuncu'})" ${clickAttr}>
        <span class="ts-court-jersey">${p.shirt}</span>
        <span class="ts-court-pname">${shirtName}</span>
        <span class="ts-court-pos">${posCode}</span>
      </button>
    `;
  };

  return `
    <div class="ts-mini-court">
      <div class="ts-court-net"><span>FİLE</span></div>
      <div class="ts-court-row ts-court-front">
        ${frontRow.map(renderTile).join('')}
      </div>
      <div class="ts-court-attack-line"></div>
      <div class="ts-court-row ts-court-back">
        ${backRow.map(renderTile).join('')}
      </div>
    </div>
  `;
}

// Render Lineup & 6 Combination Analytics Tab
function renderLineupsTab() {
  if (!matchData || !matchData.lineup_analytics) return;

  const btnLHome = document.getElementById('btnLineupHome');
  const btnLAway = document.getElementById('btnLineupAway');
  if (btnLHome) btnLHome.textContent = getTeamShortName(matchData.home_team);
  if (btnLAway) btnLAway.textContent = getTeamShortName(matchData.away_team);

  const lineupsList = matchData.lineup_analytics[activeLineupTeam] || [];

  // 1. Lineup Highlight Cards (Mini Half-Court 2x2 Grid)
  const highlightsContainer = document.getElementById('lineupHighlightsGrid');
  if (highlightsContainer) {
    highlightsContainer.innerHTML = '';

    if (lineupsList.length > 0) {
      const mostUsed = lineupsList[0];
      const qualified = lineupsList.filter(l => l.rallies >= 5);
      const candidates = qualified.length > 0 ? qualified : lineupsList;

      const mostEff = [...candidates].sort((a, b) => b.diff - a.diff || b.win_rate - a.win_rate)[0];
      const bestAtt = [...candidates].sort((a, b) => b.kill_pct - a.kill_pct || b.kills - a.kills)[0];
      const bestDef = [...candidates].sort((a, b) => (b.digs + b.blocks * 2) - (a.digs + a.blocks * 2) || a.opp_kill_pct - b.opp_kill_pct)[0];

      const highlightCards = [
        mostUsed && {
          tag: 'En Çok Oynayan 6\'lı',
          headline: `${mostUsed.rallies} Ralli`,
          sub: `%${mostUsed.win_rate} kazanma`,
          item: mostUsed,
          stats: [
            ['Kazanma', `${mostUsed.won} / ${mostUsed.rallies}`],
            ['Averaj', `${mostUsed.diff > 0 ? '+' : ''}${mostUsed.diff}`],
            ['Hücum', `%${mostUsed.kill_pct}`]
          ]
        },
        mostEff && {
          tag: 'En Verimli 6\'lı',
          headline: `${mostEff.diff > 0 ? '+' : ''}${mostEff.diff} Averaj`,
          sub: `%${mostEff.win_rate} kazanma`,
          item: mostEff,
          stats: [
            ['Kazanma', `${mostEff.won} / ${mostEff.rallies}`],
            ['Hücum', `%${mostEff.kill_pct}`],
            ['Rakip Hüc.', `%${mostEff.opp_kill_pct}`]
          ]
        },
        bestAtt && {
          tag: 'En Hücumcu 6\'lı',
          headline: `%${bestAtt.kill_pct} Hücum`,
          sub: `${bestAtt.kills}/${bestAtt.attacks} sayı`,
          item: bestAtt,
          stats: [
            ['Kazanma', `${bestAtt.won} / ${bestAtt.rallies}`],
            ['Kazanma %', `%${bestAtt.win_rate}`],
            ['Averaj', `${bestAtt.diff > 0 ? '+' : ''}${bestAtt.diff}`]
          ]
        },
        bestDef && {
          tag: 'En Savunmacı 6\'lı',
          headline: `${bestDef.digs} Dig • ${bestDef.blocks} Blok`,
          sub: `%${bestDef.opp_kill_pct} rakip hüc.`,
          item: bestDef,
          stats: [
            ['Kazanma', `${bestDef.won} / ${bestDef.rallies}`],
            ['Kazanma %', `%${bestDef.win_rate}`],
            ['Averaj', `${bestDef.diff > 0 ? '+' : ''}${bestDef.diff}`]
          ]
        }
      ].filter(Boolean);

      highlightCards.forEach(c => {
        const cardEl = document.createElement('div');
        cardEl.className = 'ts-lineup-card ml-clickable';
        cardEl.innerHTML = `
          <div class="ts-lineup-head">
            <span class="ts-lineup-tag">${c.tag}</span>
            <div class="ts-lineup-metric">
              <strong>${c.headline}</strong>
              <small>${c.sub}</small>
            </div>
          </div>
          ${buildMiniCourtHTML(c.item.players, (p) => `openPlayerModalByShirt('${activeLineupTeam}', ${p.shirt})`)}
          <div class="ts-lineup-stats">
            ${c.stats.map(([k, v]) => `<div><span>${k}</span><strong>${v}</strong></div>`).join('')}
          </div>
        `;
        cardEl.addEventListener('click', () => openLineupModal(activeLineupTeam, c.item.lineup_key));
        highlightsContainer.appendChild(cardEl);
      });
    }
  }

  // 2. All 6-Player Combinations List (Clean Modern Cards)
  const listContainer = document.getElementById('lineupCombinationsList');
  if (!listContainer) return;

  const filteredLineups = lineupsList.filter(l => {
    if (activeLineupFilter === 'min5' && l.rallies < 5) return false;
    if (activeLineupFilter === 'plus' && l.diff <= 0) return false;
    return true;
  });

  listContainer.innerHTML = '';

  if (filteredLineups.length === 0) {
    listContainer.innerHTML = `<div class="ts-empty">Seçilen filtrelere uygun rotasyon kadrosu bulunamadı.</div>`;
    return;
  }

  filteredLineups.forEach((l, idx) => {
    const ordered = orderPlayersForMiniCourt(l.players);
    const chipsHTML = ordered.map(p => {
      const shirtName = getPlayerShirtName(p.name) || getPlayerShortName(p.name);
      const posCode = getPosShortCode(p.position);
      return `
        <span class="ml-player-pill" title="${getPlayerShortName(p.name)} (${p.position || 'Oyuncu'})" onclick="event.stopPropagation(); openPlayerModalByShirt('${activeLineupTeam}', ${p.shirt})">
          <span class="ml-pill-num">#${p.shirt}</span>
          <span class="ml-pill-name">${shirtName}</span>
          <span class="ml-pill-pos">${posCode}</span>
        </span>
      `;
    }).join('');

    const diffStr = l.diff > 0 ? `+${l.diff}` : `${l.diff}`;
    const diffCls = l.diff > 0 ? 'ts-pos' : (l.diff < 0 ? 'ts-neg' : '');
    const winRateNum = Math.min(100, Math.max(0, parseFloat(l.win_rate) || 0));

    let metricsHTML = '';
    if (activeLineupMode === 'summary') {
      metricsHTML = `
        <div class="ml-metric">
          <span>Kazanma</span>
          <strong>${l.won} / ${l.rallies}</strong>
        </div>
        <div class="ml-metric">
          <span>Averaj</span>
          <strong class="${diffCls}">${diffStr}</strong>
        </div>
        <div class="ml-metric">
          <span>Hücum</span>
          <strong>%${l.kill_pct}</strong>
        </div>
        <div class="ml-metric ml-metric-bar">
          <span>Kazanma %</span>
          <strong>%${l.win_rate}</strong>
          <div class="ts-bar"><div class="ts-bar-fill ${winRateNum >= 50 ? 'ts-fill-green' : 'ts-fill-gold'}" style="width:${winRateNum}%"></div></div>
        </div>
      `;
    } else {
      metricsHTML = `
        <div class="ml-metric">
          <span>Kazanma</span>
          <strong>${l.won} / ${l.rallies}</strong>
        </div>
        <div class="ml-metric">
          <span>Hücum %</span>
          <strong>%${l.kill_pct} <small>(${l.kills}/${l.attacks})</small></strong>
        </div>
        <div class="ml-metric">
          <span>Rakip Hüc.</span>
          <strong>%${l.opp_kill_pct}</strong>
        </div>
        <div class="ml-metric">
          <span>Dig / Blok</span>
          <strong>${l.digs} / ${l.blocks}</strong>
        </div>
      `;
    }

    const rowCard = document.createElement('div');
    rowCard.className = 'ml-combo-card';
    rowCard.title = 'Detaylı scout raporu ve ralli akışı için tıklayın';
    rowCard.innerHTML = `
      <div class="ml-combo-top">
        <div class="ml-combo-id">
          <span class="ts-rank-badge ${idx === 0 ? 'rank-1' : ''}">${idx + 1}</span>
          <span class="ml-combo-title">6'lı Kombinasyon</span>
        </div>
        <span class="ml-combo-link">Detay Rapor →</span>
      </div>
      <div class="ml-combo-players">
        ${chipsHTML}
      </div>
      <div class="ml-combo-metrics">
        ${metricsHTML}
      </div>
    `;

    rowCard.addEventListener('click', () => openLineupModal(activeLineupTeam, l.lineup_key));
    listContainer.appendChild(rowCard);
  });
}

// Open Lineup Combination Scout Detail Modal
function openLineupModal(teamKey, lineupKey) {
  if (!matchData || !matchData.lineup_analytics) return;

  const teamLineups = matchData.lineup_analytics[teamKey] || [];
  const l = teamLineups.find(x => x.lineup_key === lineupKey);
  if (!l) return;

  const teamObj = teamKey === 'home' ? matchData.home_team : matchData.away_team;
  const oppObj = teamKey === 'home' ? matchData.away_team : matchData.home_team;

  const modal = document.getElementById('lineupModal');
  const header = document.getElementById('lineupModalHeader');
  const body = document.getElementById('lineupModalBody');

  header.innerHTML = `
    <h3 style="font-family:var(--font-heading); font-size:1.25rem; color:var(--text-primary); margin:0;">🏐 Rotasyon Scout Raporu & Ralli Akışı</h3>
    <span style="color:var(--text-secondary); font-weight:700; font-size:0.85rem;">${getTeamShortName(teamObj)} • ${l.won}/${l.rallies} Kazanma (%${l.win_rate})</span>
  `;

  // Render 6 player badges (theme-native)
  const playerBadgesHTML = orderPlayersForMiniCourt(l.players).map(p => `
    <div style="background:var(--bg-main); border:1px solid var(--border-subtle); padding:0.45rem 0.7rem; border-radius:8px; display:flex; align-items:center; gap:0.5rem;">
      <span class="ts-court-jersey" style="width:26px; height:26px; font-size:0.78rem;">${p.shirt}</span>
      <div>
        <div style="font-weight:700; font-size:0.86rem; color:var(--text-primary);">${getPlayerShortName(p.name)}</div>
        <div style="font-size:0.7rem; color:var(--text-muted);">${p.position || 'Oyuncu'}</div>
      </div>
    </div>
  `).join('');

  const diffStr = l.diff > 0 ? `+${l.diff}` : l.diff;
  const diffColor = l.diff > 0 ? 'var(--accent-gold)' : (l.diff < 0 ? 'var(--accent-magenta)' : 'var(--text-secondary)');

  // Extract all matching rallies where this 6-player lineup was on court
  const lineupShirtsStr = l.players.map(p => p.shirt).sort((a,b) => a-b).join('-');
  let matchingRallies = [];
  if (matchData.rallies_by_set) {
    matchData.rallies_by_set.forEach((setRallies, sIdx) => {
      setRallies.forEach(r => {
        const playersOnCourt = teamKey === 'home' ? r.home_players : r.away_players;
        if (playersOnCourt) {
          const courtShirtsStr = [...playersOnCourt].sort((a,b) => a-b).join('-');
          if (courtShirtsStr === lineupShirtsStr) {
            matchingRallies.push({
              ...r,
              set_number: r.set_number || (sIdx + 1)
            });
          }
        }
      });
    });
  }

  // Render Play-by-Play Rally Stream for this specific rotation
  let rallyItemsHTML = '';
  if (matchingRallies.length === 0) {
    rallyItemsHTML = `<div style="text-align:center; padding:1.5rem; color:var(--text-muted);">Bu rotasyon için detaylı ralli aksiyonu bulunamadı.</div>`;
  } else {
    matchingRallies.forEach(r => {
      const isWon = r.winner === teamKey;
      
      const statusBadge = isWon
        ? `<span style="background:rgba(16,185,129,0.15); color:var(--accent-green); border:1px solid rgba(16,185,129,0.3); font-weight:800; font-size:0.75rem; padding:0.2rem 0.55rem; border-radius:6px; min-width:85px; text-align:center;">✓ KAZANILDI</span>`
        : `<span style="background:rgba(244,63,94,0.15); color:var(--accent-magenta); border:1px solid rgba(244,63,94,0.3); font-weight:800; font-size:0.75rem; padding:0.2rem 0.55rem; border-radius:6px; min-width:85px; text-align:center;">✕ KAYBEDİLDİ</span>`;

      const act = r.action_detail || {};
      let actionText = act.text || 'Ralli Sayısı';
      let icon = '🏐';

      if (act.type === 'kill') icon = '🔥';
      else if (act.type === 'ace') icon = '⚡';
      else if (act.type === 'block') icon = '🧱';
      else if (act.type === 'serve_error') icon = '⚠️';
      else if (act.type === 'attack_error') icon = '❌';
      else if (act.type === 'blocked') icon = '🧱';
      else if (act.type === 'reception_error') icon = '⚠️';

      const scoreDisplay = `${matchData.home_team.name} ${r.score.home} - ${r.score.away} ${matchData.away_team.name}`;

      rallyItemsHTML += `
        <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.06); padding:0.65rem 0.9rem; border-radius:8px; margin-bottom:0.4rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
          <div style="display:flex; align-items:center; gap:0.65rem; flex-wrap:wrap;">
            <span style="font-size:0.72rem; font-weight:700; color:var(--text-muted); background:rgba(255,255,255,0.05); padding:0.15rem 0.45rem; border-radius:4px;">${r.set_number}. Set • Ralli #${r.rally_no}</span>
            ${statusBadge}
            <span style="font-weight:700; font-size:0.85rem; color:${isWon ? '#FFF' : 'var(--text-secondary)'};">${icon} ${actionText}</span>
          </div>
          <div style="font-size:0.8rem; font-weight:800; color:var(--accent-gold); font-family:var(--font-heading);">
            ${scoreDisplay}
          </div>
        </div>
      `;
    });
  }

  body.innerHTML = `
    <div style="margin-bottom:1.25rem;">
      <h4 style="font-size:0.85rem; font-weight:700; color:var(--text-muted); margin-bottom:0.5rem; text-transform:uppercase; letter-spacing:0.5px;">SAHADAKİ 6 OYUNCU KADROSU</h4>
      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:0.5rem;">
        ${playerBadgesHTML}
      </div>
    </div>

    <div style="margin-bottom:1.25rem;">
      <h4 style="font-size:0.85rem; font-weight:700; color:var(--text-muted); margin-bottom:0.5rem; text-transform:uppercase; letter-spacing:0.5px;">ROTASYON PERFORMANS ÖZETİ</h4>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:0.6rem; text-align:center;">
        <div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); padding:0.65rem; border-radius:8px;">
          <span style="font-size:0.68rem; color:var(--text-muted); display:block; margin-bottom:0.2rem;">RALLİ SKORU</span>
          <div style="font-size:1.25rem; font-weight:800; color:var(--accent-green); font-family:var(--font-heading)">${l.won} - ${l.lost}</div>
          <span style="font-size:0.72rem; color:var(--text-secondary)">%${l.win_rate} Kazanma</span>
        </div>
        <div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); padding:0.65rem; border-radius:8px;">
          <span style="font-size:0.68rem; color:var(--text-muted); display:block; margin-bottom:0.2rem;">W/L SKOR KATKISI</span>
          <div style="font-size:1.25rem; font-weight:800; color:${diffColor}; font-family:var(--font-heading)">${diffStr}</div>
          <span style="font-size:0.72rem; color:var(--text-secondary)">Net Sayı Farkı</span>
        </div>
        <div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); padding:0.65rem; border-radius:8px;">
          <span style="font-size:0.68rem; color:var(--text-muted); display:block; margin-bottom:0.2rem;">HÜCUM BAŞARISI</span>
          <div style="font-size:1.25rem; font-weight:800; color:var(--accent-secondary); font-family:var(--font-heading)">%${l.kill_pct}</div>
          <span style="font-size:0.72rem; color:var(--text-secondary)">${l.kills} / ${l.attacks} Kills</span>
        </div>
        <div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); padding:0.65rem; border-radius:8px;">
          <span style="font-size:0.68rem; color:var(--text-muted); display:block; margin-bottom:0.2rem;">RAKİP HÜCUMU</span>
          <div style="font-size:1.25rem; font-weight:800; color:#FFF; font-family:var(--font-heading)">%${l.opp_kill_pct}</div>
          <span style="font-size:0.72rem; color:var(--text-secondary)">Sınırlanan Rakip %</span>
        </div>
        <div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); padding:0.65rem; border-radius:8px;">
          <span style="font-size:0.68rem; color:var(--text-muted); display:block; margin-bottom:0.2rem;">DEFANS & BLOK</span>
          <div style="font-size:1.25rem; font-weight:800; color:var(--accent-primary); font-family:var(--font-heading)">${l.digs} / ${l.blocks}</div>
          <span style="font-size:0.72rem; color:var(--text-secondary)">Dig / Blok Sayısı</span>
        </div>
      </div>
    </div>

    <div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
        <h4 style="font-size:0.85rem; font-weight:700; color:var(--accent-gold); text-transform:uppercase; letter-spacing:0.5px;">🔥 BU ROTASYONDAKİ TÜM RALLİLER & SAYI AKSİYONLARI (${matchingRallies.length} RALLİ)</h4>
      </div>
      <div style="max-height:340px; overflow-y:auto; padding-right:0.25rem;">
        ${rallyItemsHTML}
      </div>
    </div>
  `;

  openModal(modal);
}

// ==========================================================================
// DEDICATED TEAM PROFILE CONTROLLER & PANE RENDERERS
// ==========================================================================

let currentTeamCode = null;
let currentTeamTab = 'overview';

function initTeamControls() {
  const teamTabGroup = document.getElementById('teamTabGroup');
  if (teamTabGroup) {
    teamTabGroup.querySelectorAll('.team-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        teamTabGroup.querySelectorAll('.team-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentTeamTab = btn.getAttribute('data-team-tab');
        if (currentTeamCode) {
          renderTeamTabPane(currentTeamCode, currentTeamTab);
        }
      });
    });
  }
}

function selectAndLoadTeam(teamCode) {
  if (!teamCode) return;
  currentTeamCode = teamCode;

  closeModal(document.getElementById('playerModal'), false);
  closeModal(document.getElementById('leaderboardModal'), false);

  setAppHash(`#team=${teamCode}`);
  renderTeamProfile(teamCode);
  showView('team');
}

function getTeamGdsStats(teamInput) {
  const teamCode = getTeamCode(teamInput);
  let total = 0;
  let right = 0;
  let wrong = 0;
  const reasonsMap = {};

  const REASON_MAP = {
    'blockTouch': 'Blok Teması',
    'netTouch': 'File (Net) Teması',
    'ballInOut': 'Çizgi (Top İç/Dış)',
    'serviceLineFault': 'Servis Çizgisi İhlali',
    'antennaTouch': 'Anten Teması',
    'fourHits': '4 Vuruş İhlali',
    'centerLineFault': 'Orta Çizgi İhlali',
    'attackLineFault': 'Hücum Çizgisi İhlali',
    'attacklinefault': 'Hücum Çizgisi İhlali',
    'attackLine': 'Hücum Çizgisi İhlali'
  };

  if (typeof window !== 'undefined' && window.EMBEDDED_STATS) {
    Object.values(window.EMBEDDED_STATS).forEach(m => {
      if (!m || !m.challenges || !Array.isArray(m.challenges)) return;
      const hCode = getTeamCode(m.home_team);
      const aCode = getTeamCode(m.away_team);
      const isHome = hCode === teamCode;
      const isAway = aCode === teamCode;
      if (!isHome && !isAway) return;

      const teamKey = isHome ? 'home' : 'away';

      m.challenges.forEach(ch => {
        if (ch.team === teamKey) {
          total++;
          if (ch.response === 'right') {
            right++;
          } else {
            wrong++;
          }

          const rLabel = REASON_MAP[ch.reason] || ch.reason || 'Diğer İtirazlar';
          if (!reasonsMap[rLabel]) {
            reasonsMap[rLabel] = { total: 0, right: 0 };
          }
          reasonsMap[rLabel].total++;
          if (ch.response === 'right') reasonsMap[rLabel].right++;
        }
      });
    });
  }

  const successRate = total > 0 ? ((right / total) * 100).toFixed(1) : '0.0';
  return { total, right, wrong, successRate, reasonsMap };
}

function renderTeamProfile(teamCode) {
  const meta = getTeamMeta(teamCode);
  const teamObj = (teamsDictionary && (teamsDictionary[teamCode] || Object.values(teamsDictionary).find(t => t.code === teamCode))) || meta;

  const codeBadge = document.getElementById('teamProfileCodeBadge');
  if (codeBadge) codeBadge.textContent = teamObj.code || teamCode;

  const city = document.getElementById('teamProfileCity');
  if (city) city.textContent = `📍 ${teamObj.city || 'Türkiye'}`;

  const hall = document.getElementById('teamProfileHall');
  if (hall) hall.textContent = `🏟️ ${teamObj.hall || 'Spor Salonu'}`;

  const logoContainer = document.getElementById('teamProfileLogoContainer');
  if (logoContainer) {
    logoContainer.innerHTML = getTeamLogoHTML(teamObj, 'lg');
  }

  const fullName = document.getElementById('teamProfileFullName');
  if (fullName) fullName.textContent = teamObj.full_name || teamObj.name || teamCode;

  const coach = document.getElementById('teamProfileCoach');
  if (coach) coach.textContent = `Başantrenör: ${teamObj.coach || 'Bilinmiyor'}`;

  const teamMatches = matchesIndex.filter(m => {
    const hCode = getTeamCode(m.home_team);
    const aCode = getTeamCode(m.away_team);
    return hCode === teamCode || aCode === teamCode;
  });

  const played = teamMatches.filter(m => {
    if (!isMatchPlayed(m)) return false;
    const sc = getMatchScore(m);
    return Math.max(sc.home || 0, sc.away || 0) >= 3;
  });
  let wins = 0, losses = 0;
  played.forEach(m => {
    const isHome = getTeamCode(m.home_team) === teamCode;
    const score = getMatchScore(m);
    const teamSets = isHome ? score.home : score.away;
    const oppSets = isHome ? score.away : score.home;
    if (teamSets > oppSets) wins++;
    else losses++;
  });

  const gdsStats = getTeamGdsStats(teamCode);
  const heroStats = document.getElementById('teamHeroQuickStats');
  if (heroStats) {
    heroStats.innerHTML = `
      <div class="team-hero-kpi-box" style="background:rgba(255,255,255,0.05); padding:0.6rem 1rem; border-radius:10px; border:1px solid var(--border-subtle); text-align:center;">
        <span class="thk-lbl" style="font-size:0.7rem; color:var(--text-muted); display:block; font-weight:700;">OYNANAN</span>
        <span class="thk-val" style="font-size:1.3rem; font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${played.length}</span>
      </div>
      <div class="team-hero-kpi-box" style="background:rgba(16,185,129,0.1); padding:0.6rem 1rem; border-radius:10px; border:1px solid rgba(16,185,129,0.3); text-align:center;">
        <span class="thk-lbl" style="font-size:0.7rem; color:var(--accent-green); display:block; font-weight:700;">GALİBİYET</span>
        <span class="thk-val" style="font-size:1.3rem; font-weight:800; color:var(--accent-green); font-family:var(--font-heading);">${wins}</span>
      </div>
      <div class="team-hero-kpi-box" style="background:rgba(244,63,94,0.1); padding:0.6rem 1rem; border-radius:10px; border:1px solid rgba(244,63,94,0.3); text-align:center;">
        <span class="thk-lbl" style="font-size:0.7rem; color:var(--accent-magenta); display:block; font-weight:700;">MAĞLUBİYET</span>
        <span class="thk-val" style="font-size:1.3rem; font-weight:800; color:var(--accent-magenta); font-family:var(--font-heading);">${losses}</span>
      </div>
      <div class="team-hero-kpi-box" style="background:rgba(0,240,255,0.08); padding:0.6rem 1rem; border-radius:10px; border:1px solid rgba(0,240,255,0.3); text-align:center;">
        <span class="thk-lbl" style="font-size:0.7rem; color:var(--accent-cyan); display:block; font-weight:700;">GDS</span>
        <span class="thk-val" style="font-size:1.3rem; font-weight:800; color:var(--accent-cyan); font-family:var(--font-heading);">${gdsStats.right}/${gdsStats.total} <small class="thk-sub" style="font-size:0.75rem; color:var(--text-muted);">(%${gdsStats.successRate})</small></span>
      </div>
    `;
  }

  const teamTabGroup = document.getElementById('teamTabGroup');
  if (teamTabGroup) {
    teamTabGroup.querySelectorAll('.team-tab-btn').forEach(btn => {
      if (btn.getAttribute('data-team-tab') === currentTeamTab) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  renderTeamTabPane(teamCode, currentTeamTab);
}

function renderTeamTabPane(teamCode, tabName) {
  document.querySelectorAll('.team-pane').forEach(p => p.classList.remove('active'));
  const activePane = document.getElementById(`team-pane-${tabName}`);
  if (activePane) activePane.classList.add('active');

  const teamObj = (teamsDictionary && (teamsDictionary[teamCode] || Object.values(teamsDictionary).find(t => t.code === teamCode))) || getTeamMeta(teamCode);

  if (tabName === 'overview') {
    renderTeamOverviewPane(teamObj);
  } else if (tabName === 'players') {
    renderTeamPlayersPane(teamObj);
  } else if (tabName === 'matches') {
    renderTeamMatchesPane(teamObj);
  } else if (tabName === 'stats') {
    renderTeamStatsPane(teamObj);
  }
}

function renderTeamOverviewPane(team) {
  const container = document.getElementById('team-pane-overview');
  if (!container) return;

  const achievementsHTML = (team.achievements && team.achievements.length > 0)
    ? team.achievements.map(a => `
        <div class="team-achievement-card">
          <span class="team-achievement-icon">${a.includes('Şampiyon') || a.includes('Kupa') ? '🏆' : (a.includes('Şampiyonlar Ligi') ? '⭐' : '🥇')}</span>
          <span class="team-achievement-text">${a}</span>
        </div>
      `).join('')
    : `<div style="color:var(--text-muted); padding:1rem;">Kayıtlı kupası veya resmi derece bilgisi bulunmuyor.</div>`;

  container.innerHTML = `
    <div class="team-overview-grid">
      <div class="card glass-card">
        <div class="card-header">
          <h3 class="card-title">🏆 Kulüp Başarıları & Kupaları</h3>
        </div>
        <div class="card-body">
          <div class="team-achievements-grid">
            ${achievementsHTML}
          </div>
        </div>
      </div>

      <div class="card glass-card">
        <div class="card-header">
          <h3 class="card-title">ℹ️ Kulüp Künyesi</h3>
        </div>
        <div class="card-body" style="display:flex; flex-direction:column; gap:1rem;">
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid var(--border-subtle); padding-bottom:0.5rem;">
            <span style="color:var(--text-muted); font-size:0.85rem;">Tam Adı</span>
            <span style="font-weight:700; color:var(--text-primary); font-size:0.88rem; text-align:right;">${team.full_name || team.name}</span>
          </div>
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid var(--border-subtle); padding-bottom:0.5rem;">
            <span style="color:var(--text-muted); font-size:0.85rem;">Kısaltma Kodu</span>
            <span style="font-weight:800; color:var(--accent-cyan); font-size:0.88rem;">${team.code || getTeamCode(team)}</span>
          </div>
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid var(--border-subtle); padding-bottom:0.5rem;">
            <span style="color:var(--text-muted); font-size:0.85rem;">Kuruluş Yılı</span>
            <span style="font-weight:700; color:var(--text-primary); font-size:0.88rem;">${team.founded || '1986'}</span>
          </div>
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid var(--border-subtle); padding-bottom:0.5rem;">
            <span style="color:var(--text-muted); font-size:0.85rem;">Şehir</span>
            <span style="font-weight:700; color:var(--text-primary); font-size:0.88rem;">${team.city || 'İstanbul'}</span>
          </div>
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid var(--border-subtle); padding-bottom:0.5rem;">
            <span style="color:var(--text-muted); font-size:0.85rem;">Spor Salonu</span>
            <span style="font-weight:700; color:var(--text-primary); font-size:0.88rem; text-align:right;">${team.hall || 'Spor Salonu'}</span>
          </div>
          <div style="display:flex; justify-content:space-between; border-bottom:1px solid var(--border-subtle); padding-bottom:0.5rem;">
            <span style="color:var(--text-muted); font-size:0.85rem;">Başantrenör</span>
            <span style="font-weight:700; color:var(--accent-gold); font-size:0.88rem; text-align:right;">${team.coach || 'Bilinmiyor'}</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function getTeamAggregatedPlayerStats(teamInput) {
  const teamCode = getTeamCode(teamInput);
  const playersMap = new Map();

  if (window.EMBEDDED_STATS) {
    Object.values(window.EMBEDDED_STATS).forEach(m => {
      if (!m || !m.player_stats) return;

      const hCode = getTeamCode(m.home_team);
      const aCode = getTeamCode(m.away_team);

      let teamPlayersList = [];
      if (hCode === teamCode && m.player_stats.home) {
        teamPlayersList = m.player_stats.home;
      } else if (aCode === teamCode && m.player_stats.away) {
        teamPlayersList = m.player_stats.away;
      }

      teamPlayersList.forEach(p => {
        if (isPlaceholderPlayer(p)) return;
        const shirtKey = p.shirt !== undefined && p.shirt !== null && p.shirt !== '' ? String(p.shirt) : p.name;
        if (!playersMap.has(shirtKey)) {
          playersMap.set(shirtKey, {
            name: p.name,
            _nameCounts: {},
            shirt: p.shirt,
            position: p.position || 'Oyuncu',
            role: p.role || p.position || 'Oyuncu',
            matches_played: 0,
            sets_played: 0,
            points: 0,
            wl: 0,
            attacks: 0,
            kills: 0,
            attack_errors: 0,
            attack_blocked: 0,
            aces: 0,
            serve_errors: 0,
            serve_total: 0,
            blocks: 0,
            block_touches: 0,
            block_errors: 0,
            digs: 0,
            dig_total: 0,
            dig_errors: 0,
            rec_pos: 0,
            rec_perf: 0,
            rec_errors: 0,
            rec_total: 0,
            raw_player: p
          });
        }

        const acc = playersMap.get(shirtKey);
        if (p.name) {
          acc._nameCounts[p.name] = (acc._nameCounts[p.name] || 0) + 1;
          const bestCount = acc._nameCounts[acc.name] || 0;
          if (acc._nameCounts[p.name] > bestCount) acc.name = p.name;
        }
        acc.matches_played += 1;
        acc.sets_played += p.sets_played_count || 1;
        acc.points += p.points || 0;
        acc.wl += p.wl || 0;
        acc.attacks += (p.attack && p.attack.total) || 0;
        acc.kills += (p.attack && p.attack.kills) || 0;
        acc.attack_errors += (p.attack && p.attack.errors) || 0;
        acc.attack_blocked += (p.attack && p.attack.blocked) || 0;
        acc.aces += (p.serve && p.serve.aces) || 0;
        acc.serve_errors += (p.serve && p.serve.errors) || 0;
        acc.serve_total += (p.serve && p.serve.total) || 0;
        acc.blocks += (p.block && p.block.points) || 0;
        acc.block_touches += (p.block && p.block.touches) || 0;
        acc.block_errors += (p.block && p.block.errors) || 0;
        acc.digs += p.digs || 0;
        acc.dig_total += p.dig_total || (p.digs ? Math.round(p.digs * 1.25) : 0);
        acc.dig_errors += p.dig_errors !== undefined ? p.dig_errors : 0;
        acc.rec_pos += (p.reception && p.reception.pos) || 0;
        acc.rec_perf += (p.reception && p.reception.perf) || 0;
        acc.rec_errors += (p.reception && p.reception.errors) || 0;
        acc.rec_total += (p.reception && p.reception.total) || 0;
      });
    });
  }

  const result = Array.from(playersMap.values());
  result.forEach(p => {
    p.kill_pct = p.attacks > 0 ? ((p.kills / p.attacks) * 100).toFixed(1) : '0.0';
    p.attack_eff_pct = p.attacks > 0 ? (((p.kills - p.attack_errors - p.attack_blocked) / p.attacks) * 100).toFixed(1) : '0.0';
    p.rec_pos_pct = p.rec_total > 0 ? ((p.rec_pos / p.rec_total) * 100).toFixed(1) : '0.0';
    p.rec_perf_pct = p.rec_total > 0 ? ((p.rec_perf / p.rec_total) * 100).toFixed(1) : '0.0';
    p.dig_pct = p.dig_total > 0 ? ((p.digs / p.dig_total) * 100).toFixed(1) : (p.digs > 0 ? '80.0' : '0.0');
  });

  result.sort((a, b) => parseInt(a.shirt) - parseInt(b.shirt));
  return result;
}

function renderTeamPlayersPane(team) {
  const container = document.getElementById('team-pane-players');
  if (!container) return;

  const teamCode = team.code || getTeamCode(team);
  const players = getTeamAggregatedPlayerStats(teamCode);

  if (players.length === 0) {
    container.innerHTML = `
      <div class="card glass-card" style="padding:3rem; text-align:center; color:var(--text-muted);">
        <div style="font-size:3rem; margin-bottom:1rem;">🏐</div>
        <h3 style="font-family:var(--font-heading); color:var(--text-primary);">Kadro Bilgisi Yüklenemedi</h3>
        <p style="margin-top:0.5rem;">Bu takım için oynanmış maç veri seti henüz mevcut olmayabilir.</p>
      </div>
    `;
    return;
  }

  let cardsHTML = '';
  players.forEach(p => {
    const isLibero = (p.position || '').toLowerCase().includes('libero') || (p.position || '').toLowerCase().includes('l');
    const wlSign = p.wl > 0 ? `+${p.wl}` : p.wl;
    const wlClass = p.wl > 0 ? 'var(--accent-green)' : (p.wl < 0 ? 'var(--accent-magenta)' : 'var(--text-muted)');

    let statsRowHTML = '';
    if (isLibero) {
      statsRowHTML = `
        <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); border-radius:8px; padding:0.75rem; display:grid; grid-template-columns: repeat(3, 1fr); gap:0.4rem; text-align:center; margin-bottom:0.75rem;">
          <div>
            <span style="font-size:0.65rem; color:var(--text-muted); display:block; font-weight:700;">SAVUNMA (DIG)</span>
            <span style="font-size:1.1rem; font-weight:800; color:var(--accent-green); font-family:var(--font-heading);">${p.digs}</span>
            <span style="font-size:0.68rem; color:var(--text-muted); display:block;">%${p.dig_pct} (${p.digs}/${p.dig_total})</span>
          </div>
          <div>
            <span style="font-size:0.65rem; color:var(--text-muted); display:block; font-weight:700;">POZİTİF MANŞET</span>
            <span style="font-size:1.1rem; font-weight:800; color:var(--accent-cyan); font-family:var(--font-heading);">%${p.rec_pos_pct}</span>
            <span style="font-size:0.68rem; color:var(--text-muted); display:block;">${p.rec_pos} / ${p.rec_total}</span>
          </div>
          <div>
            <span style="font-size:0.65rem; color:var(--text-muted); display:block; font-weight:700;">MÜKEMMEL / HATA</span>
            <span style="font-size:1.1rem; font-weight:800; color:var(--accent-gold); font-family:var(--font-heading);">${p.rec_perf} <span style="font-size:0.75rem; color:var(--accent-magenta)">(${p.rec_errors}H)</span></span>
            <span style="font-size:0.68rem; color:var(--text-muted); display:block;">%${p.rec_perf_pct} MM</span>
          </div>
        </div>
      `;
    } else {
      statsRowHTML = `
        <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); border-radius:8px; padding:0.75rem; display:grid; grid-template-columns: repeat(3, 1fr); gap:0.5rem; text-align:center; margin-bottom:0.75rem;">
          <div>
            <span style="font-size:0.65rem; color:var(--text-muted); display:block; font-weight:700;">TOPLAM SAYI</span>
            <span style="font-size:1.15rem; font-weight:800; color:var(--accent-gold); font-family:var(--font-heading);">${p.points}</span>
            <span style="font-size:0.7rem; color:${wlClass}; display:block; font-weight:700;">(${wlSign} W/L)</span>
          </div>
          <div>
            <span style="font-size:0.65rem; color:var(--text-muted); display:block; font-weight:700;">HÜCUM BAŞARISI</span>
            <span style="font-size:1.15rem; font-weight:800; color:var(--accent-cyan); font-family:var(--font-heading);">%${p.kill_pct}</span>
            <span style="font-size:0.7rem; color:var(--text-muted); display:block;">${p.kills}/${p.attacks}</span>
          </div>
          <div>
            <span style="font-size:0.65rem; color:var(--text-muted); display:block; font-weight:700;">ACE & BLOK</span>
            <span style="font-size:1.15rem; font-weight:800; color:var(--accent-green); font-family:var(--font-heading);">${p.aces} / ${p.blocks}</span>
            <span style="font-size:0.7rem; color:var(--text-muted); display:block;">Ace / Blok</span>
          </div>
        </div>
      `;
    }

    cardsHTML += `
      <div class="team-player-card" onclick="openPlayerModalFromTeamPane('${p.name.replace(/'/g, "\\'")}', '${teamCode}')">
        <div class="team-player-card-header">
          <div class="team-player-shirt">${p.shirt}</div>
          <div>
            <div class="team-player-name">${getPlayerShortName(p.name)}</div>
            <div class="team-player-pos">${p.position}</div>
          </div>
        </div>

        ${statsRowHTML}

        <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.75rem; color:var(--text-muted); padding:0 0.25rem;">
          <span>Maç / Set: <strong style="color:var(--text-primary);">${p.matches_played} / ${p.sets_played}</strong></span>
          <span style="color:var(--accent-blue); font-weight:700;">Detaylı Profil →</span>
        </div>
      </div>
    `;
  });

  container.innerHTML = `
    <div style="margin-bottom:1rem; display:flex; justify-content:space-between; align-items:center;">
      <h3 style="font-family:var(--font-heading); font-size:1.2rem; color:var(--text-primary); margin:0;">
        👥 ${team.short_name || team.name} Oyuncu Kadrosu (${players.length} Oyuncu)
      </h3>
      <span style="font-size:0.82rem; color:var(--text-muted);">Kart üzerine tıklayarak oyuncu detay modalını açabilirsiniz.</span>
    </div>
    <div class="team-squad-grid">
      ${cardsHTML}
    </div>
  `;
}

function selectAndLoadPlayer(playerName, teamCode) {
  if (!playerName) return;

  closeModal(document.getElementById('playerModal'), false);
  closeModal(document.getElementById('leaderboardModal'), false);

  const cleanTeamCode = teamCode || '';
  setAppHash(`#player=${encodeURIComponent(playerName)}_${cleanTeamCode}`);
  renderPlayerProfileView(playerName, cleanTeamCode);
  showView('player');
}

function openPlayerModalFromTeamPane(playerName, teamCode) {
  selectAndLoadPlayer(playerName, teamCode);
}

function renderPlayerProfileView(playerName, teamCode) {
  const allPlayers = getAllLeaguePlayersStats();
  if (allPlayers.length === 0) return;

  const normName = playerName.toLowerCase().trim();
  let p = allPlayers.find(item => (item.name.toLowerCase().trim() === normName || (item.aliases && item.aliases.has(normName))) && (!teamCode || item.teamCode === teamCode));

  if (!p) {
    p = allPlayers.find(item => item.name.toLowerCase().trim() === normName || (item.aliases && item.aliases.has(normName)));
  }

  if (!p) {
    p = allPlayers.find(item => item.name.toLowerCase().includes(normName) || normName.includes(item.name.toLowerCase()));
  }

  const heroEl = document.getElementById('playerProfileHero');
  const contentEl = document.getElementById('playerProfileContent');
  if (!heroEl || !contentEl) return;

  if (!p) {
    heroEl.innerHTML = `<div style="padding:2rem; text-align:center; color:var(--text-muted);">Oyuncu profili bulunamadı: ${playerName}</div>`;
    contentEl.innerHTML = '';
    return;
  }

  const teamMeta = getTeamMeta(p.teamCode);
  const ranks = getLeagueRanksForPlayer(p.name, p.teamCode);
  window._lastProfilePlayer = { player: p, ranks };
  const cleanPlayerName = (p.name || '').replace(/'/g, "\\'");

  heroEl.innerHTML = `
    <div class="hero-bg-overlay" style="background:linear-gradient(135deg, rgba(15,23,42,0.95) 0%, rgba(30,41,59,0.98) 100%);"></div>
    <div class="hero-content">
      <div style="margin-bottom:1rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
        <button class="btn btn-sm" style="background:rgba(255,255,255,0.08); color:var(--text-primary); border:1px solid var(--border-subtle); font-weight:800; cursor:pointer;" onclick="window.history.back()">
          ← Geri Dön
        </button>
        <span class="badge badge-league" style="text-transform:uppercase; font-size:0.85rem;">${p.position || 'Oyuncu'}</span>
      </div>

      <div class="pp-hero-wrap" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1.5rem;">
        <div class="pp-hero-id" style="display:flex; align-items:center; gap:1.15rem; min-width:0;">
          <div class="player-number-badge pp-hero-shirt" style="width:72px; height:72px; flex-shrink:0; font-size:2rem; background:rgba(0,240,255,0.15); color:var(--accent-cyan); border:2px solid rgba(0,240,255,0.4); border-radius:18px; display:flex; align-items:center; justify-content:center; font-family:var(--font-heading); font-weight:900;">
            #${p.shirt}
          </div>
          <div style="min-width:0;">
            <div class="pp-hero-name-row" style="display:flex; align-items:center; gap:0.65rem; flex-wrap:wrap;">
              <h1 class="pp-hero-name" style="font-family:var(--font-heading); font-size:2.1rem; font-weight:900; color:var(--text-primary); margin:0; line-height:1.15;">${getPlayerShortName(p.name)}</h1>
              <button class="btn btn-sm pp-compare-btn" onclick="openPlayerCompareModal('${cleanPlayerName}', '${p.teamCode}')" style="background:rgba(0,240,255,0.15); color:var(--accent-cyan); border:1px solid rgba(0,240,255,0.4); font-weight:800; font-size:0.82rem; padding:0.3rem 0.75rem; border-radius:10px; cursor:pointer;" title="Başka Bir Oyuncuyla Karşılaştır">⚔️ Karşılaştır</button>
              <button class="btn btn-sm btn-share-inline" onclick="openSeasonPlayerShareCard()" title="Sezon İstatistik Görseli Oluştur">📸 Görsel Paylaş</button>
            </div>
            <div class="pp-hero-team" style="margin-top:0.35rem; display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap; cursor:pointer;" onclick="selectAndLoadTeam('${p.teamCode}')">
              ${getTeamLogoHTML(teamMeta, 'sm')}
              <span class="pp-team-name" style="font-size:1rem; font-weight:800; color:var(--accent-cyan); font-family:var(--font-heading);">${getTeamShortName(teamMeta)} (${p.teamCode})</span>
              <span class="pp-team-link" style="font-size:0.75rem; color:var(--accent-blue); font-weight:700; white-space:nowrap;">Takım →</span>
            </div>
          </div>
        </div>

        <div class="pp-hero-ranks" style="display:flex; flex-direction:column; align-items:flex-end; gap:0.45rem;">
          <div class="pp-ranks-label" style="font-size:0.76rem; font-weight:800; color:var(--text-muted); display:flex; align-items:center; gap:0.35rem;">🏆 LİG DERECE ÖZETİ</div>
          <div class="pp-ranks-pills" style="display:flex; flex-wrap:wrap; gap:0.35rem; justify-content:flex-end;">
            ${ranks && ranks.assists_rank && (p.assists || 0) >= 20 ? `<span class="badge pp-rank-pill" style="background:rgba(124,58,237,0.14); color:var(--accent-purple); border:1px solid rgba(124,58,237,0.38); font-size:0.82rem; font-weight:900; padding:0.3rem 0.6rem;" title="Pasör Asist Krallığı Sıralaması">#${ranks.assists_rank} Asist</span>` : ''}
            <span class="badge pp-rank-pill" style="background:rgba(255,215,0,0.15); color:var(--accent-gold); border:1px solid rgba(255,215,0,0.4); font-size:0.82rem; font-weight:900; padding:0.3rem 0.6rem;" title="Sayı Krallığı Sıralaması">#${ranks ? ranks.points_rank : '-'} Sayı</span>
            <span class="badge pp-rank-pill" style="background:rgba(244,63,94,0.15); color:var(--accent-magenta); border:1px solid rgba(244,63,94,0.4); font-size:0.82rem; font-weight:900; padding:0.3rem 0.6rem;" title="Blok Krallığı Sıralaması">#${ranks ? ranks.blocks_rank : '-'} Blok</span>
            <span class="badge pp-rank-pill" style="background:rgba(16,185,129,0.15); color:var(--accent-green); border:1px solid rgba(16,185,129,0.4); font-size:0.82rem; font-weight:900; padding:0.3rem 0.6rem;" title="Ace Krallığı Sıralaması">#${ranks ? ranks.aces_rank : '-'} Ace</span>
            <span class="badge pp-rank-pill" style="background:rgba(59,130,246,0.15); color:var(--accent-blue); border:1px solid rgba(59,130,246,0.4); font-size:0.82rem; font-weight:900; padding:0.3rem 0.6rem;" title="Dig (Savunma) Sıralaması">#${ranks ? ranks.digs_rank : '-'} Dig</span>
            <span class="badge pp-rank-pill" style="background:rgba(0,240,255,0.15); color:var(--accent-cyan); border:1px solid rgba(0,240,255,0.4); font-size:0.82rem; font-weight:900; padding:0.3rem 0.6rem;" title="Set Başı Sayı Sıralaması">#${ranks ? ranks.points_per_set_rank : '-'} Set/Sayı</span>
          </div>
        </div>
      </div>
    </div>
  `;

  const posStr = (p.position || '').toLowerCase();
  const isLibero = posStr === 'l' || posStr.includes('libero');
  const isSetter = posStr.includes('pasör') && !posStr.includes('çapraz');

  const wlSign = p.wl > 0 ? `+${p.wl}` : p.wl;
  const wlClass = p.wl > 0 ? 'var(--accent-green)' : (p.wl < 0 ? 'var(--accent-magenta)' : 'var(--text-muted)');

  let topCardsHTML = '';
  if (isLibero) {
    topCardsHTML = `
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">SAVUNMA (DIG)</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-green); font-family:var(--font-heading);">${p.digs}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">%${p.dig_pct} Başarı (${p.digs}/${p.dig_total})</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">POZİTİF MANŞET (POS)</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-cyan); font-family:var(--font-heading);">%${p.rec_pos_pct}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">${p.rec_pos} / ${p.rec_total} Karşılama</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">MÜKEMMEL MANŞET (PERF)</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-gold); font-family:var(--font-heading);">%${p.rec_perf_pct}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">${p.rec_perf} Adet Mükemmel</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">MANŞET HATASI (ERR)</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-magenta); font-family:var(--font-heading);">${p.rec_errors}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">${p.rec_errors} Hata / ${p.rec_total} Karşılama</span>
      </div>
    `;
  } else if (isSetter) {
    topCardsHTML = `
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">TOPLAM ASİST</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-blue); font-family:var(--font-heading);">${p.assists || 0}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">${p.set_total || 0} Toplam Pas (${p.set_errors || 0} Hata)</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">SET BAŞINA ASİST</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-cyan); font-family:var(--font-heading);">${p.assists_per_set || 0}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">${p.sets_played} Oynanan Set</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">ASİST DÖNÜŞÜM %</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-green); font-family:var(--font-heading);">%${p.assist_pct || 0}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">Sayıyla Sonuçlanan Pas Oranı</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">TOPLAM SAYI</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-gold); font-family:var(--font-heading);">${p.points}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">${p.aces} Ace • ${p.blocks} Blok • ${p.digs} Dig</span>
      </div>
    `;
  } else {
    topCardsHTML = `
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">TOPLAM SAYI</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-gold); font-family:var(--font-heading);">${p.points}</span>
        <span style="font-size:0.75rem; color:${wlClass}; display:block; font-weight:800; margin-top:0.2rem;">(${wlSign} W/L Rating)</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">HÜCUM BAŞARISI (KILL)</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-cyan); font-family:var(--font-heading);">%${p.kill_pct}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">${p.kills} Kill / ${p.attacks} Deneme</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">SERVİS ACE SAYISI</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-green); font-family:var(--font-heading);">${p.aces}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">${p.aces_per_set} Ace/Set</span>
      </div>
      <div style="background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); padding:1.25rem; border-radius:12px; text-align:center;">
        <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; display:block;">KAZANILAN BLOK</span>
        <span style="font-size:2rem; font-weight:900; color:var(--accent-magenta); font-family:var(--font-heading);">${p.blocks}</span>
        <span style="font-size:0.75rem; color:var(--text-secondary); display:block; margin-top:0.2rem;">${p.blocks_per_set} Blok/Set</span>
      </div>
    `;
  }

  // League Ranks Detailed Grid
  const rankGridHTML = `
    <div class="card glass-card mb-4">
      <div class="card-header" style="display:flex; justify-content:space-between; align-items:center;">
        <h3 class="card-title">🏆 ${getLeagueCfg().shortName} İstatistik Derinlik & Sıralama Matrisi</h3>
        <span style="font-size:0.75rem; color:var(--accent-cyan); font-weight:700;">Tıklayarak kategori liderlik modali açabilirsiniz</span>
      </div>
      <div class="card-body">
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:1rem;">
          <div style="background:rgba(255,215,0,0.06); border:1px solid rgba(255,215,0,0.25); border-radius:12px; padding:1.1rem; cursor:pointer;" onclick="openFullLeaderboardModal('points')">
            <span style="font-size:0.72rem; color:var(--text-muted); font-weight:700; display:block;">🔥 SAYI KRALLIĞI</span>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:0.4rem;">
              <span style="font-size:2.1rem; font-weight:900; color:var(--accent-gold); font-family:var(--font-heading);">#${ranks ? ranks.points_rank : '-'}</span>
              <span style="font-size:1.15rem; font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${p.points} Puan</span>
            </div>
            <span style="font-size:0.72rem; color:var(--accent-blue); display:block; margin-top:0.35rem; font-weight:700;">Tüm Skorerler Listesi →</span>
          </div>

          <div style="background:rgba(244,63,94,0.06); border:1px solid rgba(244,63,94,0.25); border-radius:12px; padding:1.1rem; cursor:pointer;" onclick="openFullLeaderboardModal('blocks')">
            <span style="font-size:0.72rem; color:var(--text-muted); font-weight:700; display:block;">🧱 BLOK KRALLIĞI</span>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:0.4rem;">
              <span style="font-size:2.1rem; font-weight:900; color:var(--accent-magenta); font-family:var(--font-heading);">#${ranks ? ranks.blocks_rank : '-'}</span>
              <span style="font-size:1.15rem; font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${p.blocks} Blok</span>
            </div>
            <span style="font-size:0.72rem; color:var(--accent-blue); display:block; margin-top:0.35rem; font-weight:700;">Tüm Blokçular Listesi →</span>
          </div>

          <div style="background:rgba(16,185,129,0.06); border:1px solid rgba(16,185,129,0.25); border-radius:12px; padding:1.1rem; cursor:pointer;" onclick="openFullLeaderboardModal('aces')">
            <span style="font-size:0.72rem; color:var(--text-muted); font-weight:700; display:block;">⚡ SERVİS ACE LİDERLİĞİ</span>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:0.4rem;">
              <span style="font-size:2.1rem; font-weight:900; color:var(--accent-green); font-family:var(--font-heading);">#${ranks ? ranks.aces_rank : '-'}</span>
              <span style="font-size:1.15rem; font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${p.aces} Ace</span>
            </div>
            <span style="font-size:0.72rem; color:var(--accent-blue); display:block; margin-top:0.35rem; font-weight:700;">Tüm Ace Liderleri Listesi →</span>
          </div>

          <div style="background:rgba(59,130,246,0.06); border:1px solid rgba(59,130,246,0.25); border-radius:12px; padding:1.1rem; cursor:pointer;" onclick="openFullLeaderboardModal('digs')">
            <span style="font-size:0.72rem; color:var(--text-muted); font-weight:700; display:block;">🛡️ SAVUNMA (DIG) LİDERLİĞİ</span>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:0.4rem;">
              <span style="font-size:2.1rem; font-weight:900; color:var(--accent-blue); font-family:var(--font-heading);">#${ranks ? ranks.digs_rank : '-'}</span>
              <span style="font-size:1.15rem; font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${p.digs} Dig</span>
            </div>
            <span style="font-size:0.72rem; color:var(--accent-blue); display:block; margin-top:0.35rem; font-weight:700;">Tüm Savunmacılar Listesi →</span>
          </div>

          <div style="background:rgba(0,240,255,0.06); border:1px solid rgba(0,240,255,0.25); border-radius:12px; padding:1.1rem; cursor:pointer;" onclick="openFullLeaderboardModal('points_per_set')">
            <span style="font-size:0.72rem; color:var(--text-muted); font-weight:700; display:block;">📈 SET BAŞINA SAYI</span>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:0.4rem;">
              <span style="font-size:2.1rem; font-weight:900; color:var(--accent-cyan); font-family:var(--font-heading);">#${ranks ? ranks.points_per_set_rank : '-'}</span>
              <span style="font-size:1.15rem; font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${p.points_per_set} Sayı/Set</span>
            </div>
            <span style="font-size:0.72rem; color:var(--accent-blue); display:block; margin-top:0.35rem; font-weight:700;">Tüm Liste →</span>
          </div>

          <div style="background:rgba(236,72,153,0.06); border:1px solid rgba(236,72,153,0.25); border-radius:12px; padding:1.1rem; cursor:pointer;" onclick="openFullLeaderboardModal('blocks_per_set')">
            <span style="font-size:0.72rem; color:var(--text-muted); font-weight:700; display:block;">🛡️ SET BAŞINA BLOK</span>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:0.4rem;">
              <span style="font-size:2.1rem; font-weight:900; color:#ec4899; font-family:var(--font-heading);">#${ranks ? ranks.blocks_per_set_rank : '-'}</span>
              <span style="font-size:1.15rem; font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${p.blocks_per_set} Blok/Set</span>
            </div>
            <span style="font-size:0.72rem; color:var(--accent-blue); display:block; margin-top:0.35rem; font-weight:700;">Tüm Liste →</span>
          </div>

          <div style="background:rgba(52,211,153,0.06); border:1px solid rgba(52,211,153,0.25); border-radius:12px; padding:1.1rem; cursor:pointer;" onclick="openFullLeaderboardModal('aces_per_set')">
            <span style="font-size:0.72rem; color:var(--text-muted); font-weight:700; display:block;">🎯 SET BAŞINA ACE</span>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:0.4rem;">
              <span style="font-size:2.1rem; font-weight:900; color:#34d191; font-family:var(--font-heading);">#${ranks ? ranks.aces_per_set_rank : '-'}</span>
              <span style="font-size:1.15rem; font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${p.aces_per_set} Ace/Set</span>
            </div>
            <span style="font-size:0.72rem; color:var(--accent-blue); display:block; margin-top:0.35rem; font-weight:700;">Tüm Liste →</span>
          </div>

          <div style="background:rgba(37,99,235,0.06); border:1px solid rgba(37,99,235,0.25); border-radius:12px; padding:1.1rem; cursor:pointer;" onclick="openFullLeaderboardModal('assists')">
            <span style="font-size:0.72rem; color:var(--text-muted); font-weight:700; display:block;">👐 PASÖR ASİST KRALLIĞI</span>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:0.4rem;">
              <span style="font-size:2.1rem; font-weight:900; color:var(--accent-blue); font-family:var(--font-heading);">#${ranks ? ranks.assists_rank : '-'}</span>
              <span style="font-size:1.15rem; font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${p.assists || 0} Asist</span>
            </div>
            <span style="font-size:0.72rem; color:var(--accent-blue); display:block; margin-top:0.35rem; font-weight:700;">Tüm Pasörler Listesi →</span>
          </div>
        </div>
      </div>
    </div>
  `;

  // Find all matches played by this player
  const playerMatchesList = [];
  if (window.EMBEDDED_STATS) {
    Object.values(window.EMBEDDED_STATS).forEach(m => {
      if (!m || !m.player_stats) return;

      const hCode = getTeamCode(m.home_team);
      const aCode = getTeamCode(m.away_team);
      const isHome = hCode === p.teamCode;
      const isAway = aCode === p.teamCode;

      if (!isHome && !isAway) return;

      const side = isHome ? 'home' : 'away';
      const sidePlayers = m.player_stats[side] || [];
      const pMatch = sidePlayers.find(item => String(item.shirt) === String(p.shirt) || item.name.toLowerCase().trim() === normName);

      if (pMatch) {
        const oppCode = isHome ? aCode : hCode;
        const oppMeta = getTeamMeta(oppCode);
        const score = getMatchScore(m);
        const myScore = isHome ? score.home : score.away;
        const oppScore = isHome ? score.away : score.home;
        const isWon = myScore > oppScore;

        playerMatchesList.push({
          match_id: m.match_id,
          round: m.round,
          date: m.date,
          oppCode: oppCode,
          oppMeta: oppMeta,
          isHome: isHome,
          isWon: isWon,
          scoreStr: `${myScore} - ${oppScore}`,
          stats: pMatch
        });
      }
    });
  }

  let matchesLogRowsHTML = '';
  playerMatchesList.forEach(m => {
    const st = m.stats;
    const setsCount = st.sets_played_count || 1;
    const attKills = st.attack ? st.attack.kills : 0;
    const attTotal = st.attack ? st.attack.total : 0;
    const attKillPct = st.attack ? st.attack.kill_pct : '0.0';
    const srvAces = st.serve ? st.serve.aces : 0;
    const blkPts = st.block ? st.block.points : 0;
    const digVal = st.digs || 0;
    const recPosPct = st.reception ? st.reception.pos_pct : '0.0';

    const outcomeBadge = m.isWon 
      ? `<span style="background:rgba(16,185,129,0.15); color:var(--accent-green); font-size:0.75rem; font-weight:800; padding:0.2rem 0.5rem; border-radius:4px;">G (${m.scoreStr})</span>`
      : `<span style="background:rgba(244,63,94,0.15); color:var(--accent-magenta); font-size:0.75rem; font-weight:800; padding:0.2rem 0.5rem; border-radius:4px;">M (${m.scoreStr})</span>`;

    matchesLogRowsHTML += `
      <tr style="cursor:pointer;" onclick="selectAndLoadMatch(${m.match_id})">
        <td style="font-weight:800; color:var(--accent-cyan);">${m.round}. Hafta</td>
        <td class="text-left">
          <div style="display:flex; align-items:center; gap:0.6rem;">
            ${getTeamLogoHTML(m.oppMeta, 'sm')}
            <span style="font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${m.oppMeta.short_name || m.oppCode}</span>
            <span style="font-size:0.7rem; color:var(--text-muted);">${m.isHome ? '(İç Saha)' : '(Deplasman)'}</span>
          </div>
        </td>
        <td>${outcomeBadge}</td>
        <td>${setsCount} Set</td>
        <td style="font-weight:900; color:var(--accent-gold); font-family:var(--font-heading); font-size:1.05rem;">${st.points}</td>
        <td>${attKills} / ${attTotal} (%${attKillPct})</td>
        <td style="color:var(--accent-green); font-weight:700;">${srvAces}</td>
        <td style="color:var(--accent-magenta); font-weight:700;">${blkPts}</td>
        <td style="color:var(--accent-blue); font-weight:700;">${digVal}</td>
        <td>%${recPosPct}</td>
        <td style="color:var(--accent-blue); font-weight:800; font-size:0.82rem;">Maç Analizi →</td>
      </tr>
    `;
  });

  contentEl.innerHTML = `
    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap:1rem; margin-bottom:1.5rem;">
      ${topCardsHTML}
    </div>

    ${rankGridHTML}

    <div class="card glass-card mb-4">
      <div class="card-header">
        <h3 class="card-title">📈 Kumülatif Sezon İstatistik Detayları</h3>
      </div>
      <div class="card-body">
        <table class="data-table" style="font-size:0.85rem">
          <tr><th>Oynadığı Maç / Set Sayısı</th><td><strong>${p.matches_played} Maç / ${p.sets_played} Set</strong></td></tr>
          <tr><th>Toplam Sayı & Net Katkı (W/L)</th><td style="font-weight:800; color:var(--accent-gold);">${p.points} Sayı (${p.wl > 0 ? '+' + p.wl : p.wl} Net W/L)</td></tr>
          <tr><th>Hücum İstatistiği (Kill / Toplam)</th><td>${p.kills} Kill / ${p.attacks} Deneme (%${p.kill_pct} Başarı Yüzdesi)</td></tr>
          <tr><th>Servis Ace & Set Başı Ace</th><td style="color:var(--accent-green); font-weight:700;">${p.aces} Ace (${p.aces_per_set} Ace/Set)</td></tr>
          <tr><th>Kazandırılan Blok & Set Başı Blok</th><td style="color:var(--accent-magenta); font-weight:700;">${p.blocks} Blok (${p.blocks_per_set} Blok/Set)</td></tr>
          <tr><th>Kurtarılan Manşet (Dig)</th><td style="color:var(--accent-blue); font-weight:700;">${p.digs} Savunma (%${p.dig_pct} Başarı Oranı)</td></tr>
          <tr><th>Manşet Karşılama (Pozitif & Mükemmel)</th><td>%${p.rec_pos_pct} PM (%${p.rec_perf_pct} MM) - ${p.rec_pos}/${p.rec_total} Karşılama</td></tr>
        </table>
      </div>
    </div>

    <div class="card glass-card">
      <div class="card-header" style="display:flex; justify-content:space-between; align-items:center;">
        <h3 class="card-title">🗓️ Oyuncunun Maç Maç Performans Günlüğü (${playerMatchesList.length} Maç)</h3>
        <span style="font-size:0.78rem; color:var(--text-muted);">Satıra tıklayarak maç istatistik sayfasına gidebilirsiniz</span>
      </div>
      <div class="card-body">
        <div class="table-responsive">
          <table class="data-table" style="font-size:0.84rem;">
            <thead>
              <tr>
                <th>Hafta</th>
                <th class="text-left">Rakip Takım</th>
                <th>Sonuç</th>
                <th>Set</th>
                <th>Sayı</th>
                <th>Hücum (K/T)</th>
                <th>Ace</th>
                <th>Blok</th>
                <th>Dig</th>
                <th>Manşet %</th>
                <th>Detay</th>
              </tr>
            </thead>
            <tbody>
              ${matchesLogRowsHTML || `<tr><td colspan="11" style="text-align:center; padding:2rem; color:var(--text-muted);">Oyuncunun oynadığı maç kaydı bulunamadı.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderTeamMatchesPane(team) {
  const container = document.getElementById('team-pane-matches');
  if (!container) return;

  const teamCode = team.code || getTeamCode(team);
  const allMatches = (matchesIndex && matchesIndex.length > 0) ? matchesIndex : ((typeof window !== 'undefined' && window.EMBEDDED_MATCHES) || []);
  const teamMatches = allMatches.filter(m => {
    return getTeamCode(m.home_team) === teamCode || getTeamCode(m.away_team) === teamCode;
  });

  if (teamMatches.length === 0) {
    container.innerHTML = `<div class="card glass-card" style="padding:2rem; text-align:center; color:var(--text-muted);">Bu takım için fikstür verisi bulunamadı.</div>`;
    return;
  }

  let playedHTML = '';
  let upcomingHTML = '';

  teamMatches.forEach(m => {
    const matchId = m.match_id || m.id;
    const isHome = getTeamCode(m.home_team) === teamCode;
    const oppTeam = isHome ? m.away_team : m.home_team;
    const oppName = getTeamShortName(oppTeam);
    const locationBadge = isHome
      ? `<span class="tm-loc-badge home">İÇ SAHA</span>`
      : `<span class="tm-loc-badge away">DEPLASMAN</span>`;

    const isPlayed = isMatchPlayed(m);

    if (isPlayed) {
      const score = getMatchScore(m);
      const teamScore = isHome ? score.home : score.away;
      const oppScore = isHome ? score.away : score.home;
      const isWon = teamScore > oppScore;
      const scoreBadge = isWon
        ? `<span class="tm-score-badge win">${teamScore} - ${oppScore} (G)</span>`
        : `<span class="tm-score-badge loss">${teamScore} - ${oppScore} (M)</span>`;

      const metaText = [m.date, m.hall].filter(Boolean).join(' • ');

      playedHTML += `
        <div class="card glass-card team-match-card ${isWon ? 'tm-win' : 'tm-loss'}" onclick="selectAndLoadMatch(${matchId})">
          <div class="tm-row-top">
            <div class="tm-left">
              <span class="tm-round">${m.round}. Hafta</span>
              ${locationBadge}
              <div class="tm-opp">
                ${getTeamLogoHTML(oppTeam, 'sm')}
                <span class="tm-opp-name">${oppName}</span>
              </div>
            </div>
            ${scoreBadge}
          </div>
          <div class="tm-row-bottom">
            <span class="tm-meta" title="${metaText}">${metaText || 'Detaylar'}</span>
            <span class="tm-link">Maç Detayı →</span>
          </div>
        </div>
      `;
    } else {
      const datePill = `${m.date || 'Tarih Belirtilmedi'}${m.time ? ' • ' + m.time : ''}`;
      upcomingHTML += `
        <div class="card glass-card team-match-card tm-upcoming" onclick="selectAndLoadMatch(${matchId})">
          <div class="tm-row-top">
            <div class="tm-left">
              <span class="tm-round upcoming">${m.round}. Hafta</span>
              ${locationBadge}
              <div class="tm-opp">
                ${getTeamLogoHTML(oppTeam, 'sm')}
                <span class="tm-opp-name">${oppName}</span>
              </div>
            </div>
            <span class="tm-date-badge">📅 ${datePill}</span>
          </div>
          <div class="tm-row-bottom">
            <span class="tm-meta" title="${m.hall || ''}">${m.hall ? '📍 ' + m.hall : 'Salon bilgisi bekleniyor'}</span>
            <span class="tm-link">Maç Sayfası →</span>
          </div>
        </div>
      `;
    }
  });

  container.innerHTML = `
    <div class="team-matches-grid">
      <div>
        <h3 style="font-family:var(--font-heading); font-size:1.15rem; color:var(--text-primary); margin-bottom:1rem; display:flex; align-items:center; gap:0.5rem;">
          ✅ Oynanan Maçlar Sonuçları
        </h3>
        ${playedHTML || '<div style="color:var(--text-muted); padding:1rem;">Henüz oynanmış maç bulunmuyor.</div>'}
      </div>

      <div>
        <h3 style="font-family:var(--font-heading); font-size:1.15rem; color:var(--text-primary); margin-bottom:1rem; display:flex; align-items:center; gap:0.5rem;">
          🗓️ Gelecek Fikstür Maçları
        </h3>
        ${upcomingHTML || '<div style="color:var(--text-muted); padding:1rem;">Gelecek maç bulunmuyor.</div>'}
      </div>
    </div>
  `;
}

function renderTeamStatsPane(team) {
  const container = document.getElementById('team-pane-stats');
  if (!container) return;

  const teamCode = team.code || getTeamCode(team);
  const teamName = team.short_name || team.name || getTeamShortName(team);
  const players = getTeamAggregatedPlayerStats(teamCode);

  let totalPts = 0, totalWl = 0;
  let totalKills = 0, totalAttacks = 0, totalAttackErrors = 0, totalAttackBlocked = 0;
  let totalAces = 0, totalServeErrors = 0, totalServeTotal = 0;
  let totalBlocks = 0, totalBlockTouches = 0, totalBlockErrors = 0;
  let totalDigs = 0, totalDigTotal = 0, totalDigErrors = 0;
  let totalRecPos = 0, totalRecPerf = 0, totalRecErrors = 0, totalRecTotal = 0;

  players.forEach(p => {
    totalPts += p.points || 0;
    totalWl += p.wl || 0;
    totalKills += p.kills || 0;
    totalAttacks += p.attacks || 0;
    totalAttackErrors += p.attack_errors || (p.raw_player && p.raw_player.attack && p.raw_player.attack.errors) || 0;
    totalAttackBlocked += p.attack_blocked || (p.raw_player && p.raw_player.attack && p.raw_player.attack.blocked) || 0;
    totalAces += p.aces || 0;
    totalServeErrors += p.serve_errors || (p.raw_player && p.raw_player.serve && p.raw_player.serve.errors) || 0;
    totalServeTotal += p.serve_total || (p.raw_player && p.raw_player.serve && p.raw_player.serve.total) || 0;
    totalBlocks += p.blocks || 0;
    totalBlockTouches += p.block_touches || (p.raw_player && p.raw_player.block && p.raw_player.block.touches) || 0;
    totalBlockErrors += p.block_errors || (p.raw_player && p.raw_player.block && p.raw_player.block.errors) || 0;
    totalDigs += p.digs || 0;
    totalDigTotal += p.dig_total || 0;
    totalDigErrors += p.dig_errors || 0;
    totalRecPos += p.rec_pos || 0;
    totalRecPerf += p.rec_perf || 0;
    totalRecErrors += p.rec_errors || 0;
    totalRecTotal += p.rec_total || 0;
  });

  // Calculate total played sets for team across played matches
  let totalSetsPlayed = 0;
  let matchesPlayedCount = 0;

  const allMatchesSource = (typeof matchesIndex !== 'undefined' && Array.isArray(matchesIndex) && matchesIndex.length > 0)
    ? matchesIndex
    : ((typeof window !== 'undefined' && window.EMBEDDED_MATCHES) || (typeof window !== 'undefined' && window.EMBEDDED_STATS ? Object.values(window.EMBEDDED_STATS) : []));

  allMatchesSource.forEach(m => {
    const hCode = getTeamCode(m.home_team);
    const aCode = getTeamCode(m.away_team);
    if ((hCode === teamCode || aCode === teamCode) && isMatchPlayed(m)) {
      matchesPlayedCount += 1;
      const score = getMatchScore(m);
      if (score && typeof score.home === 'number' && typeof score.away === 'number') {
        totalSetsPlayed += (score.home + score.away);
      }
    }
  });

  if (totalSetsPlayed === 0 && players.length > 0) {
    totalSetsPlayed = Math.max(...players.map(p => p.sets_played || 0), 1);
  }
  const effectiveSets = totalSetsPlayed > 0 ? totalSetsPlayed : 1;

  const gdsStats = getTeamGdsStats(teamCode);
  const killPct = totalAttacks > 0 ? ((totalKills / totalAttacks) * 100).toFixed(1) : '0.0';
  const attackEffPct = totalAttacks > 0 ? (((totalKills - totalAttackErrors - totalAttackBlocked) / totalAttacks) * 100).toFixed(1) : '0.0';
  const serveErrorPct = totalServeTotal > 0 ? ((totalServeErrors / totalServeTotal) * 100).toFixed(1) : '0.0';
  const digPct = totalDigTotal > 0 ? ((totalDigs / totalDigTotal) * 100).toFixed(1) : (totalDigs > 0 ? '80.0' : '0.0');
  const recPosPct = totalRecTotal > 0 ? ((totalRecPos / totalRecTotal) * 100).toFixed(1) : '0.0';
  const recPerfPct = totalRecTotal > 0 ? ((totalRecPerf / totalRecTotal) * 100).toFixed(1) : '0.0';
  const ptsPerSet = (totalPts / effectiveSets).toFixed(2);
  const acesPerSet = (totalAces / effectiveSets).toFixed(2);
  const blocksPerSet = (totalBlocks / effectiveSets).toFixed(2);

  const topScorers = [...players].sort((a, b) => b.points - a.points).slice(0, 3);
  const topBlockers = [...players].sort((a, b) => b.blocks - a.blocks).slice(0, 3);
  const topServers = [...players].sort((a, b) => b.aces - a.aces).slice(0, 3);

  // Aggregate 6'lı Lineup Analytics across played matches
  const aggregatedLineups = new Map();
  if (typeof window !== 'undefined' && window.EMBEDDED_STATS) {
    Object.values(window.EMBEDDED_STATS).forEach(m => {
      if (!m || !m.lineup_analytics) return;
      const hCode = getTeamCode(m.home_team);
      const aCode = getTeamCode(m.away_team);

      let lineupsList = [];
      if (hCode === teamCode && m.lineup_analytics.home) lineupsList = m.lineup_analytics.home;
      else if (aCode === teamCode && m.lineup_analytics.away) lineupsList = m.lineup_analytics.away;

      lineupsList.forEach(item => {
        const key = item.lineup_key;
        if (!aggregatedLineups.has(key)) {
          aggregatedLineups.set(key, {
            lineup_key: key,
            players: item.players || [],
            rallies: 0,
            won: 0,
            lost: 0,
            diff: 0,
            kills: 0,
            attacks: 0,
            opp_kills: 0,
            opp_attacks: 0,
            digs: 0,
            blocks: 0
          });
        }
        const acc = aggregatedLineups.get(key);
        acc.rallies += item.rallies || 0;
        acc.won += item.won || 0;
        acc.lost += item.lost || 0;
        acc.diff += item.diff || 0;
        acc.kills += item.kills || 0;
        acc.attacks += item.attacks || 0;
        acc.opp_kills += item.opp_kills || 0;
        acc.opp_attacks += item.opp_attacks || 0;
        acc.digs += item.digs || 0;
        acc.blocks += item.blocks || 0;
      });
    });
  }

  const lineupList = Array.from(aggregatedLineups.values());
  lineupList.forEach(l => {
    l.win_rate = l.rallies > 0 ? parseFloat(((l.won / l.rallies) * 100).toFixed(1)) : 0;
    l.kill_pct = l.attacks > 0 ? parseFloat(((l.kills / l.attacks) * 100).toFixed(1)) : 0;
    l.opp_kill_pct = l.opp_attacks > 0 ? parseFloat(((l.opp_kills / l.opp_attacks) * 100).toFixed(1)) : 0;
    l.def_actions = l.digs + l.blocks * 2;
  });

  const mostUsedLineup = lineupList.length > 0 ? [...lineupList].sort((a, b) => b.rallies - a.rallies)[0] : null;
  const minRalliesLineups = lineupList.filter(l => l.rallies >= 10);
  const eligibleLineups = minRalliesLineups.length > 0 ? minRalliesLineups : lineupList;

  const mostEfficientLineup = eligibleLineups.length > 0
    ? [...eligibleLineups].sort((a, b) => b.diff - a.diff || b.win_rate - a.win_rate)[0]
    : null;

  const mostAttackingLineup = eligibleLineups.length > 0
    ? [...eligibleLineups].sort((a, b) => b.kill_pct - a.kill_pct || b.kills - a.kills)[0]
    : null;

  const mostDefensiveLineup = eligibleLineups.length > 0
    ? [...eligibleLineups].sort((a, b) => b.def_actions - a.def_actions || a.opp_kill_pct - b.opp_kill_pct)[0]
    : null;

  function getPosShortCode(pos) {
    const pUpper = (pos || '').toUpperCase();
    if (pUpper.includes('ÇAPRAZ')) return 'PÇ';
    if (pUpper.includes('PASÖR')) return 'P';
    if (pUpper.includes('SMAÇÖR')) return 'SM';
    if (pUpper.includes('ORTA')) return 'OO';
    if (pUpper.includes('LİBERO') || pUpper.includes('LIBERO')) return 'L';
    return 'OY';
  }

  function orderPlayersForMiniCourt(playersList) {
    if (!playersList || playersList.length === 0) return [];
    const roleRank = (pos) => {
      const c = getPosShortCode(pos);
      if (c === 'P') return 0;
      if (c === 'OO') return 1;
      if (c === 'SM') return 2;
      if (c === 'PÇ') return 3;
      if (c === 'L') return 4;
      return 5;
    };
    const sorted = [...playersList].sort((a, b) => roleRank(a.position) - roleRank(b.position) || (a.shirt || 0) - (b.shirt || 0));
    if (sorted.length !== 6) return sorted;
    // Dengeli 3x2 dizilim (Üst sıra: Smaçör - Orta - Pasör | Alt sıra: P.Çaprazı - Orta/Lib - Smaçör)
    const buckets = { P: [], PC: [], OO: [], SM: [], L: [], OTHER: [] };
    sorted.forEach(p => {
      const c = getPosShortCode(p.position);
      if (c === 'P') buckets.P.push(p);
      else if (c === 'PÇ') buckets.PC.push(p);
      else if (c === 'OO') buckets.OO.push(p);
      else if (c === 'SM') buckets.SM.push(p);
      else if (c === 'L') buckets.L.push(p);
      else buckets.OTHER.push(p);
    });
    const take = (...keys) => {
      for (const k of keys) {
        if (buckets[k].length) return buckets[k].shift();
      }
      return null;
    };
    const slots = [
      take('SM', 'PC', 'OO', 'P', 'L', 'OTHER'),
      take('OO', 'L', 'SM', 'PC', 'P', 'OTHER'),
      take('P', 'PC', 'SM', 'OO', 'L', 'OTHER'),
      take('PC', 'SM', 'P', 'OO', 'L', 'OTHER'),
      take('OO', 'L', 'SM', 'PC', 'P', 'OTHER'),
      take('SM', 'L', 'OO', 'PC', 'P', 'OTHER')
    ].filter(Boolean);
    return slots.length === 6 ? slots : sorted;
  }

  function renderMiniCourtLineup(playersList) {
    const ordered = orderPlayersForMiniCourt(playersList);
    if (ordered.length === 0) return '<div class="ts-empty">Oyuncu verisi yok</div>';

    const frontRow = ordered.slice(0, 3);
    const backRow = ordered.slice(3, 6);

    const renderTile = (p) => {
      const fullShort = getPlayerShortName(p.name);
      const shirtName = getPlayerShirtName(p.name) || fullShort;
      const posCode = getPosShortCode(p.position);
      return `
        <button type="button" class="ts-court-player" title="${fullShort} (#${p.shirt} • ${p.position || 'Oyuncu'})" onclick="openPlayerModalFromTeamPane('${(p.name || '').replace(/'/g, "\\'")}', '${teamCode}')">
          <span class="ts-court-jersey">${p.shirt}</span>
          <span class="ts-court-pname">${shirtName}</span>
          <span class="ts-court-pos">${posCode}</span>
        </button>
      `;
    };

    return `
      <div class="ts-mini-court">
        <div class="ts-court-net"><span>FİLE</span></div>
        <div class="ts-court-row ts-court-front">
          ${frontRow.map(renderTile).join('')}
        </div>
        <div class="ts-court-attack-line"></div>
        <div class="ts-court-row ts-court-back">
          ${backRow.map(renderTile).join('')}
        </div>
      </div>
    `;
  }

  const renderLeaderList = (list, unit, getVal) => {
    if (!list || list.length === 0) return '<div class="ts-empty">Veri bulunamadı.</div>';
    return list.map((p, idx) => `
      <div class="ts-leader-row" onclick="openPlayerModalFromTeamPane('${(p.name || '').replace(/'/g, "\\'")}', '${teamCode}')">
        <div class="ts-leader-left">
          <span class="ts-rank-badge rank-${idx + 1}">${idx + 1}</span>
          <div class="ts-leader-info">
            <span class="ts-leader-name">${getPlayerShortName(p.name)}</span>
            <span class="ts-leader-meta">#${p.shirt} • ${p.position}</span>
          </div>
        </div>
        <div class="ts-leader-val">${getVal(p)} <small>${unit}</small></div>
      </div>
    `).join('');
  };

  const gdsRightPct = gdsStats.total > 0 ? Math.min(100, Math.max(0, parseFloat(gdsStats.successRate) || 0)) : 0;

  const lineupCards = [
    mostEfficientLineup && {
      tag: 'En Verimli 6\'lı',
      accent: 'gold',
      headline: `${mostEfficientLineup.diff >= 0 ? '+' : ''}${mostEfficientLineup.diff} Averaj`,
      sub: `%${mostEfficientLineup.win_rate} kazanma`,
      players: mostEfficientLineup.players,
      stats: [
        ['Kazanma', `${mostEfficientLineup.won} / ${mostEfficientLineup.rallies}`],
        ['Hücum', `%${mostEfficientLineup.kill_pct}`],
        ['Rakip Hüc.', `%${mostEfficientLineup.opp_kill_pct}`]
      ]
    },
    mostAttackingLineup && {
      tag: 'En Hücumcu 6\'lı',
      accent: 'magenta',
      headline: `%${mostAttackingLineup.kill_pct} Hücum`,
      sub: `${mostAttackingLineup.kills}/${mostAttackingLineup.attacks} sayı`,
      players: mostAttackingLineup.players,
      stats: [
        ['Kazanma', `${mostAttackingLineup.won} / ${mostAttackingLineup.rallies}`],
        ['Kazanma %', `%${mostAttackingLineup.win_rate}`],
        ['Averaj', `${mostAttackingLineup.diff >= 0 ? '+' : ''}${mostAttackingLineup.diff}`]
      ]
    },
    mostUsedLineup && {
      tag: 'En Çok Oynayan 6\'lı',
      accent: 'blue',
      headline: `${mostUsedLineup.rallies} Ralli`,
      sub: `%${mostUsedLineup.win_rate} kazanma`,
      players: mostUsedLineup.players,
      stats: [
        ['Kazanma', `${mostUsedLineup.won} / ${mostUsedLineup.rallies}`],
        ['Averaj', `${mostUsedLineup.diff >= 0 ? '+' : ''}${mostUsedLineup.diff}`],
        ['Hücum', `%${mostUsedLineup.kill_pct}`]
      ]
    },
    mostDefensiveLineup && {
      tag: 'En Savunmacı 6\'lı',
      accent: 'green',
      headline: `${mostDefensiveLineup.digs} Dig • ${mostDefensiveLineup.blocks} Blok`,
      sub: `%${mostDefensiveLineup.opp_kill_pct} rakip hüc.`,
      players: mostDefensiveLineup.players,
      stats: [
        ['Kazanma', `${mostDefensiveLineup.won} / ${mostDefensiveLineup.rallies}`],
        ['Kazanma %', `%${mostDefensiveLineup.win_rate}`],
        ['Averaj', `${mostDefensiveLineup.diff >= 0 ? '+' : ''}${mostDefensiveLineup.diff}`]
      ]
    }
  ].filter(Boolean);

  container.innerHTML = `
    <div class="ts-page">

      <!-- 1. SEZONLUK TAKIM PERFORMANSI (Dengeli 6'lı KPI Izgarası) -->
      <section class="ts-section">
        <div class="ts-section-header">
          <div>
            <h3 class="ts-section-title">${teamName} Sezonluk Performans</h3>
            <p class="ts-section-sub">Oynanan maçların toplam ve set başı ortalamaları</p>
          </div>
        </div>

        <div class="ts-kpi-grid">
          <!-- Toplam Sayı -->
          <div class="ts-kpi-card">
            <div class="ts-kpi-top">
              <span class="ts-kpi-label">Toplam Sayı</span>
              <span class="ts-kpi-pill">${ptsPerSet} / set</span>
            </div>
            <div class="ts-kpi-value">${totalPts}</div>
            <div class="ts-kpi-foot">
              Net Katkı: <strong class="${totalWl >= 0 ? 'ts-pos' : 'ts-neg'}">${totalWl > 0 ? '+' + totalWl : totalWl} W/L</strong>
            </div>
          </div>

          <!-- Hücum -->
          <div class="ts-kpi-card">
            <div class="ts-kpi-top">
              <span class="ts-kpi-label">Hücum Başarısı</span>
              <span class="ts-kpi-pill">Eff %${attackEffPct}</span>
            </div>
            <div class="ts-kpi-value">%${killPct}</div>
            <div class="ts-bar"><div class="ts-bar-fill ts-fill-blue" style="width:${Math.min(100, parseFloat(killPct) || 0)}%"></div></div>
            <div class="ts-kpi-foot">${totalKills}/${totalAttacks} Kill • ${totalAttackErrors} Hata • ${totalAttackBlocked} Blok.</div>
          </div>

          <!-- Servis -->
          <div class="ts-kpi-card">
            <div class="ts-kpi-top">
              <span class="ts-kpi-label">Servis (Ace)</span>
              <span class="ts-kpi-pill">${acesPerSet} / set</span>
            </div>
            <div class="ts-kpi-value">${totalAces}</div>
            <div class="ts-kpi-foot">${totalServeTotal} Servis • ${totalServeErrors} Hata (%${serveErrorPct})</div>
          </div>

          <!-- Blok -->
          <div class="ts-kpi-card">
            <div class="ts-kpi-top">
              <span class="ts-kpi-label">Blok</span>
              <span class="ts-kpi-pill">${blocksPerSet} / set</span>
            </div>
            <div class="ts-kpi-value">${totalBlocks}</div>
            <div class="ts-kpi-foot">${totalBlockTouches} Sektirme (Touch) • ${totalBlockErrors} Hata</div>
          </div>

          <!-- Savunma (Dig) -->
          <div class="ts-kpi-card">
            <div class="ts-kpi-top">
              <span class="ts-kpi-label">Savunma (Dig)</span>
              <span class="ts-kpi-pill">${totalDigs} kurtarma</span>
            </div>
            <div class="ts-kpi-value">%${digPct}</div>
            <div class="ts-bar"><div class="ts-bar-fill ts-fill-green" style="width:${Math.min(100, parseFloat(digPct) || 0)}%"></div></div>
            <div class="ts-kpi-foot">${totalDigTotal} Hamle • ${totalDigErrors} Hata</div>
          </div>

          <!-- Manşet -->
          <div class="ts-kpi-card">
            <div class="ts-kpi-top">
              <span class="ts-kpi-label">Manşet (Pozitif)</span>
              <span class="ts-kpi-pill">Mük. %${recPerfPct}</span>
            </div>
            <div class="ts-kpi-value">%${recPosPct}</div>
            <div class="ts-bar"><div class="ts-bar-fill ts-fill-gold" style="width:${Math.min(100, parseFloat(recPosPct) || 0)}%"></div></div>
            <div class="ts-kpi-foot">${totalRecTotal} Manşet • ${totalRecErrors} Hata</div>
          </div>
        </div>
      </section>

      <!-- 2. GDS / VAR İTİRAZ ANALİZİ -->
      <section class="ts-section">
        <div class="ts-card">
          <div class="ts-card-head">
            <div>
              <h3 class="ts-section-title">GDS (Video İnceleme) Analizi</h3>
              <p class="ts-section-sub">Sezon boyu itiraz isabet oranı ve neden dağılımı</p>
            </div>
            <span class="ts-gds-rate">%${gdsStats.successRate} İsabet</span>
          </div>

          <div class="ts-gds-metrics">
            <div class="ts-gds-stat">
              <span class="ts-gds-num">${gdsStats.total}</span>
              <span class="ts-gds-lbl">Toplam İtiraz</span>
            </div>
            <div class="ts-gds-stat">
              <span class="ts-gds-num ts-pos">${gdsStats.right}</span>
              <span class="ts-gds-lbl">Haklı (Değişti)</span>
            </div>
            <div class="ts-gds-stat">
              <span class="ts-gds-num ts-neg">${gdsStats.wrong}</span>
              <span class="ts-gds-lbl">Haksız (Sabit)</span>
            </div>
          </div>

          <div class="ts-bar ts-bar-lg" style="margin:0.85rem 0 1rem 0;">
            <div class="ts-bar-fill ts-fill-green" style="width:${gdsRightPct}%"></div>
          </div>

          ${Object.keys(gdsStats.reasonsMap).length > 0 ? `
            <div class="ts-reason-list">
              ${Object.entries(gdsStats.reasonsMap)
                .sort((a, b) => b[1].total - a[1].total)
                .map(([reason, stat]) => `
                  <div class="ts-reason-chip">
                    <span class="ts-reason-name">${reason}</span>
                    <span class="ts-reason-score"><strong class="ts-pos">${stat.right}</strong> / ${stat.total}</span>
                  </div>
                `).join('')}
            </div>
          ` : '<div class="ts-empty">Henüz GDS itiraz kaydı bulunmuyor.</div>'}
        </div>
      </section>

      <!-- 3. ÖNE ÇIKAN 6'LI ROTASYONLAR -->
      <section class="ts-section">
        <div class="ts-section-header">
          <div>
            <h3 class="ts-section-title">Öne Çıkan 6'lı Rotasyonlar</h3>
            <p class="ts-section-sub">Saha içi en etkili oyuncu kombinasyonları</p>
          </div>
        </div>

        ${lineupCards.length > 0 ? `
          <div class="ts-lineups-grid">
            ${lineupCards.map(c => `
              <div class="ts-lineup-card">
                <div class="ts-lineup-head">
                  <span class="ts-lineup-tag">${c.tag}</span>
                  <div class="ts-lineup-metric">
                    <strong>${c.headline}</strong>
                    <small>${c.sub}</small>
                  </div>
                </div>
                ${renderMiniCourtLineup(c.players)}
                <div class="ts-lineup-stats">
                  ${c.stats.map(([k, v]) => `<div><span>${k}</span><strong>${v}</strong></div>`).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        ` : '<div class="ts-card ts-empty">Bu takım için henüz 6\'lı rotasyon verisi bulunmuyor.</div>'}
      </section>

      <!-- 4. TAKIM İÇİ LİDERLER -->
      <section class="ts-section">
        <div class="ts-section-header">
          <div>
            <h3 class="ts-section-title">Takım İçi Liderler</h3>
            <p class="ts-section-sub">Sezonluk toplam performans sıralaması</p>
          </div>
        </div>

        <div class="ts-leaders-grid">
          <div class="ts-card">
            <div class="ts-leader-card-title">En Skorerler</div>
            ${renderLeaderList(topScorers, 'Sayı', p => p.points)}
          </div>
          <div class="ts-card">
            <div class="ts-leader-card-title">Blok Liderleri</div>
            ${renderLeaderList(topBlockers, 'Blok', p => p.blocks)}
          </div>
          <div class="ts-card">
            <div class="ts-leader-card-title">Servis Ace Liderleri</div>
            ${renderLeaderList(topServers, 'Ace', p => p.aces)}
          </div>
        </div>
      </section>

    </div>
  `;
}

// ==========================================================================
// MAIN NAVIGATION VIEWER RENDERERS (Puan Durumu, İstatistikler, Takımlar, Oyuncular)
// ==========================================================================

function renderStandingsView() {
  const container = document.getElementById('standingsTableBody');
  if (!container) return;

  const standingsMap = new Map();

  const teamList = Object.values(teamsDictionary).length > 0
    ? Object.values(teamsDictionary)
    : [
        { code: 'VAK', short_name: 'VakıfBank' },
        { code: 'FB', short_name: 'Fenerbahçe Medicana' },
        { code: 'ECZ', short_name: 'Eczacıbaşı Dynavit' },
        { code: 'GS', short_name: 'Galatasaray Daikin' },
        { code: 'THY', short_name: 'Türk Hava Yolları' },
        { code: 'BJK', short_name: 'Beşiktaş' },
        { code: 'KUZ', short_name: 'Kuzeyboru' },
        { code: 'NIL', short_name: 'Nilüfer Bld.' },
        { code: 'ARS', short_name: 'Aras Kargo' },
        { code: 'ZER', short_name: 'Zeren Spor' },
        { code: 'GOZ', short_name: 'Göztepe' },
        { code: 'ILB', short_name: 'İlbank' },
        { code: 'MAN', short_name: 'Manisa BŞB' },
        { code: 'AFY', short_name: 'Afyon Bld.' }
      ];

  teamList.forEach(t => {
    const code = t.code || getTeamCode(t);
    if (code && !standingsMap.has(code)) {
      standingsMap.set(code, {
        code: code,
        meta: getTeamMeta(code),
        played: 0,
        wins: 0,
        losses: 0,
        win_3_0_1: 0,
        win_3_2: 0,
        loss_2_3: 0,
        loss_0_1_3: 0,
        sets_won: 0,
        sets_lost: 0,
        points: 0,
        form: []
      });
    }
  });

  const allMatchesSource = (matchesIndex && matchesIndex.length > 0)
    ? matchesIndex
    : ((typeof window !== 'undefined' && window.EMBEDDED_MATCHES) || []);

  const playedMatches = allMatchesSource.filter(isMatchPlayed).sort((a,b) => parseInt(a.round) - parseInt(b.round));

  playedMatches.forEach(m => {
    const hCode = getTeamCode(m.home_team);
    const aCode = getTeamCode(m.away_team);
    const score = getMatchScore(m);
    const hScore = score.home;
    const aScore = score.away;

    if (standingsMap.has(hCode)) {
      const st = standingsMap.get(hCode);
      st.played += 1;
      st.sets_won += hScore;
      st.sets_lost += aScore;
      if (hScore > aScore) {
        st.wins += 1;
        st.form.push('G');
        if (hScore === 3 && (aScore === 0 || aScore === 1)) {
          st.points += 3;
          st.win_3_0_1 += 1;
        } else if (hScore === 3 && aScore === 2) {
          st.points += 2;
          st.win_3_2 += 1;
        }
      } else {
        st.losses += 1;
        st.form.push('M');
        if (aScore === 3 && hScore === 2) {
          st.points += 1;
          st.loss_2_3 += 1;
        } else {
          st.loss_0_1_3 += 1;
        }
      }
    }

    if (standingsMap.has(aCode)) {
      const st = standingsMap.get(aCode);
      st.played += 1;
      st.sets_won += aScore;
      st.sets_lost += hScore;
      if (aScore > hScore) {
        st.wins += 1;
        st.form.push('G');
        if (aScore === 3 && (hScore === 0 || hScore === 1)) {
          st.points += 3;
          st.win_3_0_1 += 1;
        } else if (aScore === 3 && hScore === 2) {
          st.points += 2;
          st.win_3_2 += 1;
        }
      } else {
        st.losses += 1;
        st.form.push('M');
        if (hScore === 3 && aScore === 2) {
          st.points += 1;
          st.loss_2_3 += 1;
        } else {
          st.loss_0_1_3 += 1;
        }
      }
    }
  });

  const list = Array.from(standingsMap.values());
  list.sort((a, b) => {
    // 1. Galibiyet Sayısı
    if (b.wins !== a.wins) return b.wins - a.wins;

    // 2. Toplam Puan
    if (b.points !== a.points) return b.points - a.points;

    // 3. Set Averajı (Kazanılan Set / Kaybedilen Set)
    const ratioA = a.sets_lost === 0 ? Infinity : a.sets_won / a.sets_lost;
    const ratioB = b.sets_lost === 0 ? Infinity : b.sets_won / b.sets_lost;
    if (ratioB !== ratioA) return ratioB - ratioA;

    return b.sets_won - a.sets_won;
  });

  let html = '';
  list.forEach((st, idx) => {
    const meta = st.meta;
    const name = meta.short_name || meta.name || st.code;
    const setRatio = st.sets_lost > 0 ? (st.sets_won / st.sets_lost).toFixed(2) : st.sets_won;
    const lastForm = st.form.slice(-5).map(f => f === 'G' 
      ? `<span style="background:rgba(16,185,129,0.2); color:var(--accent-green); font-size:0.7rem; font-weight:800; padding:0.15rem 0.35rem; border-radius:4px;">G</span>`
      : `<span style="background:rgba(244,63,94,0.2); color:var(--accent-magenta); font-size:0.7rem; font-weight:800; padding:0.15rem 0.35rem; border-radius:4px;">M</span>`
    ).join(' ');

    const zoneClass = idx < 4 ? 'st-zone-top' : (idx < 8 ? 'st-zone-mid' : (idx >= 12 ? 'st-zone-rel' : ''));

    html += `
      <tr class="${zoneClass}">
        <td class="st-rank-cell" style="font-weight:800; color:${idx < 4 ? 'var(--accent-green)' : (idx < 8 ? 'var(--accent-blue)' : (idx >= 12 ? 'var(--accent-magenta)' : 'var(--text-muted)'))}">${idx + 1}</td>
        <td class="text-left" style="cursor:pointer;" onclick="selectAndLoadTeam('${st.code}')">
          <div style="display:flex; align-items:center; gap:0.65rem;">
            ${getTeamLogoHTML(meta, 'sm')}
            <span style="font-weight:800; color:var(--text-primary); font-family:var(--font-heading);">${name}</span>
          </div>
        </td>
        <td>${st.played}</td>
        <td style="color:var(--accent-green); font-weight:700;">${st.wins}</td>
        <td style="color:var(--accent-magenta); font-weight:700;">${st.losses}</td>
        <td class="st-pts-cell" style="font-weight:900; color:var(--accent-gold); font-size:1.1rem; font-family:var(--font-heading);">${st.points}</td>
        <td>${st.sets_won}</td>
        <td>${st.sets_lost}</td>
        <td style="font-weight:600;">${setRatio}</td>
        <td><div style="display:flex; gap:0.25rem; justify-content:center;">${lastForm || '-'}</div></td>
      </tr>
    `;
  });

  container.innerHTML = html;
}

// ==========================================================================
// LEAGUE-WIDE PLAYER STATISTICS & RANKINGS HELPER FUNCTIONS
// ==========================================================================

function getAllLeaguePlayersStats() {
  const playersMap = new Map();

  if (window.EMBEDDED_STATS) {
    Object.values(window.EMBEDDED_STATS).forEach(m => {
      if (!m || !m.player_stats) return;

      const hCode = getTeamCode(m.home_team);
      const aCode = getTeamCode(m.away_team);

      ['home', 'away'].forEach(side => {
        const teamCode = side === 'home' ? hCode : aCode;
        const list = m.player_stats[side] || [];

        list.forEach(p => {
          if (isPlaceholderPlayer(p)) return;
          const key = p.shirt !== undefined && p.shirt !== null && p.shirt !== '' ? `${teamCode}_${p.shirt}` : `${p.name}_${teamCode}`;
          if (!playersMap.has(key)) {
            playersMap.set(key, {
              name: p.name,
              _nameCounts: {},
              aliases: new Set(),
              shirt: p.shirt,
              teamCode: teamCode,
              position: p.position || 'Oyuncu',
              role: p.role || p.position || 'Oyuncu',
              matches_played: 0,
              sets_played: 0,
              points: 0,
              wl: 0,
              kills: 0,
              attacks: 0,
              aces: 0,
              blocks: 0,
              digs: 0,
              dig_total: 0,
              dig_errors: 0,
              rec_pos: 0,
              rec_perf: 0,
              rec_errors: 0,
              rec_total: 0,
              assists: 0,
              set_total: 0,
              set_errors: 0,
              raw_player: p
            });
          }

          const acc = playersMap.get(key);
          if (p.name) {
            acc.aliases.add(p.name.toLowerCase().trim());
            acc._nameCounts[p.name] = (acc._nameCounts[p.name] || 0) + 1;
            const bestCount = acc._nameCounts[acc.name] || 0;
            if (acc._nameCounts[p.name] > bestCount) acc.name = p.name;
          }
          acc.matches_played += 1;
          acc.sets_played += p.sets_played_count || 1;
          acc.points += p.points || 0;
          acc.wl += p.wl || 0;
          acc.kills += (p.attack && p.attack.kills) || 0;
          acc.attacks += (p.attack && p.attack.total) || 0;
          acc.aces += (p.serve && p.serve.aces) || 0;
          acc.blocks += (p.block && p.block.points) || 0;
          acc.digs += p.digs || 0;
          acc.dig_total += p.dig_total || (p.digs ? Math.round(p.digs * 1.25) : 0);
          acc.dig_errors += p.dig_errors !== undefined ? p.dig_errors : 0;
          acc.rec_pos += (p.reception && p.reception.pos) || 0;
          acc.rec_perf += (p.reception && p.reception.perf) || 0;
          acc.rec_errors += (p.reception && p.reception.errors) || 0;
          acc.rec_total += (p.reception && p.reception.total) || 0;
          acc.assists += (p.setting && p.setting.assists) || 0;
          acc.set_total += (p.setting && p.setting.total) || 0;
          acc.set_errors += (p.setting && p.setting.errors) || 0;
        });
      });
    });
  }

  const allPlayers = Array.from(playersMap.values());
  allPlayers.forEach(p => {
    p.kill_pct = p.attacks > 0 ? parseFloat(((p.kills / p.attacks) * 100).toFixed(1)) : 0;
    p.rec_pos_pct = p.rec_total > 0 ? parseFloat(((p.rec_pos / p.rec_total) * 100).toFixed(1)) : 0;
    p.rec_perf_pct = p.rec_total > 0 ? parseFloat(((p.rec_perf / p.rec_total) * 100).toFixed(1)) : 0;
    p.dig_pct = p.dig_total > 0 ? parseFloat(((p.digs / p.dig_total) * 100).toFixed(1)) : (p.digs > 0 ? 82.0 : 0);
    p.points_per_set = p.sets_played > 0 ? parseFloat((p.points / p.sets_played).toFixed(2)) : 0;
    p.blocks_per_set = p.sets_played > 0 ? parseFloat((p.blocks / p.sets_played).toFixed(2)) : 0;
    p.aces_per_set = p.sets_played > 0 ? parseFloat((p.aces / p.sets_played).toFixed(2)) : 0;
    p.assist_pct = p.set_total > 0 ? parseFloat(((p.assists / p.set_total) * 100).toFixed(1)) : 0;
    p.assists_per_set = p.sets_played > 0 ? parseFloat((p.assists / p.sets_played).toFixed(2)) : 0;
  });

  return allPlayers;
}

function getLeagueRanksForPlayer(playerName, teamCode) {
  const allPlayers = getAllLeaguePlayersStats();
  if (allPlayers.length === 0) return null;

  const findRank = (sortedList) => {
    const idx = sortedList.findIndex(p => {
      const matchName = p.name.toLowerCase().trim() === playerName.toLowerCase().trim();
      const matchTeam = !teamCode || p.teamCode === teamCode;
      return matchName && matchTeam;
    });
    return idx !== -1 ? idx + 1 : '-';
  };

  const pointsList = [...allPlayers].sort((a, b) => b.points - a.points);
  const blocksList = [...allPlayers].sort((a, b) => b.blocks - a.blocks);
  const acesList = [...allPlayers].sort((a, b) => b.aces - a.aces);
  const digsList = [...allPlayers].sort((a, b) => b.digs - a.digs);
  const ppsList = [...allPlayers].sort((a, b) => b.points_per_set - a.points_per_set);
  const bpsList = [...allPlayers].sort((a, b) => b.blocks_per_set - a.blocks_per_set);
  const apsList = [...allPlayers].sort((a, b) => b.aces_per_set - a.aces_per_set);
  const assistsList = [...allPlayers].sort((a, b) => b.assists - a.assists);

  return {
    points_rank: findRank(pointsList),
    blocks_rank: findRank(blocksList),
    aces_rank: findRank(acesList),
    digs_rank: findRank(digsList),
    points_per_set_rank: findRank(ppsList),
    blocks_per_set_rank: findRank(bpsList),
    aces_per_set_rank: findRank(apsList),
    assists_rank: findRank(assistsList)
  };
}

function isEligibleForReceptionLeaderboard(p) {
  if (!p) return false;
  const total = p.rec_total || 0;
  const sets = Math.max(p.sets_played || 1, 1);
  const recPerSet = total / sets;
  const pos = (p.position || '').toLowerCase();

  const isPrimaryReceiver = pos.includes('libero') || pos.includes('smaçör') || pos.includes('smacor');
  const isExcludedPos = pos.includes('orta') || pos.includes('pasör') || pos.includes('pasor');

  // Orta oyuncular, pasörler ve pasör çaprazları normalde hariç tutulur;
  // ancak sakatlık/eksik nedeniyle smaçör oynayıp yüksek manşet hacmine ulaşanlar
  // (en az 50 manşet ve set başına ≥ 2.5 manşet) listeye girebilir.
  if (isExcludedPos && !isPrimaryReceiver) {
    return total >= 50 && recPerSet >= 2.5;
  }

  // Libero ve Smaçörler için anlamlı örneklem eşiği
  return total >= 30 && recPerSet >= 1.5;
}

const LEADERBOARD_CATEGORIES = {
  points: {
    title: '🔥 En Skorer Oyuncular (Tüm Lig Sıralaması)',
    icon: '🔥',
    sortFunc: (a, b) => b.points - a.points,
    valFormatter: p => `${p.points} Puan`,
    color: 'var(--accent-gold)',
    minFilter: p => p.points >= 1
  },
  blocks: {
    title: '🧱 Blok Krallığı (Tüm Lig Sıralaması)',
    icon: '🧱',
    sortFunc: (a, b) => b.blocks - a.blocks,
    valFormatter: p => `${p.blocks} Blok`,
    color: 'var(--accent-magenta)',
    minFilter: p => p.blocks >= 1
  },
  aces: {
    title: '⚡ Servis Ace Liderleri (Tüm Lig Sıralaması)',
    icon: '⚡',
    sortFunc: (a, b) => b.aces - a.aces,
    valFormatter: p => `${p.aces} Ace`,
    color: 'var(--accent-green)',
    minFilter: p => p.aces >= 1
  },
  points_per_set: {
    title: '📈 Set Başına Sayı Liderleri (Tüm Lig Sıralaması)',
    icon: '📈',
    sortFunc: (a, b) => b.points_per_set - a.points_per_set,
    valFormatter: p => `${p.points_per_set} Sayı/Set (${p.points} Puan / ${p.sets_played} Set)`,
    color: 'var(--accent-cyan)',
    minFilter: p => p.sets_played >= 1 && p.points >= 1
  },
  blocks_per_set: {
    title: '🛡️ Set Başına Blok Liderleri (Tüm Lig Sıralaması)',
    icon: '🛡️',
    sortFunc: (a, b) => b.blocks_per_set - a.blocks_per_set,
    valFormatter: p => `${p.blocks_per_set} Blok/Set (${p.blocks} Blok / ${p.sets_played} Set)`,
    color: '#ec4899',
    minFilter: p => p.sets_played >= 1 && p.blocks >= 1
  },
  aces_per_set: {
    title: '🎯 Set Başına Ace Liderleri (Tüm Lig Sıralaması)',
    icon: '🎯',
    sortFunc: (a, b) => b.aces_per_set - a.aces_per_set,
    valFormatter: p => `${p.aces_per_set} Ace/Set (${p.aces} Ace / ${p.sets_played} Set)`,
    color: '#34d191',
    minFilter: p => p.sets_played >= 1 && p.aces >= 1
  },
  digs: {
    title: '🛡️ En Fazla Dig / Savunma (Tüm Lig Sıralaması)',
    icon: '🛡️',
    sortFunc: (a, b) => b.digs - a.digs,
    valFormatter: p => `${p.digs} Dig (%${p.dig_pct} Başarı)`,
    color: 'var(--accent-blue)',
    minFilter: p => p.digs >= 1
  },
  reception: {
    title: '🏐 En İyi Manşet Karşılayanlar (Tüm Lig Sıralaması)',
    icon: '🏐',
    sortFunc: (a, b) => b.rec_pos_pct - a.rec_pos_pct,
    valFormatter: p => `%${p.rec_pos_pct} PM (${p.rec_pos}/${p.rec_total})`,
    color: 'var(--accent-cyan)',
    minFilter: isEligibleForReceptionLeaderboard
  },
  attack: {
    title: '⚔️ En Yüksek Hücum Yüzdesi (Tüm Lig Sıralaması)',
    icon: '⚔️',
    sortFunc: (a, b) => b.kill_pct - a.kill_pct,
    valFormatter: p => `%${p.kill_pct} Kill (${p.kills}/${p.attacks})`,
    color: 'var(--accent-gold)',
    minFilter: p => p.attacks >= 10
  },
  assists: {
    title: '👐 Pasör Asist Krallığı (Tüm Lig Sıralaması)',
    icon: '👐',
    sortFunc: (a, b) => b.assists - a.assists || b.assist_pct - a.assist_pct,
    valFormatter: p => `${p.assists} Asist (%${p.assist_pct})`,
    color: 'var(--accent-blue)',
    minFilter: p => p.assists >= 1
  },
  assists_per_set: {
    title: '🎯 Set Başına Asist Liderleri (Tüm Lig Sıralaması)',
    icon: '🎯',
    sortFunc: (a, b) => b.assists_per_set - a.assists_per_set,
    valFormatter: p => `${p.assists_per_set} Asist/Set (${p.assists} Asist / ${p.sets_played} Set)`,
    color: 'var(--accent-cyan)',
    minFilter: p => p.set_total >= 100 && p.sets_played >= 5
  },
  assist_pct: {
    title: '✨ En Verimli Pasörler — Asist % (Tüm Lig Sıralaması)',
    icon: '✨',
    sortFunc: (a, b) => b.assist_pct - a.assist_pct,
    valFormatter: p => `%${p.assist_pct} (${p.assists}/${p.set_total} Pas)`,
    color: 'var(--accent-green)',
    minFilter: p => p.set_total >= 150 && (p.position || '').toLowerCase().includes('pasör') && !(p.position || '').toLowerCase().includes('çapraz')
  }
};

// League Stats Filter State
window._lsFilters = {
  category: 'all',
  team: 'all',
  team2: 'all',
  pos: 'all',
  minSets: 0
};

function getSortedTeamsOptionList() {
  const teamList = Object.values(teamsDictionary || {});
  const seen = new Set();
  return teamList
    .filter(t => {
      const c = t.code || getTeamCode(t);
      if (!c || seen.has(c)) return false;
      seen.add(c);
      return true;
    })
    .map(t => ({ code: t.code || getTeamCode(t), name: t.short_name || t.name || t.code }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

function matchesLeagueStatsFilters(p, filters = window._lsFilters) {
  if (!filters) return true;
  if (filters.team && filters.team !== 'all') {
    if (filters.team2 && filters.team2 !== 'all' && filters.team2 !== filters.team) {
      if (p.teamCode !== filters.team && p.teamCode !== filters.team2) return false;
    } else if (p.teamCode !== filters.team) {
      return false;
    }
  } else if (filters.team2 && filters.team2 !== 'all') {
    if (p.teamCode !== filters.team2) return false;
  }

  if (filters.pos && filters.pos !== 'all') {
    const posNorm = (p.position || '').toLowerCase();
    const target = filters.pos.toLowerCase();
    if (target === 'pasör') {
      if (!posNorm.includes('pasör') || posNorm.includes('çapraz')) return false;
    } else if (!posNorm.includes(target)) {
      return false;
    }
  }
  if (filters.minSets && (p.sets_played || 0) < filters.minSets) return false;
  return true;
}

window.resetLeagueStatsFilters = function() {
  window._lsFilters = { category: 'all', team: 'all', team2: 'all', pos: 'all', minSets: 0 };
  const teamEl = document.getElementById('lsTeamFilter');
  const team2El = document.getElementById('lsTeam2Filter');
  const posEl = document.getElementById('lsPosFilter');
  const minEl = document.getElementById('lsMinSetsFilter');
  if (teamEl) teamEl.value = 'all';
  if (team2El) {
    team2El.value = 'all';
    team2El.style.display = 'none';
  }
  if (posEl) posEl.value = 'all';
  if (minEl) minEl.value = '0';
  document.querySelectorAll('#lsCategoryPills .ls-cat-pill').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-ls-cat') === 'all');
  });
  renderLeagueStatsView();
};

function initLeagueStatsFilterControls() {
  const teamEl = document.getElementById('lsTeamFilter');
  const team2El = document.getElementById('lsTeam2Filter');
  const posEl = document.getElementById('lsPosFilter');
  const minEl = document.getElementById('lsMinSetsFilter');
  const catWrap = document.getElementById('lsCategoryPills');

  const sortedTeams = getSortedTeamsOptionList();

  if (teamEl && teamEl.options.length <= 1) {
    sortedTeams.forEach(t => {
      const opt = document.createElement('option');
      opt.value = t.code;
      opt.textContent = t.name;
      teamEl.appendChild(opt);
    });
  }

  if (team2El && team2El.options.length <= 1) {
    sortedTeams.forEach(t => {
      const opt = document.createElement('option');
      opt.value = t.code;
      opt.textContent = `VS ${t.name}`;
      team2El.appendChild(opt);
    });
  }

  if (teamEl && !teamEl.dataset.bound) {
    teamEl.dataset.bound = 'true';
    teamEl.addEventListener('change', (e) => {
      window._lsFilters.team = e.target.value;
      if (window._lsFilters.team === 'all') {
        window._lsFilters.team2 = 'all';
        if (team2El) {
          team2El.value = 'all';
          team2El.style.display = 'none';
        }
      } else if (team2El) {
        team2El.style.display = 'block';
        if (window._lsFilters.team2 === window._lsFilters.team) {
          window._lsFilters.team2 = 'all';
          team2El.value = 'all';
        }
      }
      renderLeagueStatsView();
    });
  }

  if (team2El && !team2El.dataset.bound) {
    team2El.dataset.bound = 'true';
    team2El.addEventListener('change', (e) => {
      window._lsFilters.team2 = e.target.value;
      renderLeagueStatsView();
    });
  }

  if (posEl && !posEl.dataset.bound) {
    posEl.dataset.bound = 'true';
    posEl.addEventListener('change', (e) => {
      window._lsFilters.pos = e.target.value;
      renderLeagueStatsView();
    });
  }

  if (minEl && !minEl.dataset.bound) {
    minEl.dataset.bound = 'true';
    minEl.addEventListener('change', (e) => {
      window._lsFilters.minSets = parseInt(e.target.value, 10) || 0;
      renderLeagueStatsView();
    });
  }

  if (catWrap && !catWrap.dataset.bound) {
    catWrap.dataset.bound = 'true';
    catWrap.querySelectorAll('.ls-cat-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        catWrap.querySelectorAll('.ls-cat-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        window._lsFilters.category = btn.getAttribute('data-ls-cat') || 'all';
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        renderLeagueStatsView();
      });
    });
  }
}

function openFullLeaderboardModal(categoryKey, ignorePageFilters = false) {
  const modal = document.getElementById('leaderboardModal');
  const header = document.getElementById('leaderboardModalHeader');
  const body = document.getElementById('leaderboardModalBody');
  if (!modal || !header || !body) return;

  const catDef = LEADERBOARD_CATEGORIES[categoryKey] || LEADERBOARD_CATEGORIES.points;
  const allPlayers = getAllLeaguePlayersStats();
  const baseEligible = allPlayers.filter(catDef.minFilter).sort(catDef.sortFunc);
  const sortedTeams = getSortedTeamsOptionList();

  const f = window._lsFilters || {};
  const initFromPage = !ignorePageFilters && currentView === 'league-stats';
  const modalState = {
    team1: initFromPage ? (f.team || 'all') : 'all',
    team2: initFromPage ? (f.team2 || 'all') : 'all',
    pos: initFromPage ? (f.pos || 'all') : 'all',
    minSets: initFromPage ? (f.minSets || 0) : 0,
    query: ''
  };

  header.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; width:100%; padding-right:1.5rem;">
      <div style="display:flex; align-items:center; gap:0.65rem;">
        <span style="font-size:1.5rem;">${catDef.icon}</span>
        <div>
          <h2 style="font-family:var(--font-heading); font-size:1.2rem; font-weight:800; color:var(--text-primary); margin:0;">${catDef.title}</h2>
          <span id="lbModalSubInfo" style="font-size:0.76rem; color:var(--text-muted); font-weight:600;">${getLeagueCfg().shortName} 2026-2027</span>
        </div>
      </div>
    </div>
  `;

  const teamOptionsHTML = sortedTeams.map(t => `<option value="${t.code}">${t.name}</option>`).join('');

  body.innerHTML = `
    <div class="lb-modal-filters">
      <div class="lb-mf-selects">
        <select id="lbModalTeam1" class="ls-select" aria-label="1. Takım">
          <option value="all">🛡️ Tüm Takımlar</option>
          ${teamOptionsHTML}
        </select>
        <select id="lbModalTeam2" class="ls-select" aria-label="2. Takım (Karşılaştır)">
          <option value="all">⚔️ 2. Takım (Opsiyonel)</option>
          ${teamOptionsHTML}
        </select>
        <select id="lbModalPos" class="ls-select" aria-label="Mevki">
          <option value="all">👤 Tüm Mevkiler</option>
          <option value="Smaçör">Smaçör (OH)</option>
          <option value="Pasör Çaprazı">Pasör Çaprazı (OPP)</option>
          <option value="Orta Oyuncu">Orta Oyuncu (MB)</option>
          <option value="Pasör">Pasör (S)</option>
          <option value="Libero">Libero (L)</option>
        </select>
        <button type="button" id="lbModalResetBtn" class="ls-reset-btn" style="display:none;">🌐 Tüm Lig</button>
      </div>

      <div class="lb-mf-search-row">
        <input type="text" id="lbModalSearchInput" class="form-control" placeholder="🔍 Oyuncu adı, forma no veya takım ara..." style="flex:1; min-width:180px; padding:0.5rem 0.8rem; border-radius:8px; font-size:0.84rem; background:var(--bg-main); border:1px solid var(--border-subtle); color:var(--text-primary);" />
        <div id="lbModalCountBadge" style="font-size:0.76rem; color:var(--text-muted); font-weight:700; white-space:nowrap;"></div>
      </div>
    </div>

    <div class="table-responsive" style="max-height:500px; overflow-y:auto;">
      <table class="data-table" style="font-size:0.84rem;">
        <thead>
          <tr>
            <th style="width:56px;">Sıra</th>
            <th class="text-left">Oyuncu</th>
            <th>Takım</th>
            <th>Pozisyon</th>
            <th>Maç / Set</th>
            <th class="text-right" style="padding-right:1rem;">İstatistik Değeri</th>
          </tr>
        </thead>
        <tbody id="lbModalTableBody"></tbody>
      </table>
    </div>
  `;

  const t1El = document.getElementById('lbModalTeam1');
  const t2El = document.getElementById('lbModalTeam2');
  const posEl = document.getElementById('lbModalPos');
  const resetBtn = document.getElementById('lbModalResetBtn');
  const searchInput = document.getElementById('lbModalSearchInput');
  const tableBody = document.getElementById('lbModalTableBody');
  const countBadge = document.getElementById('lbModalCountBadge');
  const subInfo = document.getElementById('lbModalSubInfo');

  if (t1El) t1El.value = modalState.team1;
  if (t2El) t2El.value = modalState.team2;
  if (posEl) posEl.value = modalState.pos;

  const renderModalRows = () => {
    const isTwoTeam = modalState.team1 !== 'all' && modalState.team2 !== 'all' && modalState.team1 !== modalState.team2;
    const isAnyFilter = modalState.team1 !== 'all' || modalState.team2 !== 'all' || modalState.pos !== 'all' || modalState.minSets > 0;

    if (resetBtn) resetBtn.style.display = isAnyFilter ? 'inline-flex' : 'none';

    const pool = baseEligible.filter(p => matchesLeagueStatsFilters(p, {
      team: modalState.team1,
      team2: modalState.team2,
      pos: modalState.pos,
      minSets: modalState.minSets
    }));

    const q = modalState.query.toLowerCase().trim();
    const rows = pool.filter(p => {
      if (!q) return true;
      return p.name.toLowerCase().includes(q)
        || getPlayerShortName(p.name).toLowerCase().includes(q)
        || p.teamCode.toLowerCase().includes(q)
        || p.position.toLowerCase().includes(q)
        || String(p.shirt).includes(q);
    });

    if (countBadge) {
      countBadge.textContent = `${rows.length} Oyuncu`;
    }

    if (subInfo) {
      const parts = [];
      if (isTwoTeam) {
        parts.push(`${getTeamShortName(getTeamMeta(modalState.team1))} vs ${getTeamShortName(getTeamMeta(modalState.team2))}`);
      } else if (modalState.team1 !== 'all') {
        parts.push(getTeamShortName(getTeamMeta(modalState.team1)));
      } else if (modalState.team2 !== 'all') {
        parts.push(getTeamShortName(getTeamMeta(modalState.team2)));
      } else {
        parts.push('Tüm Lig');
      }
      if (modalState.pos !== 'all') parts.push(modalState.pos);
      subInfo.textContent = `${getLeagueCfg().shortName} 2026-2027 • ${pool.length} Oyuncu (${parts.join(' • ')})`;
    }

    if (rows.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:2rem; color:var(--text-muted);">Seçili filtrelere uygun oyuncu bulunamadı.</td></tr>`;
      return;
    }

    tableBody.innerHTML = rows.map((p) => {
      const rankNum = pool.indexOf(p) + 1;
      let rankColor = 'var(--text-muted)';
      let rankBadge = `#${rankNum}`;
      if (rankNum === 1) { rankColor = 'var(--accent-gold)'; rankBadge = '🥇 #1'; }
      else if (rankNum === 2) { rankColor = 'var(--accent-cyan)'; rankBadge = '🥈 #2'; }
      else if (rankNum === 3) { rankColor = 'var(--accent-magenta)'; rankBadge = '🥉 #3'; }

      let teamBadgeStyle = 'font-size:0.72rem;';
      if (isTwoTeam) {
        if (p.teamCode === modalState.team1) {
          teamBadgeStyle = 'font-size:0.72rem; background:rgba(217,119,6,0.16); color:var(--accent-gold); border-color:rgba(217,119,6,0.4);';
        } else if (p.teamCode === modalState.team2) {
          teamBadgeStyle = 'font-size:0.72rem; background:rgba(2,132,199,0.16); color:var(--accent-cyan); border-color:rgba(2,132,199,0.4);';
        }
      }

      return `
        <tr style="cursor:pointer;" onclick="openPlayerModalFromTeamPane('${p.name.replace(/'/g, "\\'")}', '${p.teamCode}')">
          <td style="font-weight:900; color:${rankColor}; font-size:0.88rem;">${rankBadge}</td>
          <td class="text-left">
            <div style="font-weight:800; color:var(--text-primary);">${getPlayerShortName(p.name)} <span style="font-size:0.74rem; color:var(--text-muted);">#${p.shirt}</span></div>
          </td>
          <td><span class="badge badge-league" style="${teamBadgeStyle}">${p.teamCode}</span></td>
          <td style="color:var(--text-muted); font-size:0.78rem;">${p.position}</td>
          <td>${p.matches_played} Maç / ${p.sets_played} Set</td>
          <td class="text-right" style="font-weight:900; color:${catDef.color}; font-family:var(--font-heading); font-size:0.98rem; padding-right:1rem;">
            ${catDef.valFormatter(p)}
          </td>
        </tr>
      `;
    }).join('');
  };

  if (t1El) t1El.addEventListener('change', (e) => { modalState.team1 = e.target.value; renderModalRows(); });
  if (t2El) t2El.addEventListener('change', (e) => { modalState.team2 = e.target.value; renderModalRows(); });
  if (posEl) posEl.addEventListener('change', (e) => { modalState.pos = e.target.value; renderModalRows(); });
  if (searchInput) searchInput.addEventListener('input', (e) => { modalState.query = e.target.value; renderModalRows(); });
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      modalState.team1 = 'all';
      modalState.team2 = 'all';
      modalState.pos = 'all';
      modalState.minSets = 0;
      if (t1El) t1El.value = 'all';
      if (t2El) t2El.value = 'all';
      if (posEl) posEl.value = 'all';
      renderModalRows();
    });
  }

  renderModalRows();
  openModal(modal);
}

function renderLeagueStatsView() {
  const container = document.getElementById('leagueLeadersGrid');
  if (!container) return;

  initLeagueStatsFilterControls();

  const f = window._lsFilters;
  const allPlayersRaw = getAllLeaguePlayersStats();
  const filteredPool = allPlayersRaw.filter(p => matchesLeagueStatsFilters(p, f));

  const isTwoTeam = f.team !== 'all' && f.team2 !== 'all' && f.team !== f.team2;
  const isFiltered = f.category !== 'all' || f.team !== 'all' || f.team2 !== 'all' || f.pos !== 'all' || (f.minSets || 0) > 0;
  const resetBtn = document.getElementById('lsResetFiltersBtn');
  if (resetBtn) resetBtn.style.display = isFiltered ? 'inline-flex' : 'none';

  const statusEl = document.getElementById('lsActiveFilterStatus');
  if (statusEl) {
    if (f.team !== 'all' || f.team2 !== 'all' || f.pos !== 'all' || f.minSets > 0) {
      const parts = [];
      if (isTwoTeam) {
        parts.push(`⚔️ ${getTeamShortName(getTeamMeta(f.team))} vs ${getTeamShortName(getTeamMeta(f.team2))}`);
      } else if (f.team !== 'all') {
        parts.push(`🛡️ ${getTeamShortName(getTeamMeta(f.team))}`);
      }
      if (f.pos !== 'all') parts.push(`👤 ${f.pos}`);
      if (f.minSets > 0) parts.push(`📊 Min ${f.minSets} Set`);
      statusEl.innerHTML = `<span>Aktif Filtre: <strong>${parts.join(' • ')}</strong></span><span class="ls-status-cnt">${filteredPool.length} oyuncu</span>`;
      statusEl.style.display = 'flex';
    } else {
      statusEl.style.display = 'none';
    }
  }

  const cardsDefs = [
    { key: 'points', group: 'scoring', title: 'En Skorer Oyuncular', icon: '🔥', color: 'var(--accent-gold)', list: [...filteredPool].sort((a, b) => b.points - a.points).slice(0, 5), fmt: p => `${p.points} Puan` },
    { key: 'assists', group: 'setting', title: 'Pasör Asist Krallığı', icon: '👐', color: 'var(--accent-blue)', list: [...filteredPool].filter(p => p.assists >= 1).sort((a, b) => b.assists - a.assists).slice(0, 5), fmt: p => `${p.assists} Asist` },
    { key: 'blocks', group: 'block', title: 'Blok Krallığı', icon: '🧱', color: 'var(--accent-magenta)', list: [...filteredPool].sort((a, b) => b.blocks - a.blocks).slice(0, 5), fmt: p => `${p.blocks} Blok` },
    { key: 'aces', group: 'serve', title: 'Servis Ace Liderleri', icon: '⚡', color: 'var(--accent-green)', list: [...filteredPool].sort((a, b) => b.aces - a.aces).slice(0, 5), fmt: p => `${p.aces} Ace` },
    { key: 'assists_per_set', group: 'setting', title: 'Set Başına Asist Liderleri', icon: '🎯', color: 'var(--accent-cyan)', list: [...filteredPool].filter(p => p.set_total >= 100 && p.sets_played >= 5).sort((a, b) => b.assists_per_set - a.assists_per_set).slice(0, 5), fmt: p => `${p.assists_per_set} Asist/Set` },
    { key: 'assist_pct', group: 'setting', title: 'En Verimli Pasörler (% Asist)', icon: '✨', color: 'var(--accent-green)', list: [...filteredPool].filter(p => p.set_total >= 150 && (p.position || '').toLowerCase().includes('pasör') && !(p.position || '').toLowerCase().includes('çapraz')).sort((a, b) => b.assist_pct - a.assist_pct).slice(0, 5), fmt: p => `%${p.assist_pct}` },
    { key: 'points_per_set', group: 'scoring', title: 'Set Başına Sayı Liderleri', icon: '📈', color: 'var(--accent-cyan)', list: [...filteredPool].filter(p => p.sets_played >= 1).sort((a, b) => b.points_per_set - a.points_per_set).slice(0, 5), fmt: p => `${p.points_per_set} Sayı/Set` },
    { key: 'blocks_per_set', group: 'block', title: 'Set Başına Blok Liderleri', icon: '🛡️', color: '#ec4899', list: [...filteredPool].filter(p => p.sets_played >= 1).sort((a, b) => b.blocks_per_set - a.blocks_per_set).slice(0, 5), fmt: p => `${p.blocks_per_set} Blok/Set` },
    { key: 'aces_per_set', group: 'serve', title: 'Set Başına Ace Liderleri', icon: '🎯', color: '#10b981', list: [...filteredPool].filter(p => p.sets_played >= 1).sort((a, b) => b.aces_per_set - a.aces_per_set).slice(0, 5), fmt: p => `${p.aces_per_set} Ace/Set` },
    { key: 'digs', group: 'defense', title: 'En Fazla Dig (Savunma)', icon: '🛡️', color: 'var(--accent-blue)', list: [...filteredPool].sort((a, b) => b.digs - a.digs).slice(0, 5), fmt: p => `${p.digs} Dig (%${p.dig_pct})` },
    { key: 'reception', group: 'defense', title: 'En İyi Manşet Karşılayanlar', icon: '🏐', color: 'var(--accent-cyan)', list: [...filteredPool].filter(isEligibleForReceptionLeaderboard).sort((a, b) => b.rec_pos_pct - a.rec_pos_pct).slice(0, 5), fmt: p => `%${p.rec_pos_pct} PM (${p.rec_pos}/${p.rec_total})` },
    { key: 'attack', group: 'attack', title: 'En Yüksek Hücum Yüzdesi', icon: '⚔️', color: 'var(--accent-gold)', list: [...filteredPool].filter(p => p.attacks >= 15).sort((a, b) => b.kill_pct - a.kill_pct).slice(0, 5), fmt: p => `%${p.kill_pct} Kill` }
  ];

  const visibleCards = f.category === 'all' ? cardsDefs : cardsDefs.filter(c => c.group === f.category);

  const renderLeaderCard = (c) => {
    const items = c.list.length > 0
      ? c.list.map((p, idx) => {
          const teamTagColor = isTwoTeam
            ? (p.teamCode === f.team ? 'var(--accent-gold)' : 'var(--accent-cyan)')
            : 'var(--text-muted)';
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:0.6rem 0; border-bottom:1px solid var(--border-subtle); cursor:pointer;" onclick="openPlayerModalFromTeamPane('${p.name.replace(/'/g, "\\'")}', '${p.teamCode}')">
              <div style="display:flex; align-items:center; gap:0.6rem; min-width:0;">
                <span style="font-weight:900; color:${c.color}; font-size:0.9rem; min-width:22px;">#${idx + 1}</span>
                <div style="min-width:0;">
                  <div style="font-weight:800; color:var(--text-primary); font-size:0.9rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${getPlayerShortName(p.name)}</div>
                  <span style="font-size:0.72rem; color:${teamTagColor}; font-weight:${isTwoTeam ? '800' : '500'};">${p.teamCode}</span><span style="font-size:0.72rem; color:var(--text-muted);"> • ${p.position}</span>
                </div>
              </div>
              <span style="font-weight:900; color:${c.color}; font-size:0.98rem; font-family:var(--font-heading); white-space:nowrap; margin-left:0.5rem;">${c.fmt(p)}</span>
            </div>
          `;
        }).join('')
      : `<div style="padding:1.25rem 0.5rem; text-align:center; color:var(--text-muted); font-size:0.82rem;">Seçili filtreye uygun oyuncu bulunamadı.</div>`;

    return `
      <div class="card glass-card">
        <div class="card-header" style="cursor:pointer; display:flex; justify-content:space-between; align-items:center;" onclick="openFullLeaderboardModal('${c.key}')">
          <h3 class="card-title">${c.icon} ${c.title}</h3>
          <span style="font-size:0.75rem; color:var(--accent-blue); font-weight:700; white-space:nowrap;">Tüm Liste →</span>
        </div>
        <div class="card-body">
          ${items}
          ${c.list.length > 0 ? `
            <button class="btn btn-sm" style="width:100%; margin-top:0.75rem; background:rgba(59,130,246,0.1); color:var(--accent-cyan); border:1px solid rgba(0,240,255,0.25); font-weight:800; font-size:0.8rem; border-radius:6px; padding:0.45rem; cursor:pointer;" onclick="openFullLeaderboardModal('${c.key}')">
              Tüm Sıralamayı Gör →
            </button>
          ` : ''}
        </div>
      </div>
    `;
  };

  container.innerHTML = visibleCards.map(renderLeaderCard).join('');

  renderLeagueTeamStatsTable();
}

window._leagueTeamSortCol = 'kill_pct';
window._leagueTeamSortAsc = false;
window._tcState = {
  team1: 'FB',
  team2: 'VAK',
  pos: 'all',
  metric: 'points'
};

window.switchLeagueStatsMode = function(mode) {
  const playersGrid = document.getElementById('leagueLeadersGrid');
  const filterBar = document.getElementById('leagueStatsFilterBar');
  const teamsBox = document.getElementById('leagueTeamStatsContainer');
  const compareBox = document.getElementById('leagueCompareTeamsContainer');
  const btnP = document.getElementById('btnLeagueStatsPlayers');
  const btnT = document.getElementById('btnLeagueStatsTeams');
  const btnC = document.getElementById('btnLeagueStatsCompare');
  if (!playersGrid || !teamsBox) return;

  [btnP, btnT, btnC].forEach(b => b && b.classList.remove('active'));

  if (mode === 'teams') {
    playersGrid.style.display = 'none';
    if (filterBar) filterBar.style.display = 'none';
    teamsBox.style.display = 'block';
    if (compareBox) compareBox.style.display = 'none';
    if (btnT) btnT.classList.add('active');
    renderLeagueTeamStatsTable();
  } else if (mode === 'compare') {
    playersGrid.style.display = 'none';
    if (filterBar) filterBar.style.display = 'none';
    teamsBox.style.display = 'none';
    if (compareBox) compareBox.style.display = 'block';
    if (btnC) btnC.classList.add('active');
    renderLeagueTeamCompareView();
  } else {
    playersGrid.style.display = 'grid';
    if (filterBar) filterBar.style.display = 'block';
    teamsBox.style.display = 'none';
    if (compareBox) compareBox.style.display = 'none';
    if (btnP) btnP.classList.add('active');
  }
};

window.swapCompareTeams = function() {
  const tmp = window._tcState.team1;
  window._tcState.team1 = window._tcState.team2;
  window._tcState.team2 = tmp;
  renderLeagueTeamCompareView();
};

window.setTeamCompareFilter = function(key, val) {
  window._tcState[key] = val;
  renderLeagueTeamCompareView();
};

function getAggregatedTeamsMetricsMap() {
  const teamMap = new Map();
  if (!window.EMBEDDED_STATS) return teamMap;

  Object.values(window.EMBEDDED_STATS).forEach(m => {
    if (!m || !m.team_stats) return;
    const setsCount = Math.max((m.sets && m.sets.length) || 3, 1);
    ['home', 'away'].forEach(side => {
      const tObj = side === 'home' ? m.home_team : m.away_team;
      const code = getTeamCode(tObj);
      const ts = m.team_stats[side];
      if (!code || !ts) return;
      if (!teamMap.has(code)) {
        teamMap.set(code, {
          code,
          meta: getTeamMeta(code),
          matches: 0, sets: 0,
          kills: 0, attacks: 0, attErr: 0, attBlk: 0,
          aces: 0, srvTotal: 0,
          blocks: 0,
          recPos: 0, recTotal: 0,
          digs: 0, digTotal: 0,
          assists: 0, setTotal: 0
        });
      }
      const a = teamMap.get(code);
      a.matches += 1;
      a.sets += setsCount;
      a.kills += (ts.attack && ts.attack.kills) || 0;
      a.attacks += (ts.attack && ts.attack.total) || 0;
      a.attErr += (ts.attack && ts.attack.errors) || 0;
      a.attBlk += (ts.attack && ts.attack.blocked) || 0;
      a.aces += (ts.serve && ts.serve.aces) || 0;
      a.srvTotal += (ts.serve && ts.serve.total) || 0;
      a.blocks += (ts.block && ts.block.points) || 0;
      a.recPos += (ts.reception && ts.reception.pos) || 0;
      a.recTotal += (ts.reception && ts.reception.total) || 0;
      a.digs += ts.digs || 0;
      a.digTotal += ts.dig_total || 0;
      a.assists += (ts.setting && ts.setting.assists) || 0;
      a.setTotal += (ts.setting && ts.setting.total) || 0;
    });
  });

  const out = new Map();
  teamMap.forEach((t, code) => {
    const gds = getTeamGdsStats(code);
    out.set(code, {
      ...t,
      name: t.meta.short_name || t.meta.name || code,
      kill_pct: t.attacks > 0 ? parseFloat(((t.kills / t.attacks) * 100).toFixed(1)) : 0,
      eff_pct: t.attacks > 0 ? parseFloat((((t.kills - t.attErr - t.attBlk) / t.attacks) * 100).toFixed(1)) : 0,
      blocks_per_set: t.sets > 0 ? parseFloat((t.blocks / t.sets).toFixed(2)) : 0,
      aces_per_set: t.sets > 0 ? parseFloat((t.aces / t.sets).toFixed(2)) : 0,
      rec_pos_pct: t.recTotal > 0 ? parseFloat(((t.recPos / t.recTotal) * 100).toFixed(1)) : 0,
      dig_pct: t.digTotal > 0 ? parseFloat(((t.digs / t.digTotal) * 100).toFixed(1)) : 0,
      assists_per_set: t.sets > 0 ? parseFloat((t.assists / t.sets).toFixed(2)) : 0,
      gds_pct: parseFloat(gds.successRate) || 0,
      gds_str: `${gds.right}/${gds.total}`
    });
  });
  return out;
}

function renderLeagueTeamCompareView() {
  const container = document.getElementById('leagueCompareTeamsContainer');
  if (!container) return;

  const sortedTeams = getSortedTeamsOptionList();
  const st = window._tcState;
  const t1Meta = getTeamMeta(st.team1);
  const t2Meta = getTeamMeta(st.team2);
  const t1Name = getTeamShortName(t1Meta);
  const t2Name = getTeamShortName(t2Meta);

  const metricsDefs = [
    { key: 'points', lbl: '🔥 Sayı', getVal: p => p.points || 0, fmt: p => `${p.points} Sayı`, sub: p => `${p.points_per_set}/set • %${p.kill_pct} Kill` },
    { key: 'points_per_set', lbl: '📈 Sayı/Set', getVal: p => p.points_per_set || 0, fmt: p => `${p.points_per_set}/set`, sub: p => `${p.points} Sayı (${p.sets_played} Set)` },
    { key: 'kill_pct', lbl: '⚔️ Hücum %', getVal: p => p.attacks >= 10 ? (p.kill_pct || 0) : -1, fmt: p => `%${p.kill_pct}`, sub: p => `${p.kills}/${p.attacks} Hücum`, filter: p => p.attacks >= 10 },
    { key: 'assists', lbl: '👐 Asist', getVal: p => p.assists || 0, fmt: p => `${p.assists} Asist`, sub: p => `${p.assists_per_set}/set • %${p.assist_pct}`, filter: p => (p.assists || 0) >= 1 },
    { key: 'blocks', lbl: '🧱 Blok', getVal: p => p.blocks || 0, fmt: p => `${p.blocks} Blok`, sub: p => `${p.blocks_per_set} Blok/Set` },
    { key: 'aces', lbl: '⚡ Ace', getVal: p => p.aces || 0, fmt: p => `${p.aces} Ace`, sub: p => `${p.aces_per_set} Ace/Set` },
    { key: 'reception', lbl: '🏐 Manşet %', getVal: p => p.rec_pos_pct || 0, fmt: p => `%${p.rec_pos_pct} PM`, sub: p => `${p.rec_pos}/${p.rec_total} (%${p.rec_perf_pct} MM)`, filter: p => p.rec_total >= 15 },
    { key: 'digs', lbl: '🛡️ Dig', getVal: p => p.digs || 0, fmt: p => `${p.digs} Dig`, sub: p => `%${p.dig_pct} Başarı` }
  ];

  const activeMetric = metricsDefs.find(m => m.key === st.metric) || metricsDefs[0];

  const posOptions = [
    { key: 'all', lbl: 'Tüm Mevkiler' },
    { key: 'Smaçör', lbl: 'Smaçör' },
    { key: 'Pasör Çaprazı', lbl: 'P. Çaprazı' },
    { key: 'Orta Oyuncu', lbl: 'Orta' },
    { key: 'Pasör', lbl: 'Pasör' },
    { key: 'Libero', lbl: 'Libero' }
  ];

  const allPlayers = getAllLeaguePlayersStats();
  let bothPlayers = allPlayers.filter(p => (p.teamCode === st.team1 || p.teamCode === st.team2) && matchesLeagueStatsFilters(p, { team: 'all', pos: st.pos, minSets: 0 }));
  if (activeMetric.filter) {
    bothPlayers = bothPlayers.filter(activeMetric.filter);
  }
  bothPlayers.sort((a, b) => activeMetric.getVal(b) - activeMetric.getVal(a));

  const maxVal = bothPlayers.length > 0 ? Math.max(activeMetric.getVal(bothPlayers[0]), 0.001) : 1;

  // Team vs Team averages
  const teamsMap = getAggregatedTeamsMetricsMap();
  const tm1 = teamsMap.get(st.team1);
  const tm2 = teamsMap.get(st.team2);

  const teamBars = (tm1 && tm2) ? [
    { lbl: '⚔️ Hücum Başarısı', v1: tm1.kill_pct, v2: tm2.kill_pct, fmt: v => `%${v}` },
    { lbl: '📈 Hücum Verimliliği', v1: tm1.eff_pct, v2: tm2.eff_pct, fmt: v => `%${v}` },
    { lbl: '🧱 Blok / Set', v1: tm1.blocks_per_set, v2: tm2.blocks_per_set, fmt: v => `${v}` },
    { lbl: '⚡ Ace / Set', v1: tm1.aces_per_set, v2: tm2.aces_per_set, fmt: v => `${v}` },
    { lbl: '🏐 Pozitif Manşet', v1: tm1.rec_pos_pct, v2: tm2.rec_pos_pct, fmt: v => `%${v}` },
    { lbl: '🛡️ Savunma (Dig %)', v1: tm1.dig_pct, v2: tm2.dig_pct, fmt: v => `%${v}` },
    { lbl: '👐 Asist / Set', v1: tm1.assists_per_set, v2: tm2.assists_per_set, fmt: v => `${v}` },
    { lbl: '🎥 GDS Haklılık', v1: tm1.gds_pct, v2: tm2.gds_pct, fmt: v => `%${v}` }
  ] : [];

  const t1Opts = sortedTeams.map(t => `<option value="${t.code}"${t.code === st.team1 ? ' selected' : ''}>${t.name}</option>`).join('');
  const t2Opts = sortedTeams.map(t => `<option value="${t.code}"${t.code === st.team2 ? ' selected' : ''}>${t.name}</option>`).join('');

  container.innerHTML = `
    <!-- 2-Team Picker Bar -->
    <div class="card glass-card mb-4 tc-picker-card">
      <div class="tc-picker-row">
        <div class="tc-pick-side is-t1">
          ${getTeamLogoHTML(t1Meta, 'sm')}
          <select id="tcTeam1Select" class="ls-select tc-team-select" onchange="setTeamCompareFilter('team1', this.value)">
            ${t1Opts}
          </select>
        </div>

        <button type="button" class="tc-swap-btn" onclick="swapCompareTeams()" title="Takımları Değiştir">⇄</button>

        <div class="tc-pick-side is-t2">
          ${getTeamLogoHTML(t2Meta, 'sm')}
          <select id="tcTeam2Select" class="ls-select tc-team-select" onchange="setTeamCompareFilter('team2', this.value)">
            ${t2Opts}
          </select>
        </div>
      </div>
    </div>

    <!-- SECTION 1: TWO TEAMS PLAYERS HEAD-TO-HEAD -->
    <div class="card glass-card mb-4">
      <div class="card-header" style="flex-wrap:wrap; gap:0.45rem;">
        <div>
          <h3 class="card-title">⚔️ ${t1Name} vs ${t2Name} — Oyuncu Karşılaştırması</h3>
          <span style="font-size:0.75rem; color:var(--text-muted);">İki takımın oyuncuları seçili mevki ve istatistiğe göre tek listede sıralanır</span>
        </div>
        <div class="tc-legend-pills">
          <span class="tc-leg is-t1">● ${t1Name}</span>
          <span class="tc-leg is-t2">● ${t2Name}</span>
        </div>
      </div>
      <div class="card-body">
        <div class="ls-cat-pills mb-2" style="margin-bottom:0.5rem;">
          ${posOptions.map(o => `<button type="button" class="ls-cat-pill${st.pos === o.key ? ' active' : ''}" onclick="setTeamCompareFilter('pos', '${o.key}')">${o.lbl}</button>`).join('')}
        </div>
        <div class="ls-cat-pills" style="margin-bottom:0.85rem;">
          ${metricsDefs.map(m => `<button type="button" class="ls-cat-pill tc-metric-pill${st.metric === m.key ? ' active' : ''}" onclick="setTeamCompareFilter('metric', '${m.key}')">${m.lbl}</button>`).join('')}
        </div>

        <div class="tc-players-list">
          ${bothPlayers.length > 0 ? bothPlayers.map((p, idx) => {
            const isT1 = p.teamCode === st.team1;
            const val = activeMetric.getVal(p);
            const pct = Math.min(Math.max((val / maxVal) * 100, 4), 100);
            const rankStr = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `#${idx + 1}`));
            const cleanName = (p.name || '').replace(/'/g, "\\'");
            return `
              <div class="tc-player-row ${isT1 ? 'is-t1' : 'is-t2'}" onclick="openPlayerModalFromTeamPane('${cleanName}', '${p.teamCode}')">
                <div class="tc-pr-top">
                  <div class="tc-pr-left">
                    <span class="tc-pr-rank">${rankStr}</span>
                    <span class="tc-pr-team ${isT1 ? 'is-t1' : 'is-t2'}">${p.teamCode}</span>
                    <div class="tc-pr-info">
                      <strong>${getPlayerShortName(p.name)}</strong>
                      <span>#${p.shirt} • ${p.position}</span>
                    </div>
                  </div>
                  <div class="tc-pr-right">
                    <div class="tc-pr-val-wrap">
                      <strong class="tc-pr-val ${isT1 ? 'is-t1' : 'is-t2'}">${activeMetric.fmt(p)}</strong>
                      <small>${activeMetric.sub(p)}</small>
                    </div>
                    <button type="button" class="tc-pr-vs-btn" title="Oyuncu Karşılaştır" onclick="event.stopPropagation(); openPlayerCompareModal('${cleanName}', '${p.teamCode}')">⚔️</button>
                  </div>
                </div>
                <div class="tc-pr-bar-track">
                  <div class="tc-pr-bar-fill ${isT1 ? 'is-t1' : 'is-t2'}" style="width:${pct.toFixed(1)}%;"></div>
                </div>
              </div>
            `;
          }).join('') : `<div style="text-align:center; padding:1.75rem; color:var(--text-muted); font-size:0.84rem;">Bu mevki ve istatistik kriterine uygun oyuncu bulunamadı.</div>`}
        </div>
      </div>
    </div>

    <!-- SECTION 2: TEAM VS TEAM AVERAGES -->
    ${teamBars.length > 0 ? `
      <div class="card glass-card">
        <div class="card-header">
          <h3 class="card-title">📊 Takım Ortalamaları Başabaş (${t1Name} vs ${t2Name})</h3>
        </div>
        <div class="card-body">
          <div class="tc-team-bars">
            ${teamBars.map(b => {
              const mx = Math.max(b.v1, b.v2, 0.001);
              const w1 = Math.min(Math.max((b.v1 / mx) * 100, 6), 100);
              const w2 = Math.min(Math.max((b.v2 / mx) * 100, 6), 100);
              const win1 = b.v1 > b.v2;
              const win2 = b.v2 > b.v1;
              return `
                <div class="tc-tb-item">
                  <div class="tc-tb-head">
                    <span class="tc-tb-val ${win1 ? 'is-t1' : ''}">${win1 ? '👑 ' : ''}${b.fmt(b.v1)}</span>
                    <span class="tc-tb-lbl">${b.lbl}</span>
                    <span class="tc-tb-val ${win2 ? 'is-t2' : ''}">${b.fmt(b.v2)}${win2 ? ' 👑' : ''}</span>
                  </div>
                  <div class="tc-tb-track-row">
                    <div class="tc-tb-track is-left"><div class="tc-tb-fill is-t1" style="width:${w1}%; opacity:${win1 ? '1' : '0.4'};"></div></div>
                    <div class="tc-tb-mid"></div>
                    <div class="tc-tb-track"><div class="tc-tb-fill is-t2" style="width:${w2}%; opacity:${win2 ? '1' : '0.4'};"></div></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    ` : ''}
  `;
}

window.sortLeagueTeamStats = function(col) {
  if (window._leagueTeamSortCol === col) {
    window._leagueTeamSortAsc = !window._leagueTeamSortAsc;
  } else {
    window._leagueTeamSortCol = col;
    window._leagueTeamSortAsc = (col === 'name');
  }
  renderLeagueTeamStatsTable();
};

function renderLeagueTeamStatsTable() {
  const container = document.getElementById('leagueTeamStatsContainer');
  if (!container || !window.EMBEDDED_STATS) return;

  const teamMap = new Map();
  Object.values(window.EMBEDDED_STATS).forEach(m => {
    if (!m || !m.team_stats) return;
    const setsCount = Math.max((m.sets && m.sets.length) || 3, 1);
    ['home', 'away'].forEach(side => {
      const tObj = side === 'home' ? m.home_team : m.away_team;
      const code = getTeamCode(tObj);
      const ts = m.team_stats[side];
      if (!code || !ts) return;
      if (!teamMap.has(code)) {
        teamMap.set(code, {
          code,
          meta: getTeamMeta(code),
          matches: 0, sets: 0,
          kills: 0, attacks: 0, attErr: 0, attBlk: 0,
          aces: 0, srvTotal: 0,
          blocks: 0,
          recPos: 0, recTotal: 0,
          digs: 0, digTotal: 0,
          assists: 0, setTotal: 0
        });
      }
      const a = teamMap.get(code);
      a.matches += 1;
      a.sets += setsCount;
      a.kills += (ts.attack && ts.attack.kills) || 0;
      a.attacks += (ts.attack && ts.attack.total) || 0;
      a.attErr += (ts.attack && ts.attack.errors) || 0;
      a.attBlk += (ts.attack && ts.attack.blocked) || 0;
      a.aces += (ts.serve && ts.serve.aces) || 0;
      a.srvTotal += (ts.serve && ts.serve.total) || 0;
      a.blocks += (ts.block && ts.block.points) || 0;
      a.recPos += (ts.reception && ts.reception.pos) || 0;
      a.recTotal += (ts.reception && ts.reception.total) || 0;
      a.digs += ts.digs || 0;
      a.digTotal += ts.dig_total || 0;
      a.assists += (ts.setting && ts.setting.assists) || 0;
      a.setTotal += (ts.setting && ts.setting.total) || 0;
    });
  });

  const rows = Array.from(teamMap.values()).map(t => {
    const gds = getTeamGdsStats(t.code);
    return {
      ...t,
      name: t.meta.short_name || t.meta.name || t.code,
      kill_pct: t.attacks > 0 ? parseFloat(((t.kills / t.attacks) * 100).toFixed(1)) : 0,
      eff_pct: t.attacks > 0 ? parseFloat((((t.kills - t.attErr - t.attBlk) / t.attacks) * 100).toFixed(1)) : 0,
      blocks_per_set: t.sets > 0 ? parseFloat((t.blocks / t.sets).toFixed(2)) : 0,
      aces_per_set: t.sets > 0 ? parseFloat((t.aces / t.sets).toFixed(2)) : 0,
      rec_pos_pct: t.recTotal > 0 ? parseFloat(((t.recPos / t.recTotal) * 100).toFixed(1)) : 0,
      dig_pct: t.digTotal > 0 ? parseFloat(((t.digs / t.digTotal) * 100).toFixed(1)) : 0,
      assists_per_set: t.sets > 0 ? parseFloat((t.assists / t.sets).toFixed(2)) : 0,
      gds_pct: parseFloat(gds.successRate) || 0,
      gds_str: `${gds.right}/${gds.total}`
    };
  });

  const col = window._leagueTeamSortCol || 'kill_pct';
  const asc = window._leagueTeamSortAsc || false;
  rows.sort((a, b) => {
    if (col === 'name') return asc ? a.name.localeCompare(b.name, 'tr') : b.name.localeCompare(a.name, 'tr');
    return asc ? (a[col] - b[col]) : (b[col] - a[col]);
  });

  const th = (key, lbl) => {
    const active = col === key;
    const arrow = active ? (asc ? ' ▲' : ' ▼') : ' <span class="sort-icon-default">↕</span>';
    return `<th class="${key === 'name' ? 'text-left' : ''} sortable" onclick="sortLeagueTeamStats('${key}')">${lbl}${arrow}</th>`;
  };

  const metricCols = [
    { key: 'kill_pct', lbl: 'Hücum %', pill: '⚔️ Hücum %', render: r => `<td style="font-weight:800; color:var(--accent-gold);">%${r.kill_pct}</td>` },
    { key: 'eff_pct', lbl: 'Verimlilik %', pill: '📈 Verimlilik', render: r => `<td style="font-weight:700;">%${r.eff_pct}</td>` },
    { key: 'blocks_per_set', lbl: 'Blok/Set', pill: '🧱 Blok/Set', render: r => `<td style="font-weight:800; color:var(--accent-magenta);">${r.blocks_per_set}</td>` },
    { key: 'aces_per_set', lbl: 'Ace/Set', pill: '⚡ Ace/Set', render: r => `<td style="font-weight:800; color:var(--accent-green);">${r.aces_per_set}</td>` },
    { key: 'rec_pos_pct', lbl: 'Manşet %', pill: '🏐 Manşet %', render: r => `<td style="font-weight:800; color:var(--accent-cyan);">%${r.rec_pos_pct}</td>` },
    { key: 'dig_pct', lbl: 'Dig %', pill: '🛡️ Dig %', render: r => `<td style="font-weight:700;">%${r.dig_pct}</td>` },
    { key: 'assists_per_set', lbl: 'Asist/Set', pill: '👐 Asist/Set', render: r => `<td style="font-weight:800; color:var(--accent-blue);">${r.assists_per_set}</td>` },
    { key: 'gds_pct', lbl: 'GDS %', pill: '🎥 GDS %', render: r => `<td style="font-weight:700;">%${r.gds_pct} <small style="color:var(--text-muted);">(${r.gds_str})</small></td>` }
  ];

  // Move actively sorted metric column first (right next to Team) so it's immediately visible on mobile
  const activeColObj = metricCols.find(c => c.key === col);
  const orderedCols = activeColObj
    ? [activeColObj, ...metricCols.filter(c => c.key !== col)]
    : metricCols;

  const quickSortPills = metricCols
    .map(p => `<button type="button" class="ls-cat-pill${col === p.key ? ' active' : ''}" onclick="sortLeagueTeamStats('${p.key}')">${p.pill}</button>`)
    .join('');

  container.innerHTML = `
    <div class="card glass-card">
      <div class="card-header" style="flex-wrap:wrap; gap:0.35rem;">
        <h3 class="card-title">🛡️ Takım İstatistik Sıralamaları</h3>
        <span style="font-size:0.74rem; color:var(--text-muted);">Kriter seçerek 14 takımı sıralayın</span>
      </div>
      <div class="card-body">
        <div class="ls-team-sort-pills">${quickSortPills}</div>
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:42px;">#</th>
                ${th('name', 'Takım')}
                ${orderedCols.map(c => th(c.key, c.lbl)).join('')}
              </tr>
            </thead>
            <tbody>
              ${rows.map((r, idx) => `
                <tr style="cursor:pointer;" onclick="selectAndLoadTeam('${r.code}')">
                  <td style="font-weight:800; color:${idx < 3 ? 'var(--accent-gold)' : 'var(--text-muted)'};">${idx + 1}</td>
                  <td class="text-left">
                    <div style="display:flex; align-items:center; gap:0.55rem;">
                      ${getTeamLogoHTML(r.meta, 'xs')}
                      <strong style="color:var(--text-primary);">${r.name}</strong>
                    </div>
                  </td>
                  ${orderedCols.map(c => c.render(r)).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderTeamsDirectoryView() {
  const container = document.getElementById('teamsDirectoryGrid');
  if (!container) return;

  const teamList = Object.values(teamsDictionary).length > 0
    ? Object.values(teamsDictionary)
    : [
        { code: 'VAK', short_name: 'VakıfBank' },
        { code: 'FB', short_name: 'Fenerbahçe Medicana' },
        { code: 'ECZ', short_name: 'Eczacıbaşı Dynavit' },
        { code: 'GS', short_name: 'Galatasaray Daikin' },
        { code: 'THY', short_name: 'Türk Hava Yolları' },
        { code: 'BJK', short_name: 'Beşiktaş' },
        { code: 'KUZ', short_name: 'Kuzeyboru' },
        { code: 'NIL', short_name: 'Nilüfer Bld.' },
        { code: 'ARS', short_name: 'Aras Kargo' },
        { code: 'ZER', short_name: 'Zeren Spor' },
        { code: 'GOZ', short_name: 'Göztepe' },
        { code: 'ILB', short_name: 'İlbank' },
        { code: 'MAN', short_name: 'Manisa BŞB' },
        { code: 'AFY', short_name: 'Afyon Bld.' }
      ];

  const uniqueTeamsMap = new Map();
  teamList.forEach(t => {
    const code = t.code || getTeamCode(t);
    if (code && !uniqueTeamsMap.has(code)) {
      uniqueTeamsMap.set(code, t);
    }
  });

  let html = '';
  Array.from(uniqueTeamsMap.values())
    .sort((a, b) => (a.short_name || a.name || a.full_name || '').localeCompare(b.short_name || b.name || b.full_name || '', 'tr', { sensitivity: 'base' }))
    .forEach(t => {
    const code = t.code || getTeamCode(t);
    const coach = t.coach || 'Başantrenör Bilinmiyor';
    const city = t.city || 'Türkiye';

    html += `
      <div class="card glass-card team-dir-card" style="padding:1.25rem; cursor:pointer; transition:transform 0.2s ease, border-color 0.2s ease;" onclick="selectAndLoadTeam('${code}')">
        <div class="tdc-head" style="display:flex; align-items:center; gap:1rem; margin-bottom:1rem;">
          ${getTeamLogoHTML(t, 'md')}
          <div style="min-width:0; flex:1;">
            <h3 class="tdc-name" style="font-family:var(--font-heading); font-size:1.15rem; font-weight:800; color:var(--text-primary); margin:0;">${t.short_name || t.name}</h3>
            <span class="tdc-city" style="font-size:0.75rem; color:var(--accent-cyan); font-weight:700;">${code} • ${city}</span>
          </div>
          <span class="tdc-chevron" style="display:none; color:var(--accent-blue); font-weight:800; font-size:0.9rem;">→</span>
        </div>

        <div class="tdc-meta" style="font-size:0.82rem; color:var(--text-secondary); margin-bottom:1rem;">
          <div>👔 <strong>${coach}</strong></div>
          <div class="tdc-hall" style="margin-top:0.25rem;">🏟️ ${t.hall || 'Spor Salonu'}</div>
        </div>

        <div class="tdc-foot" style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border-subtle); padding-top:0.75rem; font-size:0.8rem;">
          <span style="color:var(--text-muted);">Takım Profili & Kadro</span>
          <span style="color:var(--accent-blue); font-weight:800;">İncele →</span>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

window._playersDirSortCol = 'points';
window._playersDirSortAsc = false;

window.sortLeaguePlayersTable = function(col) {
  if (window._playersDirSortCol === col) {
    window._playersDirSortAsc = !window._playersDirSortAsc;
  } else {
    window._playersDirSortCol = col;
    window._playersDirSortAsc = (col === 'name' || col === 'teamCode' || col === 'position' || col === 'shirt');
  }
  renderPlayersDirectoryView();
};

function renderPlayersDirectoryView() {
  const tableBody = document.getElementById('leaguePlayersTableBody');
  const cardsContainer = document.getElementById('playersCardsViewContainer');
  const spotlightContainer = document.getElementById('playersSpotlightGrid');
  const searchInput = document.getElementById('leaguePlayerSearchInput');
  const posSelect = document.getElementById('leaguePlayerPosSelect');
  const teamSelect = document.getElementById('leaguePlayerTeamSelect');
  const totalBadge = document.getElementById('totalPlayersBadge');

  if (!tableBody && !cardsContainer) return;

  const playersMap = new Map();

  if (window.EMBEDDED_STATS) {
    Object.values(window.EMBEDDED_STATS).forEach(m => {
      if (!m || !m.player_stats) return;

      const hCode = getTeamCode(m.home_team);
      const aCode = getTeamCode(m.away_team);

      ['home', 'away'].forEach(side => {
        const teamCode = side === 'home' ? hCode : aCode;
        const list = m.player_stats[side] || [];

        list.forEach(p => {
          if (isPlaceholderPlayer(p)) return;
          const key = p.shirt !== undefined && p.shirt !== null && p.shirt !== '' ? `${teamCode}_${p.shirt}` : `${p.name}_${teamCode}`;
          if (!playersMap.has(key)) {
            playersMap.set(key, {
              name: p.name,
              _nameCounts: {},
              shirt: p.shirt,
              teamCode: teamCode,
              position: p.position || 'Oyuncu',
              matches_played: 0,
              points: 0,
              wl: 0,
              kills: 0,
              attacks: 0,
              aces: 0,
              blocks: 0,
              assists: 0,
              digs: 0
            });
          }

          const acc = playersMap.get(key);
          if (p.name) {
            acc._nameCounts[p.name] = (acc._nameCounts[p.name] || 0) + 1;
            const bestCount = acc._nameCounts[acc.name] || 0;
            if (acc._nameCounts[p.name] > bestCount) acc.name = p.name;
          }
          acc.matches_played += 1;
          acc.points += p.points || 0;
          acc.wl += p.wl || 0;
          acc.kills += (p.attack && p.attack.kills) || 0;
          acc.attacks += (p.attack && p.attack.total) || 0;
          acc.aces += (p.serve && p.serve.aces) || 0;
          acc.blocks += (p.block && p.block.points) || 0;
          acc.assists += (p.setting && p.setting.assists) || 0;
          acc.digs += p.digs || 0;
        });
      });
    });
  }

  const allPlayers = Array.from(playersMap.values());
  allPlayers.forEach(p => {
    p.kill_pct = p.attacks > 0 ? ((p.kills / p.attacks) * 100).toFixed(1) : '0.0';
  });

  if (totalBadge) totalBadge.textContent = `${allPlayers.length} Oyuncu`;

  // Populate Team Select dropdown if needed
  if (teamSelect && teamSelect.options.length <= 1) {
    const teams = Array.from(new Set(allPlayers.map(p => p.teamCode))).sort((a, b) => a.localeCompare(b, 'tr'));
    teams.forEach(tCode => {
      const opt = document.createElement('option');
      opt.value = tCode;
      opt.textContent = `${tCode} Takımı`;
      teamSelect.appendChild(opt);
    });
  }

  // Render Top Spotlight Leaders Cards
  if (spotlightContainer && allPlayers.length > 0) {
    const topScorer = [...allPlayers].sort((a, b) => b.points - a.points)[0];
    const topBlocker = [...allPlayers].sort((a, b) => b.blocks - a.blocks)[0];
    const topServer = [...allPlayers].sort((a, b) => b.aces - a.aces)[0];
    const topAttacker = [...allPlayers].filter(p => p.attacks >= 15).sort((a, b) => b.kill_pct - a.kill_pct)[0];

    const crownLabel = activeLeague === 'efeler' ? 'KRALI' : 'KRALİÇESİ';
    const spotlightItems = [
      { badge: `🔥 SAYI ${crownLabel}`, player: topScorer, val: `${topScorer.points} Sayı`, color: 'var(--accent-gold)' },
      { badge: `🧱 BLOK ${crownLabel}`, player: topBlocker, val: `${topBlocker.blocks} Blok`, color: 'var(--accent-magenta)' },
      { badge: `⚡ ACE ${crownLabel}`, player: topServer, val: `${topServer.aces} Ace`, color: 'var(--accent-green)' },
      { badge: '⚔️ HÜCUM LİDERİ', player: topAttacker, val: `%${topAttacker.kill_pct} Kill`, color: 'var(--accent-cyan)' }
    ];

    spotlightContainer.innerHTML = spotlightItems.map(item => {
      if (!item.player) return '';
      const p = item.player;
      return `
        <div class="mvp-card-modern" onclick="openPlayerModalFromTeamPane('${p.name.replace(/'/g, "\\'")}', '${p.teamCode}')">
          <div class="mvp-card-header">
            <span class="mvp-badge-pill" style="background:rgba(255, 199, 0, 0.12); color:${item.color}; border:1px solid ${item.color};">${item.badge}</span>
            <span class="badge badge-league">${p.teamCode}</span>
          </div>
          <div class="mvp-player-block">
            <div class="mvp-player-name-row">
              <span class="mvp-shirt-badge">#${p.shirt}</span>
              <h3 class="mvp-player-fullname">${getPlayerShortName(p.name)}</h3>
            </div>
            <div class="mvp-pos-tag-row">
              <span class="mvp-pos-badge">${p.position}</span>
            </div>
          </div>
          <div class="mvp-stat-box">
            <div class="mvp-stat-val" style="color:${item.color};">${item.val}</div>
            <div class="mvp-stat-unit">${p.matches_played} Maçta Toplam</div>
          </div>
          <div class="mvp-footer-sub">
            Profil & Detaylı İstatistikler →
          </div>
        </div>
      `;
    }).join('');
  }

  const filterAndRender = () => {
    const q = (searchInput ? searchInput.value : '').toLowerCase().trim();
    const posFilter = posSelect ? posSelect.value : 'all';
    const teamFilter = teamSelect ? teamSelect.value : 'all';
    const sortCol = window._playersDirSortCol || 'points';
    const isAsc = window._playersDirSortAsc || false;

    const filtered = allPlayers.filter(p => {
      const matchesSearch = !q || p.name.toLowerCase().includes(q) || p.shirt.toString().includes(q) || p.teamCode.toLowerCase().includes(q);
      const matchesPos = posFilter === 'all' || p.position.includes(posFilter);
      const matchesTeam = teamFilter === 'all' || p.teamCode === teamFilter;
      return matchesSearch && matchesPos && matchesTeam;
    }).sort((a, b) => {
      let valA = a[sortCol];
      let valB = b[sortCol];

      if (sortCol === 'name') {
        valA = getPlayerShortName(a.name);
        valB = getPlayerShortName(b.name);
        return isAsc ? valA.localeCompare(valB, 'tr') : valB.localeCompare(valA, 'tr');
      }

      if (typeof valA === 'string') {
        return isAsc ? valA.localeCompare(valB, 'tr') : valB.localeCompare(valA, 'tr');
      }

      valA = parseFloat(valA) || 0;
      valB = parseFloat(valB) || 0;
      return isAsc ? valA - valB : valB - valA;
    });

    // Render Cards View Grid
    if (cardsContainer) {
      if (filtered.length === 0) {
        cardsContainer.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:3rem; color:var(--text-muted);">Aramaya uygun oyuncu bulunamadı.</div>`;
      } else {
        cardsContainer.innerHTML = filtered.map(p => `
          <div class="player-directory-card" onclick="openPlayerModalFromTeamPane('${p.name.replace(/'/g, "\\'")}', '${p.teamCode}')">
            <div class="player-dir-card-header">
              <div style="display:flex; align-items:center; gap:0.6rem;">
                <div class="team-player-shirt">#${p.shirt}</div>
                <div>
                  <h4 class="player-dir-name">${getPlayerShortName(p.name)}</h4>
                  <span class="player-dir-pos">${p.position}</span>
                </div>
              </div>
              <span class="badge badge-league" onclick="event.stopPropagation(); selectAndLoadTeam('${p.teamCode}')">${p.teamCode}</span>
            </div>
            
            <div class="player-dir-stats-grid">
              ${((p.position || '').toLowerCase().includes('pasör') && !(p.position || '').toLowerCase().includes('çapraz')) ? `
                <div class="player-dir-stat-box">
                  <span class="player-dir-stat-lbl">Asist</span>
                  <span class="player-dir-stat-val" style="color:var(--accent-blue);">${p.assists}</span>
                </div>
                <div class="player-dir-stat-box">
                  <span class="player-dir-stat-lbl">Sayı</span>
                  <span class="player-dir-stat-val" style="color:var(--accent-gold);">${p.points}</span>
                </div>
                <div class="player-dir-stat-box">
                  <span class="player-dir-stat-lbl">Blok</span>
                  <span class="player-dir-stat-val" style="color:var(--accent-magenta);">${p.blocks}</span>
                </div>
                <div class="player-dir-stat-box">
                  <span class="player-dir-stat-lbl">Ace</span>
                  <span class="player-dir-stat-val" style="color:var(--accent-green);">${p.aces}</span>
                </div>
              ` : `
                <div class="player-dir-stat-box">
                  <span class="player-dir-stat-lbl">Sayı</span>
                  <span class="player-dir-stat-val" style="color:var(--accent-gold);">${p.points}</span>
                </div>
                <div class="player-dir-stat-box">
                  <span class="player-dir-stat-lbl">Hücum %</span>
                  <span class="player-dir-stat-val" style="color:var(--accent-cyan);">%${p.kill_pct}</span>
                </div>
                <div class="player-dir-stat-box">
                  <span class="player-dir-stat-lbl">Blok</span>
                  <span class="player-dir-stat-val" style="color:var(--accent-magenta);">${p.blocks}</span>
                </div>
                <div class="player-dir-stat-box">
                  <span class="player-dir-stat-lbl">Ace</span>
                  <span class="player-dir-stat-val" style="color:var(--accent-green);">${p.aces}</span>
                </div>
              `}
            </div>

            <div class="player-dir-card-actions">
              <button class="btn btn-sm btn-outline" style="flex:1; font-size:0.75rem;" onclick="event.stopPropagation(); openPlayerModalFromTeamPane('${p.name.replace(/'/g, "\\'")}', '${p.teamCode}')">
                👤 Profil
              </button>
              <button class="btn btn-sm" style="flex:1; font-size:0.75rem; background:rgba(0, 240, 255, 0.12); color:var(--accent-cyan); border:1px solid rgba(0, 240, 255, 0.3);" onclick="event.stopPropagation(); openPlayerCompareModal('${p.name.replace(/'/g, "\\'")}', '${p.teamCode}')">
                ⚔️ Karşılaştır
              </button>
            </div>
          </div>
        `).join('');
      }
    }

    // Render Table View Rows
    if (tableBody) {
      let html = '';
      filtered.forEach(p => {
        const wlSign = p.wl > 0 ? `+${p.wl}` : p.wl;
        const wlClass = p.wl > 0 ? 'var(--accent-green)' : (p.wl < 0 ? 'var(--accent-magenta)' : 'var(--text-muted)');

        html += `
          <tr style="cursor:pointer;" onclick="openPlayerModalFromTeamPane('${p.name.replace(/'/g, "\\'")}', '${p.teamCode}')">
            <td style="font-weight:800; color:var(--accent-blue);">#${p.shirt}</td>
            <td class="text-left" style="font-weight:800; color:var(--text-primary);">
              <span>${getPlayerShortName(p.name)}</span>
            </td>
            <td><span class="badge badge-league" style="font-size:0.72rem;" onclick="event.stopPropagation(); selectAndLoadTeam('${p.teamCode}')">${p.teamCode}</span></td>
            <td style="color:var(--text-muted); font-size:0.8rem;">${p.position}</td>
            <td>${p.matches_played}</td>
            <td style="font-weight:900; color:var(--accent-gold); font-family:var(--font-heading);">${p.points}</td>
            <td style="color:${wlClass}; font-weight:700;">(${wlSign})</td>
            <td>%${p.kill_pct}</td>
            <td style="color:var(--accent-green); font-weight:700;">${p.aces}</td>
            <td style="color:var(--accent-magenta); font-weight:700;">${p.blocks}</td>
            <td style="color:var(--accent-blue); font-weight:700;">${p.assists || 0}</td>
            <td>${p.digs}</td>
            <td style="text-align:center;">
              <button class="btn btn-xs mb-0" onclick="event.stopPropagation(); openPlayerCompareModal('${p.name.replace(/'/g, "\\'")}', '${p.teamCode}')" style="background:rgba(0,240,255,0.12); color:var(--accent-cyan); border:1px solid rgba(0,240,255,0.25); font-size:0.7rem; font-weight:700; padding:0.2rem 0.5rem; border-radius:6px; cursor:pointer;" title="Başka Oyuncuyla Karşılaştır">⚔️ Karşılaştır</button>
            </td>
          </tr>
        `;
      });

      tableBody.innerHTML = html || `<tr><td colspan="13" style="text-align:center; padding:2rem; color:var(--text-muted);">Aramaya uygun oyuncu bulunamadı.</td></tr>`;
    }
  };

  // Event Listeners
  if (searchInput && !searchInput.dataset.hasListener) {
    searchInput.dataset.hasListener = 'true';
    searchInput.addEventListener('input', filterAndRender);
  }

  if (posSelect && !posSelect.dataset.hasListener) {
    posSelect.dataset.hasListener = 'true';
    posSelect.addEventListener('change', filterAndRender);
  }

  if (teamSelect && !teamSelect.dataset.hasListener) {
    teamSelect.dataset.hasListener = 'true';
    teamSelect.addEventListener('change', filterAndRender);
  }

  // View Mode Toggle Listeners (Cards vs Table)
  const btnCards = document.getElementById('btnPlayerViewCards');
  const btnTable = document.getElementById('btnPlayerViewTable');
  const cardsCont = document.getElementById('playersCardsViewContainer');
  const tableCont = document.getElementById('playersTableViewContainer');

  if (btnCards && btnTable && cardsCont && tableCont) {
    btnCards.onclick = () => {
      btnCards.classList.add('active');
      btnTable.classList.remove('active');
      cardsCont.style.display = 'grid';
      tableCont.style.display = 'none';
    };

    btnTable.onclick = () => {
      btnTable.classList.add('active');
      btnCards.classList.remove('active');
      cardsCont.style.display = 'none';
      tableCont.style.display = 'block';
    };
  }

  filterAndRender();
}

/// ==========================================================================
// PLAYER COMPARISON ANALYTICS SYSTEM
// ==========================================================================

window.openPlayerCompareModal = function(p1Name, tCode1, p2Name = null) {
  const modal = document.getElementById('compareModal');
  const header = document.getElementById('compareModalHeader');
  const body = document.getElementById('compareModalBody');
  if (!modal || !header || !body) return;

  const allPlayers = getAllLeaguePlayersStats();
  if (allPlayers.length === 0) return;

  // Resolve Player 1
  let p1 = null;
  if (p1Name) {
    const clean1 = p1Name.toLowerCase().trim();
    p1 = allPlayers.find(x => x.name.toLowerCase().trim() === clean1 || getPlayerShortName(x.name).toLowerCase() === clean1);
  }
  if (!p1) p1 = allPlayers[0];

  // Resolve Player 2 if explicitly passed, otherwise default to top matching position player
  let p2 = null;
  if (p2Name) {
    const clean2 = p2Name.toLowerCase().trim();
    p2 = allPlayers.find(x => x.name.toLowerCase().trim() === clean2 || getPlayerShortName(x.name).toLowerCase() === clean2);
  }
  if (!p2 || p2.name === p1.name) {
    p2 = allPlayers.find(x => x.name !== p1.name && x.position === p1.position);
    if (!p2) p2 = allPlayers.find(x => x.name !== p1.name);
  }

  renderPlayerComparisonContent(p1, p2);
  openModal(modal);
};

function renderPlayerComparisonContent(p1, p2) {
  const header = document.getElementById('compareModalHeader');
  const body = document.getElementById('compareModalBody');
  if (!header || !body || !p1 || !p2) return;

  const allPlayers = getAllLeaguePlayersStats().sort((a,b) => getPlayerShortName(a.name).localeCompare(getPlayerShortName(b.name), 'tr'));
  const team1Meta = getTeamMeta(p1.teamCode);
  const team2Meta = getTeamMeta(p2.teamCode);

  header.innerHTML = `
    <div class="cmp-modal-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; width:100%;">
      <div style="display:flex; align-items:center; gap:0.6rem;">
        <span class="cmp-head-badge" style="background:rgba(0,240,255,0.15); color:var(--accent-cyan); padding:0.35rem 0.65rem; border-radius:9px; font-size:0.95rem; font-weight:800; flex-shrink:0;">⚔️ SCOUT</span>
        <div>
          <h3 class="cmp-head-title" style="font-family:var(--font-heading); font-size:1.25rem; font-weight:900; color:var(--text-primary); margin:0;">Oyuncu Karşılaştırma</h3>
          <span class="cmp-head-sub" style="font-size:0.76rem; color:var(--text-muted); font-weight:600;">Başabaş İstatistik & Performans Raporu</span>
        </div>
      </div>
    </div>
  `;

  const p1PtsSet = p1.sets_played > 0 ? (p1.points / p1.sets_played).toFixed(2) : '0.00';
  const p2PtsSet = p2.sets_played > 0 ? (p2.points / p2.sets_played).toFixed(2) : '0.00';

  const p1BlkSet = p1.sets_played > 0 ? (p1.blocks / p1.sets_played).toFixed(2) : '0.00';
  const p2BlkSet = p2.sets_played > 0 ? (p2.blocks / p2.sets_played).toFixed(2) : '0.00';

  const p1AceSet = p1.sets_played > 0 ? (p1.aces / p1.sets_played).toFixed(2) : '0.00';
  const p2AceSet = p2.sets_played > 0 ? (p2.aces / p2.sets_played).toFixed(2) : '0.00';

  const p1AstSet = p1.sets_played > 0 ? ((p1.assists || 0) / p1.sets_played).toFixed(2) : '0.00';
  const p2AstSet = p2.sets_played > 0 ? ((p2.assists || 0) / p2.sets_played).toFixed(2) : '0.00';

  const metrics = [
    { label: '🔥 Toplam Sayı', val1: p1.points, val2: p2.points, format: v => `${v} Puan` },
    { label: '⚡ Sayı / Set', val1: parseFloat(p1PtsSet), val2: parseFloat(p2PtsSet), format: v => `${v}` },
    { label: '🎯 Hücum Başarısı', val1: parseFloat(p1.kill_pct), val2: parseFloat(p2.kill_pct), format: v => `%${v}` },
    { label: '🎯 Toplam Kill', val1: p1.kills, val2: p2.kills, format: v => `${v} Kill` },
    { label: '👐 Toplam Asist', val1: p1.assists || 0, val2: p2.assists || 0, format: v => `${v} Asist` },
    { label: '👐 Asist / Set', val1: parseFloat(p1AstSet), val2: parseFloat(p2AstSet), format: v => `${v}` },
    { label: '🧱 Set Başına Blok', val1: parseFloat(p1BlkSet), val2: parseFloat(p2BlkSet), format: v => `${v}` },
    { label: '🧱 Toplam Blok', val1: p1.blocks, val2: p2.blocks, format: v => `${v} Blok` },
    { label: '⚡ Set Başına Ace', val1: parseFloat(p1AceSet), val2: parseFloat(p2AceSet), format: v => `${v}` },
    { label: '⚡ Toplam Ace', val1: p1.aces, val2: p2.aces, format: v => `${v} Ace` },
    { label: '🛡️ Defans (Dig)', val1: p1.digs, val2: p2.digs, format: v => `${v} Dig` },
    { label: '✨ Pozitif Manşet %', val1: parseFloat(p1.rec_pos_pct), val2: parseFloat(p2.rec_pos_pct), format: v => `%${v}` },
    { label: '✨ Mükemmel Manşet %', val1: parseFloat(p1.rec_perf_pct), val2: parseFloat(p2.rec_perf_pct), format: v => `%${v}` },
    { label: '📈 Net W/L Katkısı', val1: p1.wl, val2: p2.wl, format: v => `${v > 0 ? '+' : ''}${v}` },
    { label: '🏟️ Oynanan Maç / Set', val1: p1.sets_played, val2: p2.sets_played, format: (v, isP1) => `${isP1 ? p1.matches_played : p2.matches_played} Maç (${v} Set)` }
  ];

  let p1Wins = 0;
  let p2Wins = 0;

  metrics.forEach(m => {
    if (m.val1 > m.val2) p1Wins++;
    else if (m.val2 > m.val1) p2Wins++;
  });

  const winnerBannerText = p1Wins > p2Wins
    ? `🏆 ${getPlayerShortName(p1.name)} ${p1Wins} - ${p2Wins} ${getPlayerShortName(p2.name)} (Üstünlük Sağlıyor)`
    : (p2Wins > p1Wins
      ? `🏆 ${getPlayerShortName(p2.name)} ${p2Wins} - ${p1Wins} ${getPlayerShortName(p1.name)} (Üstünlük Sağlıyor)`
      : `🤝 ${getPlayerShortName(p1.name)} & ${getPlayerShortName(p2.name)} ${p1Wins}-${p2Wins} Tam Dengede`);

  let metricsHTML = '';
  metrics.forEach(m => {
    const maxVal = Math.max(m.val1, m.val2, 0.001);
    const p1Pct = Math.min(Math.max((m.val1 / maxVal) * 100, 4), 100);
    const p2Pct = Math.min(Math.max((m.val2 / maxVal) * 100, 4), 100);

    const p1IsWinner = m.val1 > m.val2;
    const p2IsWinner = m.val2 > m.val1;

    const p1ValStr = m.format(m.val1, true);
    const p2ValStr = m.format(m.val2, false);

    metricsHTML += `
      <div style="background:var(--bg-main); border:1px solid var(--border-subtle); padding:0.85rem 1rem; border-radius:12px; margin-bottom:0.7rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem; margin-bottom:0.45rem; font-size:0.86rem;">
          <div style="flex:1; display:flex; align-items:center; gap:0.3rem; font-weight:800; color:${p1IsWinner ? 'var(--accent-gold)' : 'var(--text-primary)'};">
            ${p1IsWinner ? '👑 ' : ''}<span>${p1ValStr}</span>
          </div>
          <div style="text-align:center; font-size:0.74rem; font-weight:800; color:var(--text-muted); text-transform:uppercase; padding:0 0.25rem;">
            ${m.label}
          </div>
          <div style="flex:1; display:flex; align-items:center; justify-content:flex-end; gap:0.3rem; font-weight:800; color:${p2IsWinner ? 'var(--accent-cyan)' : 'var(--text-primary)'}; text-align:right;">
            <span>${p2ValStr}</span>${p2IsWinner ? ' 👑' : ''}
          </div>
        </div>

        <div style="display:flex; gap:0.5rem; align-items:center;">
          <div style="flex:1; height:8px; background:var(--border-subtle); border-radius:4px; overflow:hidden; display:flex; justify-content:flex-end;">
            <div style="width:${p1Pct}%; height:100%; background:${p1IsWinner ? 'linear-gradient(90deg, #D97706, #F59E0B)' : 'var(--text-muted)'}; opacity:${p1IsWinner ? '1' : '0.35'}; border-radius:4px;"></div>
          </div>
          <div style="width:2px; height:12px; background:var(--border-strong);"></div>
          <div style="flex:1; height:8px; background:var(--border-subtle); border-radius:4px; overflow:hidden;">
            <div style="width:${p2Pct}%; height:100%; background:${p2IsWinner ? 'linear-gradient(90deg, #0284C7, #3B82F6)' : 'var(--text-muted)'}; opacity:${p2IsWinner ? '1' : '0.35'}; border-radius:4px;"></div>
          </div>
        </div>
      </div>
    `;
  });

  body.innerHTML = `
    <!-- Top Live Search Selector Bar -->
    <div class="compare-search-grid" style="background:var(--bg-main); border:1px solid var(--border-subtle); padding:1rem; border-radius:14px; margin-bottom:1.15rem;">
      
      <!-- 1. OYUNCU SEARCH BOX -->
      <div style="position:relative;">
        <label style="font-size:0.72rem; color:var(--accent-gold); font-weight:800; display:block; margin-bottom:0.35rem; text-transform:uppercase; letter-spacing:0.5px;">1. OYUNCU (ARAMA)</label>
        <div style="position:relative;">
          <input type="text" id="compareSearchP1" class="fixture-search-input" 
            style="width:100%; font-size:0.88rem; font-weight:700; padding:0.6rem 0.8rem 0.6rem 2.2rem; background:var(--bg-surface); border:1px solid var(--accent-gold); border-radius:8px; color:var(--text-primary);" 
            value="#${p1.shirt} ${getPlayerShortName(p1.name)} (${p1.teamCode})" 
            placeholder="1. Oyuncu adı, forma no veya takım ara..." autocomplete="off">
          <span style="position:absolute; left:0.7rem; top:50%; transform:translateY(-50%); color:var(--accent-gold); font-size:0.9rem;">🔍</span>
        </div>
        <div id="compareDropdownP1" style="display:none; position:absolute; top:100%; left:0; right:0; z-index:1000; background:var(--bg-surface); border:1px solid var(--accent-gold); border-radius:10px; max-height:260px; overflow-y:auto; box-shadow:var(--shadow-lg); margin-top:4px; padding:0.4rem;">
        </div>
      </div>

      <!-- VS BADGE -->
      <div class="cmp-vs-wrap" style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:0 0.2rem;">
        <span class="cmp-vs-badge" style="font-family:var(--font-heading); font-size:1.1rem; font-weight:900; color:var(--accent-gold); background:rgba(217,119,6,0.12); border:1px solid rgba(217,119,6,0.35); width:40px; height:40px; border-radius:50%; display:flex; align-items:center; justify-content:center;">VS</span>
      </div>

      <!-- 2. OYUNCU SEARCH BOX -->
      <div style="position:relative;">
        <label style="font-size:0.72rem; color:var(--accent-cyan); font-weight:800; display:block; margin-bottom:0.35rem; text-transform:uppercase; letter-spacing:0.5px;">2. OYUNCU (ARAMA)</label>
        <div style="position:relative;">
          <input type="text" id="compareSearchP2" class="fixture-search-input" 
            style="width:100%; font-size:0.88rem; font-weight:700; padding:0.6rem 0.8rem 0.6rem 2.2rem; background:var(--bg-surface); border:1px solid var(--accent-cyan); border-radius:8px; color:var(--text-primary);" 
            value="#${p2.shirt} ${getPlayerShortName(p2.name)} (${p2.teamCode})" 
            placeholder="2. Oyuncu adı, forma no veya takım ara..." autocomplete="off">
          <span style="position:absolute; left:0.7rem; top:50%; transform:translateY(-50%); color:var(--accent-cyan); font-size:0.9rem;">🔍</span>
        </div>
        <div id="compareDropdownP2" style="display:none; position:absolute; top:100%; left:0; right:0; z-index:1000; background:var(--bg-surface); border:1px solid var(--accent-cyan); border-radius:10px; max-height:260px; overflow-y:auto; box-shadow:var(--shadow-lg); margin-top:4px; padding:0.4rem;">
        </div>
      </div>
    </div>

    <!-- Players Header Comparison Cards -->
    <div class="compare-cards-grid" style="margin-bottom:1.15rem;">
      
      <!-- Player 1 Card -->
      <div class="cmp-player-card" style="background:var(--bg-main); border:1px solid var(--border-subtle); border-left:4px solid var(--accent-gold); border-radius:14px; padding:1.1rem; display:flex; align-items:center; gap:0.9rem;">
        <div class="cmp-player-shirt" style="width:52px; height:52px; flex-shrink:0; background:rgba(217,119,6,0.12); color:var(--accent-gold); border:2px solid rgba(217,119,6,0.35); border-radius:12px; display:flex; align-items:center; justify-content:center; font-family:var(--font-heading); font-size:1.45rem; font-weight:900;">
          #${p1.shirt}
        </div>
        <div style="min-width:0;">
          <div class="cmp-player-name" style="font-size:1.18rem; font-weight:900; color:var(--text-primary); font-family:var(--font-heading);">${getPlayerShortName(p1.name)}</div>
          <div class="cmp-player-full" style="font-size:0.76rem; color:var(--text-muted); margin-top:0.12rem;">${getPlayerFullName(p1.name)}</div>
          <div class="cmp-player-meta" style="display:flex; align-items:center; flex-wrap:wrap; gap:0.45rem; margin-top:0.4rem;">
            ${getTeamLogoHTML(team1Meta, 'xs')}
            <span class="cmp-player-team" style="font-size:0.78rem; font-weight:800; color:var(--accent-gold);">${getTeamShortName(team1Meta)}</span>
            <span class="badge cmp-player-pos" style="background:var(--bg-surface); border:1px solid var(--border-subtle); color:var(--text-primary); font-size:0.68rem;">${p1.position}</span>
          </div>
        </div>
      </div>

      <!-- Player 2 Card -->
      <div class="cmp-player-card" style="background:var(--bg-main); border:1px solid var(--border-subtle); border-left:4px solid var(--accent-cyan); border-radius:14px; padding:1.1rem; display:flex; align-items:center; gap:0.9rem;">
        <div class="cmp-player-shirt" style="width:52px; height:52px; flex-shrink:0; background:rgba(2,132,199,0.12); color:var(--accent-cyan); border:2px solid rgba(2,132,199,0.35); border-radius:12px; display:flex; align-items:center; justify-content:center; font-family:var(--font-heading); font-size:1.45rem; font-weight:900;">
          #${p2.shirt}
        </div>
        <div style="min-width:0;">
          <div class="cmp-player-name" style="font-size:1.18rem; font-weight:900; color:var(--text-primary); font-family:var(--font-heading);">${getPlayerShortName(p2.name)}</div>
          <div class="cmp-player-full" style="font-size:0.76rem; color:var(--text-muted); margin-top:0.12rem;">${getPlayerFullName(p2.name)}</div>
          <div class="cmp-player-meta" style="display:flex; align-items:center; flex-wrap:wrap; gap:0.45rem; margin-top:0.4rem;">
            ${getTeamLogoHTML(team2Meta, 'xs')}
            <span class="cmp-player-team" style="font-size:0.78rem; font-weight:800; color:var(--accent-cyan);">${getTeamShortName(team2Meta)}</span>
            <span class="badge cmp-player-pos" style="background:var(--bg-surface); border:1px solid var(--border-subtle); color:var(--text-primary); font-size:0.68rem;">${p2.position}</span>
          </div>
        </div>
      </div>

    </div>

    <!-- Overall Winner Score Banner -->
    <div style="background:var(--bg-main); border:1px solid var(--border-strong); padding:0.75rem 1rem; border-radius:10px; text-align:center; margin-bottom:1.15rem; font-weight:800; font-size:0.92rem; color:var(--text-primary);">
      ${winnerBannerText}
    </div>

    <!-- Stat Comparison List -->
    <div>
      ${metricsHTML}
    </div>
  `;

  // Attach dynamic live search behavior for inputs P1 and P2
  window._selectComparePlayer = function(selectedName, isP1) {
    const freshPlayers = getAllLeaguePlayersStats();
    const selP = freshPlayers.find(x => x.name === selectedName);
    if (!selP) return;

    if (isP1) {
      renderPlayerComparisonContent(selP, p2);
    } else {
      renderPlayerComparisonContent(p1, selP);
    }
  };

  const bindSearchEvents = (inputId, dropdownId, currentP, opponentP, isP1) => {
    const inputEl = document.getElementById(inputId);
    const dropdownEl = document.getElementById(dropdownId);
    if (!inputEl || !dropdownEl) return;

    const renderList = (query) => {
      const q = query.toLowerCase().trim();
      let matches = allPlayers.filter(p => p.name !== opponentP.name);

      if (q) {
        matches = matches.filter(p => {
          const shortName = getPlayerShortName(p.name).toLowerCase();
          const fullName = p.name.toLowerCase();
          const shirt = p.shirt.toString();
          const team = p.teamCode.toLowerCase();
          const pos = p.position.toLowerCase();
          return shortName.includes(q) || fullName.includes(q) || shirt.includes(q) || team.includes(q) || pos.includes(q);
        });
      }

      if (matches.length === 0) {
        dropdownEl.innerHTML = `<div style="padding:0.75rem; text-align:center; color:var(--text-muted); font-size:0.8rem;">Aramaya uygun oyuncu bulunamadı</div>`;
        dropdownEl.style.display = 'block';
        return;
      }

      const accentColor = isP1 ? 'var(--accent-gold)' : 'var(--accent-cyan)';
      const listHTML = matches.slice(0, 16).map(cand => {
        const isSelected = cand.name === currentP.name;
        const isSamePos = cand.position === currentP.position;

        return `
          <div class="cmp-dd-item${isSelected ? ' is-selected' : ''}" 
               style="padding:0.48rem 0.65rem; border-radius:8px; cursor:pointer; display:flex; align-items:center; justify-content:space-between; margin-bottom:3px; transition:all 0.15s;"
               onmousedown="window._selectComparePlayer('${cand.name.replace(/'/g, "\\'")}', ${isP1})">
            <div style="display:flex; align-items:center; gap:0.6rem;">
              <span style="font-weight:900; color:${accentColor}; font-size:0.85rem; font-family:var(--font-heading); width:28px;">#${cand.shirt}</span>
              <div>
                <div style="font-weight:800; color:var(--text-primary); font-size:0.85rem;">${getPlayerShortName(cand.name)}</div>
                <div style="font-size:0.7rem; color:var(--text-muted);">${cand.name}</div>
              </div>
            </div>
            <div style="text-align:right; font-size:0.72rem; color:var(--text-muted);">
              <div style="font-weight:700; color:var(--text-primary);">${cand.teamCode}</div>
              <div style="font-size:0.68rem; color:${isSamePos ? accentColor : 'var(--text-muted)'};">${cand.position}</div>
            </div>
          </div>
        `;
      }).join('');

      dropdownEl.innerHTML = listHTML;
      dropdownEl.style.display = 'block';
    };

    inputEl.addEventListener('focus', () => {
      inputEl.select();
      renderList('');
    });

    inputEl.addEventListener('input', (e) => {
      renderList(e.target.value);
    });
  };

  bindSearchEvents('compareSearchP1', 'compareDropdownP1', p1, p2, true);
  bindSearchEvents('compareSearchP2', 'compareDropdownP2', p2, p1, false);

  if (!window._compareClickOutsideBound) {
    window._compareClickOutsideBound = true;
    document.addEventListener('click', (e) => {
      const dd1 = document.getElementById('compareDropdownP1');
      const dd2 = document.getElementById('compareDropdownP2');
      const in1 = document.getElementById('compareSearchP1');
      const in2 = document.getElementById('compareSearchP2');

      if (dd1 && in1 && !in1.contains(e.target) && !dd1.contains(e.target)) dd1.style.display = 'none';
      if (dd2 && in2 && !in2.contains(e.target) && !dd2.contains(e.target)) dd2.style.display = 'none';
    });
  }
}


