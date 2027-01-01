// Mal3ab data job: fixtures + tables (football-data.org for top-5 + UCL, OpenFoot API for Saudi + Egyptian leagues), Arabic headlines (RSS + Google News), Arabic summaries (Gemini free tier).
// Writes data/data.json. Node 20+, no dependencies. Every step fails soft: a failure keeps the old data for that part.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { getCafMatches } from './caf.mjs';
import { getEspnMatches, ESPN_CODES, ESPN_NAMES } from './espn.mjs';
import { getEgyptCupMatches } from './egycup.mjs';

const FD_KEY = process.env.FOOTBALL_DATA_KEY || '';
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODELS = (process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []).concat(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-latest']);
let GEMINI_MODEL = GEMINI_MODELS[0];
const OUT = 'data/data.json';
const OF_KEY = process.env.OPENFOOT_API_KEY || '';
const COMPS = ['PL', 'PD', 'SA', 'BL1', 'FL1', 'CL']; // football-data codes we keep (everything else is dropped)
const CAF_CODES = ['CAFCL', 'CAFCONF']; // ESPN-sourced African club competitions
const EGYCUP_CODES = ['EGYCUP', 'EGYSC']; // Egypt Cup + Egyptian Super Cup, 365Scores
const AR_NAMES = { PL: 'الدوري الإنجليزي الممتاز', PD: 'الدوري الإسباني', SA: 'الدوري الإيطالي', BL1: 'الدوري الألماني', FL1: 'الدوري الفرنسي', CL: 'دوري أبطال أوروبا', SAU1: 'الدوري السعودي', EGY1: 'الدوري المصري الممتاز', CAFCL: 'دوري أبطال أفريقيا', CAFCONF: 'كأس الكونفدرالية الأفريقية', ...ESPN_NAMES };
const OF_COMPS = [{ id: 'comp_saudi_pro_league_sau', code: 'SAU1' }, { id: 'comp_egyptian_prem_egy', code: 'EGY1' }];
const OF_MATCH_EVERY_MIN = 55, OF_TABLE_EVERY_MIN = 170; // keeps OpenFoot free quota (5000/month) safe
const FEEDS = JSON.parse(fs.readFileSync('scripts/feeds.json', 'utf8'));
const MAX_NEWS = 30;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
let old = {};
try { old = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}

async function fd(path) {
  const res = await fetch('https://api.football-data.org/v4' + path, { headers: { 'X-Auth-Token': FD_KEY }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`football-data ${path} -> ${res.status}`);
  return res.json();
}
const day = (d) => d.toISOString().slice(0, 10);
const STATUS = { SCHEDULED: 'SCHEDULED', TIMED: 'SCHEDULED', IN_PLAY: 'LIVE', PAUSED: 'LIVE', FINISHED: 'FINISHED', POSTPONED: 'POSTPONED', SUSPENDED: 'POSTPONED', CANCELLED: 'CANCELLED', AWARDED: 'FINISHED' };

async function getMatches() {
  const from = new Date(Date.now() - 86400000), to = new Date(Date.now() + 3 * 86400000);
  const j = await fd(`/matches?dateFrom=${day(from)}&dateTo=${day(to)}`);
  return j.matches.filter((m) => COMPS.includes(m.competition.code)).map((m) => ({
    id: String(m.id),
    competition: { code: m.competition.code, name: AR_NAMES[m.competition.code] || m.competition.name },
    utc_date: m.utcDate,
    status: STATUS[m.status] || m.status,
    home: { name: m.homeTeam.name, short: m.homeTeam.shortName || m.homeTeam.name, tla: m.homeTeam.tla || '' },
    away: { name: m.awayTeam.name, short: m.awayTeam.shortName || m.awayTeam.name, tla: m.awayTeam.tla || '' },
    score: { home: m.score?.fullTime?.home ?? null, away: m.score?.fullTime?.away ?? null },
  }));
}

async function getStandings() {
  const out = [];
  for (const code of COMPS) {
    await sleep(7000); // free plan: 10 calls/minute
    try {
      const j = await fd(`/competitions/${code}/standings`);
      const total = j.standings.find((s) => s.type === 'TOTAL');
      if (!total || !total.table || !total.table.length) continue;
      out.push({
        competition: { code, name: AR_NAMES[code] || j.competition.name },
        table: total.table.map((r) => ({
          pos: r.position, team: r.team.shortName || r.team.name, tla: r.team.tla || '',
          played: r.playedGames, won: r.won, draw: r.draw, lost: r.lost,
          gf: r.goalsFor, ga: r.goalsAgainst, gd: r.goalDifference, points: r.points,
        })),
      });
    } catch (e) { log('skip standings', code, e.message); }
  }
  return out;
}

const OF_STATUS = { scheduled: 'SCHEDULED', live: 'LIVE', finished: 'FINISHED', postponed: 'POSTPONED', cancelled: 'CANCELLED', canceled: 'CANCELLED', suspended: 'POSTPONED', abandoned: 'CANCELLED' };
async function of(path) {
  const res = await fetch('https://openfootapi.com' + path, { headers: { Authorization: 'Bearer ' + OF_KEY, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`openfoot ${path.split('?')[0]} -> ${res.status}`);
  return res.json();
}
const mapTeam = (t) => ({ name: t.name, short: t.shortName || t.name, tla: t.code || '' });
async function getOfMatches() {
  const from = Date.now() - 86400000, to = Date.now() + 8 * 86400000; // wider window: Arab leagues have fewer games
  const out = [];
  for (const c of OF_COMPS) {
    let cursor = '', pages = 0;
    try {
      while (pages < 3) {
        const j = await of(`/v1/matches?competition=${c.id}&season=2026/27&limit=100${cursor ? '&cursor=' + cursor : ''}`);
        pages++;
        const list = j.data || [];
        for (const m of list) {
          const t = Date.parse(m.kickoffAt);
          if (isNaN(t) || t < from || t > to) continue;
          out.push({
            id: 'of-' + m.id, competition: { code: c.code, name: AR_NAMES[c.code] },
            utc_date: m.kickoffAt, status: OF_STATUS[String(m.status).toLowerCase()] || 'SCHEDULED',
            home: mapTeam(m.homeTeam), away: mapTeam(m.awayTeam),
            score: { home: m.score?.home ?? null, away: m.score?.away ?? null },
          });
        }
        const last = list.length ? Date.parse(list[list.length - 1].kickoffAt) : Infinity;
        cursor = j.meta?.pagination?.next_cursor || '';
        if (!cursor || last > to) break;
      }
      log('openfoot matches', c.code, 'pages', pages);
    } catch (e) { log('skip openfoot matches', c.code, e.message); return null; }
  }
  return out;
}
async function getOfStandings() {
  const out = [];
  for (const c of OF_COMPS) {
    try {
      const j = await of(`/v1/standings?competition=${c.id}&season=2026/27`);
      const t = j.data?.table || [];
      if (!t.length) continue;
      out.push({ competition: { code: c.code, name: AR_NAMES[c.code] }, table: t.map((r) => ({
        pos: r.position, team: r.team.shortName || r.team.name, tla: r.team.code || '',
        played: r.total.played, won: r.total.won, draw: r.total.drawn, lost: r.total.lost,
        gf: r.total.goalsFor, ga: r.total.goalsAgainst, gd: r.total.goalDifference, points: r.total.points })) });
    } catch (e) { log('skip openfoot standings', c.code, e.message); return null; }
  }
  return out;
}

const TAGS = ['الدوري المصري', 'الدوري السعودي', 'الدوري الإنجليزي', 'الدوري الإسباني', 'الدوري الإيطالي', 'الدوري الألماني', 'الدوري الفرنسي', 'دوري أبطال أوروبا', 'عام', 'تجاهل'];
const unesc = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')); return m ? unesc(m[1]) : ''; };

async function getNews() {
  const items = [];
  for (const f of FEEDS) {
    try {
      const res = await fetch(f.url, { headers: { 'User-Agent': 'Mozilla/5.0 Mal3abBot' }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(res.status);
      const xml = await res.text();
      for (const raw of xml.split(/<item[ >]/i).slice(1, 1 + (f.max || 8))) {
        let title = tag(raw, 'title'); const link = tag(raw, 'link'), date = tag(raw, 'pubDate');
        let source = f.name;
        if (f.google) { const k = title.lastIndexOf(' - '); if (k > 0) { source = title.slice(k + 3).trim(); title = title.slice(0, k).trim(); } }
        if (!title || !link) continue;
        if (!/[\u0600-\u06FF]/.test(title)) continue; // Arabic titles only
        const t = Date.parse(date);
        items.push({ title, url: link, source, lang: f.lang, published_at: isNaN(t) ? new Date().toISOString() : new Date(t).toISOString(), desc: f.google ? '' : tag(raw, 'description').slice(0, 300) });
      }
    } catch (e) { log('skip feed', f.name, e.message); }
  }
  items.sort((a, b) => b.published_at.localeCompare(a.published_at));
  const seen = new Set();
  const seenT = new Set();
  return items.filter((i) => !seen.has(i.url) && seen.add(i.url) && !seenT.has(i.title.slice(0, 40)) && seenT.add(i.title.slice(0, 40))).slice(0, 60);
}

async function summarize(items) {
  // Reuse summaries already written for the same URL, so only new items cost AI quota.
  const prev = new Map((old.news || []).map((n) => [n.url, n]));
  const todo = items.filter((i) => !prev.has(i.url) || !prev.get(i.url).summary_ar);
  let ai = { model: GEMINI_MODEL, ok: false };
  const done = new Map();
  if (todo.length && GEMINI_KEY) {
    const prompt = `أنت محرر رياضي عربي. لكل خبر أدناه اكتب: عنوان عربي قصير وجذاب (title_ar)، وملخص من جملتين بالعربية البسيطة (summary_ar)، ووسم دوري أو بطولة (league_tag) واحد فقط من هذه القيم بالضبط: "الدوري المصري" أو "الدوري السعودي" أو "الدوري الإنجليزي" أو "الدوري الإسباني" أو "الدوري الإيطالي" أو "الدوري الألماني" أو "الدوري الفرنسي" أو "دوري أبطال أوروبا" أو "عام" (لخبر كرة قدم مهم لا يخص دوري محدد)، أو "تجاهل" لو الخبر عن دوري آخر أو رياضة أخرى أو ليس عن كرة القدم أو غير مهم. إن لم يوجد وصف اكتفِ بجملة واحدة. التزم بما في النص فقط ولا تضف معلومات. أعد JSON فقط: مصفوفة عناصرها {i, title_ar, summary_ar, league_tag}.\n\n` +
      todo.map((n, i) => `${i}. [${n.source}] ${n.title} | ${n.desc}`).join('\n');
    try {
      let j = null, lastErr = '';
      for (const model of GEMINI_MODELS) {
        for (let attempt = 0; attempt < 2 && !j; attempt++) {
          if (attempt) await sleep(4000);
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: 'POST', signal: AbortSignal.timeout(60000), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.3, maxOutputTokens: 16000 } }),
          });
          if (res.ok) { j = await res.json(); GEMINI_MODEL = model; ai.model = model; }
          else { lastErr = `gemini ${model} ${res.status}`; log(lastErr); if (res.status === 404 || res.status === 400) break; }
        }
        if (j) break;
      }
      if (!j) throw new Error(lastErr);
      const arr = JSON.parse(j.candidates[0].content.parts[0].text);
      for (const r of arr) if (todo[r.i]) done.set(todo[r.i].url, r);
      ai.ok = true;
    } catch (e) { log('gemini failed:', e.message); ai.error = String(e.message).slice(0, 120); }
  } else if (!todo.length) ai.ok = true;
  const news = items.map((n) => {
    const p = prev.get(n.url), r = done.get(n.url);
    const base = { id: createHash('sha1').update(n.url).digest('hex').slice(0, 12), source: n.source, url: n.url, published_at: n.published_at };
    if (r) return { ...base, title_ar: r.title_ar, summary_ar: r.summary_ar, league_tag: TAGS.includes(r.league_tag) ? r.league_tag : 'عام', ai_written: true };
    if (p && p.summary_ar) return { ...base, title_ar: p.title_ar, summary_ar: p.summary_ar, league_tag: p.league_tag, ai_written: p.ai_written };
    // fallback: original headline, no AI text
    return null; // no AI text: skip (Arabic-only, relevant-only feed)
  });
  const kept = news.filter((n) => n && n.league_tag !== 'تجاهل').slice(0, MAX_NEWS);
  return { news: kept, ai };
}

const normName = (s) => String(s || '').toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, '').replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647').replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064A')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\u0621-\u064a ]/g, ' ').replace(/\s+/g, ' ').trim();
const srcPrio = (m) => (String(m.id).startsWith('espn-') ? 3 : String(m.id).startsWith('caf-') ? 2 : 1);
// Same fixture from two sources, or one club twice on the same day: keep the better source, drop the copy.
function dedupe(list) {
  const kept = [], seenFixture = new Set();
  for (const m of [...list].sort((a, b) => srcPrio(a) - srcPrio(b) || a.utc_date.localeCompare(b.utc_date))) {
    const day = m.utc_date.slice(0, 10);
    const h = normName(m.home.name_ar || m.home.name), a = normName(m.away.name_ar || m.away.name);
    if (!h || !a) { kept.push(m); continue; }
    const k1 = `${day}|${h}|${a}`, k2 = `${day}|${a}|${h}`;
    if (seenFixture.has(k1) || seenFixture.has(k2)) { log('dedupe: same fixture twice', m.competition.name, m.home.name, m.away.name); continue; }
    seenFixture.add(k1); kept.push(m);
  }
  const final = [], teamDay = new Map();
  for (const m of kept) {
    const day = m.utc_date.slice(0, 10);
    const hk = `${day}|${normName(m.home.name_ar || m.home.name)}`, ak = `${day}|${normName(m.away.name_ar || m.away.name)}`;
    if (hk.endsWith('|') || ak.endsWith('|')) { final.push(m); continue; }
    const clash = teamDay.get(hk) || teamDay.get(ak);
    if (clash && clash.competition.name !== m.competition.name) { log('dedupe: club twice in a day', m.home.name, m.away.name, m.competition.name, 'vs', clash.competition.name); continue; }
    teamDay.set(hk, m); teamDay.set(ak, m); final.push(m);
  }
  return final.sort((a, b) => a.utc_date.localeCompare(b.utc_date));
}
log('start', { fd: !!FD_KEY, openfoot: !!OF_KEY, gemini: !!GEMINI_KEY, model: GEMINI_MODEL });
const minsSince = (iso) => (iso ? (Date.now() - Date.parse(iso)) / 60000 : Infinity);
const src = { ...(old.sources || {}) };
const keepOld = (codes, arr) => (arr || []).filter((x) => codes.includes(x.competition.code));
const OF_CODES = OF_COMPS.map((c) => c.code);
let fdMatches = keepOld(COMPS, old.matches), ofMatches = keepOld(OF_CODES, old.matches), cafMatches = keepOld(CAF_CODES, old.matches), espnMatches = keepOld(ESPN_CODES, old.matches), egyMatches = keepOld(EGYCUP_CODES, old.matches);
let fdStand = keepOld(COMPS, old.standings), ofStand = keepOld(OF_CODES, old.standings);
if (FD_KEY) {
  try { fdMatches = await getMatches(); } catch (e) { log('matches failed', e.message); }
  try { const s = await getStandings(); if (s.length) fdStand = s; } catch (e) { log('standings failed', e.message); }
} else log('no FOOTBALL_DATA_KEY: keeping old matches/standings');
if (OF_KEY) {
  if (minsSince(src.openfoot_matches_at) >= OF_MATCH_EVERY_MIN) { const m = await getOfMatches(); if (m) { ofMatches = m; src.openfoot_matches_at = new Date().toISOString(); } }
  if (minsSince(src.openfoot_standings_at) >= OF_TABLE_EVERY_MIN) { const t = await getOfStandings(); if (t && t.length) { ofStand = t; src.openfoot_standings_at = new Date().toISOString(); } }
} else log('no OPENFOOT_API_KEY: keeping old Saudi/Egypt data');
try { const c = await getCafMatches(); if (c && c.length) cafMatches = c; else log('caf: empty, keeping old CAF matches'); } catch (e) { log('caf failed, keeping old CAF matches', e.message); }
try { const e = await getEgyptCupMatches(); if (e && e.length) egyMatches = e; else log('egycup: empty, keeping old Egypt Cup matches'); } catch (e) { log('egycup failed, keeping old Egypt Cup matches', e.message); }
// ESPN cup/continental competitions: the next round per league plus today and tomorrow, every run.
const ymdOff = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
espnMatches = espnMatches.filter((m) => m.utc_date > new Date(Date.now() - 2 * 86400000).toISOString());
try {
  const fresh = await getEspnMatches([ymdOff(0), ymdOff(1)]);
  if (fresh.length) {
    const have = new Set(fresh.map((m) => m.id));
    const keepFrom = new Date(Date.now() - 3600000).toISOString();
    espnMatches = [...fresh, ...espnMatches.filter((m) => !have.has(m.id) && m.utc_date > keepFrom)];
  } else log('espn: empty, keeping old extra-competition matches');
} catch (e) { log('espn failed, keeping old extra-competition matches', e.message); }
const result = { version: 1, updated_at: new Date().toISOString(), delayed_scores: true,
  matches: dedupe([...fdMatches, ...ofMatches, ...cafMatches, ...egyMatches, ...espnMatches]),
  standings: [...fdStand, ...ofStand], news: (old.news || []).filter((n) => !/BBC|Sky Sports/i.test(n.source || '')), ai: old.ai || {}, sources: src };
try { const items = await getNews(); log('news items', items.length); if (items.length) { const r = await summarize(items); if (r.news.length) { result.news = r.news; } result.ai = r.ai; } } catch (e) { log('news failed', e.message); }

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
log(`wrote ${OUT}: ${result.matches.length} matches, ${result.standings.length} tables, ${result.news.length} news`);
