// Hadaf extras job: players (top scorers/assists), team form (last 5), transfers news (Arabic).
// Writes data/players.json, data/form.json, data/transfers.json. Node 20+, no dependencies.
// Every step fails soft and keeps the old file. Football-data calls are throttled (free plan: 10/min)
// and only refreshed when the old file is stale, so the 30-minute job stays inside the quota.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const FD_KEY = process.env.FOOTBALL_DATA_KEY || '';
const COMPS = ['PL', 'PD', 'SA', 'BL1', 'FL1', 'CL'];
const AR = { PL: 'الدوري الإنجليزي الممتاز', PD: 'الدوري الإسباني', SA: 'الدوري الإيطالي', BL1: 'الدوري الألماني', FL1: 'الدوري الفرنسي', CL: 'دوري أبطال أوروبا' };
const PLAYERS_EVERY_MIN = 170, FORM_EVERY_MIN = 55;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const ageMin = (o) => (o && o.updated_at ? (Date.now() - Date.parse(o.updated_at)) / 60000 : 1e9);
const save = (f, o) => fs.writeFileSync(f, JSON.stringify(o));

async function fd(path) {
  const res = await fetch('https://api.football-data.org/v4' + path, { headers: { 'X-Auth-Token': FD_KEY }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`football-data ${path} -> ${res.status}`);
  return res.json();
}

/* ---------- players: keyed by the Arabic names the app itself shows (365scores feed) ----------
   The app's scorers/assists lists come live from the 365scores stats feed, and it looks a player up
   by that feed's own name (trimmed, lowercased). So players.json must be keyed by the same Arabic
   name, otherwise no row is ever clickable. We read the same feed here and enrich with football-data
   for appearances/penalties where the names can be matched through the English slug. */
const L365 = [
  { id: 7, code: 'PL', name: 'الدوري الإنجليزي' },
  { id: 11, code: 'PD', name: 'الدوري الإسباني' },
  { id: 17, code: 'SA', name: 'الدوري الإيطالي' },
  { id: 25, code: 'BL1', name: 'الدوري الألماني' },
  { id: 35, code: 'FL1', name: 'الدوري الفرنسي' },
  { id: 552, code: 'EGY', name: 'الدوري المصري' },
  { id: 649, code: 'SAU', name: 'الدوري السعودي' },
  { id: 572, code: 'CL', name: 'دوري أبطال أوروبا' },
];
const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const s365 = (id) => `https://webws.365scores.com/web/stats/?appTypeId=5&langId=27&timezoneName=Africa/Cairo&userCountryId=131&competitions=${id}&type=athletes`;

async function fetch365(id) {
  const res = await fetch(s365(id), { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; hadaf-job)' }, signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`365scores ${id} -> ${res.status}`);
  return res.json();
}

// football-data scorers keyed by competition + normalised English name, for appearances only.
// Keyed per competition on purpose: appearances differ per competition, so a global name index
// would hand a player his Champions League count while he is shown under the Premier League.
async function fdIndex() {
  const idx = {};
  if (!FD_KEY) return idx;
  for (const code of COMPS) {
    await sleep(7000);
    try {
      const j = await fd(`/competitions/${code}/scorers?limit=100`);
      idx[code] = {};
      for (const s of j.scorers || []) idx[code][norm(s.player.name)] = { played: s.playedMatches ?? null };
    } catch (e) { console.log('players enrich', code, e.message); }
  }
  return idx;
}

function rowsOf(root, tableId, typeId) {
  const t = ((root.stats || {}).athletesStats || {}).tables || [];
  const tb = t.find((x) => x.id === tableId);
  const out = [];
  for (const r of (tb && tb.rows) || []) {
    const v = ((r.stats || []).find((x) => x.typeId === typeId) || {}).value;
    if (v != null) out.push({ e: r.entity || {}, v: String(v) });
  }
  return out;
}

const PLAYERS_SCHEMA = 3; // bump to force a rebuild on the next run (old files with an older schema are regenerated)

async function players() {
  const old = readJson('data/players.json', null);
  // regenerate when stale, and always when the stored file was written by an older schema
  if (old && old.version === PLAYERS_SCHEMA && ageMin(old) < PLAYERS_EVERY_MIN) return;
  const en = await fdIndex();
  const out = { version: PLAYERS_SCHEMA, updated_at: new Date().toISOString(), keyed_by: '365scores athlete name', competitions: [] };
  for (const lg of L365) {
    try {
      const root = await fetch365(lg.id);
      const countries = {};
      (root.countries || []).forEach((c) => { countries[c.id] = c.name; });
      const comps = {};
      (root.competitors || []).forEach((c) => { comps[c.id] = c; });
      const map = new Map();
      const add = (e, field, v) => {
        if (!e || !e.name) return;
        const k = e.name.trim().toLowerCase();
        const cur = map.get(k) || {
          id: String(e.id || ''), name: e.name, position: e.positionName || '',
          nationality: countries[e.countryId] || '',
          team: (comps[e.competitorId] || {}).name || '', team_full: (comps[e.competitorId] || {}).name || '',
          tla: (comps[e.competitorId] || {}).symbolicName || '',
          played: null, goals: null, assists: null, penalties: null,
        };
        if (field === 'penalties') { const made = String(v).split('/')[0]; cur.penalties = Number(made) || 0; }
        else cur[field] = Number(v) || 0;
        cur._slug = e.nameForURL || cur._slug || '';
        map.set(k, cur);
      };
      rowsOf(root, 1, 1).forEach((r) => add(r.e, 'goals', r.v));
      rowsOf(root, 3, 2).forEach((r) => add(r.e, 'assists', r.v));
      rowsOf(root, 8, 10).forEach((r) => add(r.e, 'penalties', r.v));
      const fdFor = en[lg.code] || null;
      const list = [...map.values()].map((p) => {
        const f = fdFor ? (fdFor[norm(p._slug)] || null) : null;
        const { _slug, ...rest } = p;
        if (f && rest.played == null && f.played != null) rest.played = f.played;
        return rest;
      }).sort((a, b) => (b.goals ?? -1) - (a.goals ?? -1) || (b.assists ?? -1) - (a.assists ?? -1));
      if (list.length) out.competitions.push({ code: lg.code, id: lg.id, name: lg.name, players: list });
    } catch (e) {
      console.log('players', lg.code, e.message);
      const o = old?.competitions?.find((c) => c.code === lg.code);
      if (o) out.competitions.push(o);
    }
  }
  if (out.competitions.length) save('data/players.json', out);
}

/* ---------- form: last 5 results per team, keyed by full team name (same as data.json home.name) ---------- */
async function form() {
  const old = readJson('data/form.json', { version: 1, teams: {} });
  const teams = old.teams || {};
  const push = (name, rec) => {
    const a = (teams[name] = teams[name] || []);
    if (!a.some((x) => x.id === rec.id)) a.push(rec);
    a.sort((x, y) => (x.d < y.d ? -1 : 1));
    if (a.length > 5) a.splice(0, a.length - 5);
  };
  const add = (id, d, h, a, hs, as) => {
    if (hs == null || as == null) return;
    push(h, { id, d, r: hs > as ? 'W' : hs < as ? 'L' : 'D', gf: hs, ga: as, opp: a });
    push(a, { id, d, r: as > hs ? 'W' : as < hs ? 'L' : 'D', gf: as, ga: hs, opp: h });
  };
  // 1) always fold in the finished matches the main job already has (free, includes Saudi and Egyptian leagues)
  const data = readJson('data/data.json', { matches: [] });
  for (const m of data.matches || []) if (m.status === 'FINISHED') add(String(m.id), m.utc_date, m.home.name, m.away.name, m.score?.home, m.score?.away);
  // 2) occasionally backfill the season from football-data (one call per competition)
  if (FD_KEY && ageMin({ updated_at: old.backfilled_at }) >= FORM_EVERY_MIN * 6) {
    for (const code of COMPS) {
      await sleep(7000);
      try {
        const j = await fd(`/competitions/${code}/matches?status=FINISHED`);
        for (const m of j.matches || []) add(String(m.id), m.utcDate, m.homeTeam.name, m.awayTeam.name, m.score?.fullTime?.home, m.score?.fullTime?.away);
      } catch (e) { console.log('form', code, e.message); }
    }
    old.backfilled_at = new Date().toISOString();
  }
  save('data/form.json', { version: 1, updated_at: new Date().toISOString(), backfilled_at: old.backfilled_at, teams });
}

/* ---------- transfers: Arabic transfer headlines from the existing news plus Google News (Arabic) ---------- */
const KW = ['انتقال', 'انتقالات', 'صفقة', 'صفقات', 'ميركاتو', 'تعاقد', 'التعاقد', 'ينضم', 'انضمام', 'رحيل', 'يرحل', 'يغادر', 'إعارة', 'اعارة', 'عقد', 'يجدد', 'تجديد عقد', 'سوق الانتقالات', 'الانتقالات الشتوية', 'بيع', 'شراء', 'مفاوضات'];
const isTransfer = (t) => KW.some((k) => t.includes(k));
const dec = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/<[^>]+>/g, '').trim();
async function gnews(q) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:3d')}&hl=ar&gl=EG&ceid=EG:ar`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error('gnews ' + res.status);
  const x = await res.text();
  return [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 12).map((m) => {
    const b = m[1], g = (t) => { const r = b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return r ? dec(r[1]) : ''; };
    let title = g('title'), source = g('source');
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    return { title, source: source || 'Google News', url: g('link'), published_at: new Date(g('pubDate') || Date.now()).toISOString() };
  });
}
async function transfers() {
  const old = readJson('data/transfers.json', { items: [] });
  const items = [];
  const data = readJson('data/data.json', { news: [] });
  for (const n of data.news || []) {
    const t = (n.title_ar || '') + ' ' + (n.summary_ar || '');
    if (isTransfer(t)) items.push({ title: n.title_ar, summary: n.summary_ar || '', source: n.source, url: n.url, published_at: n.published_at });
  }
  for (const q of ['انتقالات اللاعبين الميركاتو', 'صفقة انتقال لاعب الأهلي الزمالك', 'ميركاتو الدوري السعودي صفقة']) {
    try { for (const r of await gnews(q)) if (isTransfer(r.title)) items.push({ ...r, summary: '' }); } catch (e) { console.log('transfers', e.message); }
  }
  const seen = new Set(), merged = [];
  for (const it of [...items, ...(old.items || [])]) {
    if (!it.title || !it.url) continue;
    const id = createHash('sha1').update(it.url).digest('hex').slice(0, 12);
    if (seen.has(id)) continue; seen.add(id);
    merged.push({ id, ...it });
  }
  merged.sort((a, b) => (a.published_at < b.published_at ? 1 : -1));
  const cutoff = Date.now() - 14 * 86400000;
  const keep = merged.filter((x) => Date.parse(x.published_at) > cutoff).slice(0, 40);
  if (keep.length) save('data/transfers.json', { version: 1, updated_at: new Date().toISOString(), items: keep });
}

for (const [n, f] of [['transfers', transfers], ['form', form], ['players', players]]) {
  try { await f(); console.log('ok', n); } catch (e) { console.log('FAILED', n, e.message); }
}
