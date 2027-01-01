// Egyptian cup competitions from 365Scores' public web API — the same free, keyless feed the TV script already uses.
// Covers the whole season: qualification rounds, round of 32, round of 16, then the quarter-finals and semi-finals
// as 365Scores publishes them, plus the Egyptian Super Cup. Arabic names come from langId=27.
// Fails soft: returns [] on any problem.
const COMPS = [
  { id: 553, code: 'EGYCUP', name: 'كأس مصر' },
  { id: 5595, code: 'EGYSC', name: 'كأس السوبر المصري' },
];
const BASE = 'https://webws.365scores.com/web';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const SINCE = Date.parse('2026-08-01T00:00:00Z'); // current season only; older editions are not fixtures
const log = (...a) => console.log('[egycup]', ...a);

// 365Scores carries a couple of odd Arabic names; keep the ones people use.
const NAME_FIX = {
  'منتخب السويس بتروجت': 'بتروجت',
  'البنك الاهلي': 'البنك الأهلي',
};

const STATUS_BY_GROUP = { 1: 'SCHEDULED', 2: 'SCHEDULED', 3: 'LIVE', 4: 'FINISHED', 5: 'POSTPONED', 6: 'CANCELLED' };

function status(g) {
  const t = String(g.statusText || '');
  if (/ملغ|ألغ|الغيت/.test(t)) return 'CANCELLED';
  if (/تأجل|مؤجل/.test(t)) return 'POSTPONED';
  if (/مباشر|جارية|شوط/.test(t)) return 'LIVE';
  return STATUS_BY_GROUP[g.statusGroup] || 'SCHEDULED';
}

const crest = (c) => (c && c.id
  ? `https://imagecache.365scores.com/image/upload/f_png,w_64,h_64,c_limit,q_auto:eco,dpr_2,d_Competitors:default1.png/v${c.imageVersion || 1}/Competitors/${c.id}`
  : '');

async function get(path) {
  const res = await fetch(`${BASE}/${path}`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'ar,en;q=0.8', Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`${path.split('?')[0]} -> ${res.status}`);
  return res.json();
}

const side = (c) => {
  const raw = String(c?.name || '').trim();
  const ar = NAME_FIX[raw] || raw;
  return { name: ar, short: ar, tla: String(c?.symbolicName || '').slice(0, 3), name_ar: ar, crest: crest(c) };
};
const scoreOf = (c) => { const n = Number(c?.score); return Number.isFinite(n) && n >= 0 ? n : null; };

export async function getEgyptCupMatches() {
  const out = [];
  const seen = new Set();
  for (const C of COMPS) {
    for (const ep of ['games/results', 'games/fixtures']) {
      let j;
      try {
        j = await get(`${ep}/?appTypeId=5&langId=27&timezoneName=Africa/Cairo&userCountryId=131&competitions=${C.id}`);
      } catch (e) { log('fail', C.code, ep, e.message); continue; }
      for (const g of j.games || []) {
        if (!g || !g.id || !g.homeCompetitor || !g.awayCompetitor || seen.has(g.id)) continue;
        const t = Date.parse(g.startTime);
        if (!Number.isFinite(t) || t < SINCE) continue;
        seen.add(g.id);
        const st = status(g);
        out.push({
          id: 'egc-' + g.id,
          competition: { code: C.code, name: C.name },
          utc_date: new Date(g.startTime).toISOString(),
          status: st,
          home: side(g.homeCompetitor),
          away: side(g.awayCompetitor),
          score: { home: st === 'SCHEDULED' ? null : scoreOf(g.homeCompetitor), away: st === 'SCHEDULED' ? null : scoreOf(g.awayCompetitor) },
          venue: g.fieldName || g.venueName || '',
          round: String(g.stageName || '').trim(),
        });
      }
    }
  }
  log(`matches ${out.length}`);
  return out;
}
