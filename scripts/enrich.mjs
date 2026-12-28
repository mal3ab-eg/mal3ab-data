// Mal3ab enrichment: Arabic team names + crests (scripts/teams.json) and match events/lineups/stats (ESPN public JSON, no key).
// Everything fails soft: on any error the data stays as it was and the app falls back to English names / initials.
import fs from 'node:fs';

const DROP = new Set(['fc', 'cf', 'afc', 'sc', 'club', 'calcio']);
export const core = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/ø/g, 'o').replace(/'/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((t) => t && !DROP.has(t)).join(' ');

const TEAMS = JSON.parse(fs.readFileSync(new URL('./teams.json', import.meta.url), 'utf8'));
const IDX = new Map();
TEAMS.forEach((e, i) => e.names.forEach((n) => IDX.set(core(n), i)));
export const findTeam = (...names) => { for (const n of names) { const i = IDX.get(core(n)); if (i !== undefined) return i; } return -1; };

const ESPN = { PL: 'eng.1', PD: 'esp.1', SA: 'ita.1', BL1: 'ger.1', FL1: 'fra.1', CL: 'uefa.champions', SAU1: 'ksa.1' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('[enrich]', ...a);

export function decorate(result) {
  let named = 0, crested = 0, total = 0;
  const one = (t, ...names) => {
    total++;
    const i = findTeam(...names);
    if (i >= 0) {
      if (TEAMS[i].ar) { t.name_ar = TEAMS[i].ar; named++; }
      if (TEAMS[i].crest) { t.crest = TEAMS[i].crest; crested++; }
    }
    return t;
  };
  for (const m of result.matches) {
    one(m.home, m.home.name, m.home.short);
    one(m.away, m.away.name, m.away.short);
    for (const t of [m.home, m.away]) if (!String(t.name_ar || '').trim()) t.name_ar = t.name || '';
  }
  for (const s of result.standings) for (const r of s.table) {
    const t = one({}, r.team); if (t.name_ar) r.team_ar = t.name_ar; if (t.crest) r.crest = t.crest;
  }
  log(`names ${named}/${total}, crests ${crested}/${total}`);
}

async function espn(path) {
  const res = await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/' + path, { headers: { 'User-Agent': 'Mal3ab/2.2' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`espn ${path.split('?')[0]} -> ${res.status}`);
  return res.json();
}
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
const STAT_LABELS = [['Possession', 'الاستحواذ %'], ['SHOTS', 'التسديدات'], ['ON GOAL', 'على المرمى'], ['Corner Kicks', 'ركنيات'], ['Fouls', 'أخطاء'], ['Offsides', 'تسلل'], ['Yellow Cards', 'إنذارات'], ['Red Cards', 'طرد'], ['Saves', 'تصديات'], ['Passes', 'التمريرات'], ['Tackles', 'تدخلات']];

function compactDetail(d) {
  const ro = d.rosters || [];
  const sideOf = {};
  ro.forEach((r) => { sideOf[r.team.id] = r.homeAway; });
  const events = [];
  for (const k of d.keyEvents || []) {
    const ty = String(k.type?.text || '').toLowerCase();
    let t = '';
    if (ty.includes('own goal')) t = 'own';
    else if (ty.includes('penalty') && ty.includes('scored')) t = 'pen';
    else if (ty.startsWith('goal') && !ty.includes('disallow') && !ty.includes('cancel')) t = 'goal';
    else if (ty.includes('yellow')) t = 'yellow';
    else if (ty.includes('red card')) t = 'red';
    else if (ty.includes('substitution')) t = 'sub';
    if (!t) continue;
    const ps = (k.participants || []).map((p) => p.athlete?.displayName).filter(Boolean);
    events.push({ min: k.clock?.displayValue || '', type: t, side: sideOf[k.team?.id] || '', player: ps[0] || '', other: ps[1] || '' });
  }
  const lineups = {};
  for (const r of ro) {
    const mk = (p) => ({ n: p.jersey || '', name: p.athlete?.displayName || '', pos: p.position?.abbreviation || '' });
    lineups[r.homeAway] = { formation: r.formation || '', start: (r.roster || []).filter((p) => p.starter).map(mk), subs: (r.roster || []).filter((p) => !p.starter).map(mk) };
  }
  const teams = d.boxscore?.teams || [];
  const get = (t, lab) => (t?.statistics || []).find((s) => s.label === lab)?.displayValue;
  const stats = [];
  const th = teams.find((t) => sideOf[t.team?.id] === 'home') || teams[0], ta = teams.find((t) => sideOf[t.team?.id] === 'away') || teams[1];
  if (th && ta) for (const [lab, ar] of STAT_LABELS) { const a = get(th, lab), b = get(ta, lab); if (a !== undefined && b !== undefined) stats.push({ label: ar, home: String(a), away: String(b) }); }
  if (!events.length && !stats.length && !(lineups.home && lineups.home.start.length)) return null;
  return { source: 'ESPN', events, lineups, stats };
}

export async function addDetails(result, old) {
  const oldById = new Map((old.matches || []).map((m) => [m.id, m]));
  // carry over details already fetched for finished matches
  for (const m of result.matches) { const o = oldById.get(m.id); if (o?.detail && m.status === 'FINISHED' && o.status === 'FINISHED') m.detail = o.detail; }
  const need = result.matches.filter((m) => ESPN[m.competition.code] && (m.status === 'LIVE' || (m.status === 'FINISHED' && !m.detail)));
  if (!need.length) { log('details: nothing to fetch'); return; }
  const days = [0, 1, 2].map((n) => ymd(new Date(Date.now() - n * 86400000)));
  const board = {};
  let got = 0, miss = 0;
  for (const m of need) {
    const lg = ESPN[m.competition.code];
    try {
      for (const dd of days) {
        const key = lg + dd;
        if (!board[key]) { try { board[key] = (await espn(`${lg}/scoreboard?dates=${dd}`)).events || []; } catch (e) { board[key] = []; log('board fail', key, e.message); } await sleep(300); }
      }
      const hi = findTeam(m.home.name, m.home.short), ai = findTeam(m.away.name, m.away.short);
      const t0 = Date.parse(m.utc_date);
      let ev = null;
      for (const dd of days) for (const e of board[lg + dd]) {
        const c = e.competitions?.[0]?.competitors || [];
        const h = c.find((x) => x.homeAway === 'home'), a = c.find((x) => x.homeAway === 'away');
        if (!h || !a) continue;
        const hh = findTeam(h.team.displayName, h.team.shortDisplayName), aa = findTeam(a.team.displayName, a.team.shortDisplayName);
        if (hi >= 0 && hh === hi && aa === ai && Math.abs(Date.parse(e.date) - t0) < 6 * 3600000) ev = e;
      }
      if (!ev) { miss++; log('no espn match for', m.home.name, m.away.name); continue; }
      const det = compactDetail(await espn(`${lg}/summary?event=${ev.id}`));
      await sleep(300);
      if (det) { m.detail = det; got++; } else miss++;
    } catch (e) { miss++; log('detail fail', m.home.name, e.message); }
  }
  log(`details: fetched ${got}, missing ${miss}, of ${need.length}`);
}
