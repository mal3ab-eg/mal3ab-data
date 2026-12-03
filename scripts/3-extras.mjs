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

/* ---------- players: scorers with goals/assists/played per competition ---------- */
async function players() {
  const old = readJson('data/players.json', null);
  if (!FD_KEY || ageMin(old) < PLAYERS_EVERY_MIN) return;
  const out = { version: 1, updated_at: new Date().toISOString(), competitions: [] };
  for (const code of COMPS) {
    await sleep(7000);
    try {
      const j = await fd(`/competitions/${code}/scorers?limit=40`);
      out.competitions.push({
        code, name: AR[code],
        players: (j.scorers || []).map((s) => ({
          id: String(s.player.id), name: s.player.name, position: s.player.section || s.player.position || '',
          nationality: s.player.nationality || '',
          team: s.team.shortName || s.team.name, team_full: s.team.name, tla: s.team.tla || '',
          played: s.playedMatches ?? 0, goals: s.goals ?? 0, assists: s.assists ?? 0, penalties: s.penalties ?? 0,
        })),
      });
    } catch (e) { console.log('players', code, e.message); const o = old?.competitions?.find((c) => c.code === code); if (o) out.competitions.push(o); }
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
