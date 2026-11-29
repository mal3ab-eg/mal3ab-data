// Mal3ab data job: fixtures + tables (football-data.org), headlines (RSS), Arabic summaries (Gemini free tier).
// Writes data/data.json. Node 20+, no dependencies. Every step fails soft: a failure keeps the old data for that part.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const FD_KEY = process.env.FOOTBALL_DATA_KEY || '';
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODELS = (process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []).concat(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-latest']);
let GEMINI_MODEL = GEMINI_MODELS[0];
const OUT = 'data/data.json';
const COMPS = ['PL', 'PD', 'SA', 'BL1', 'CL', 'PPL']; // free-tier codes; unavailable ones are skipped
const FEEDS = JSON.parse(fs.readFileSync('scripts/feeds.json', 'utf8'));
const MAX_NEWS = 24;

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
  return j.matches.map((m) => ({
    id: String(m.id),
    competition: { code: m.competition.code, name: m.competition.name },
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
      if (!total || j.competition.type === 'CUP') continue;
      out.push({
        competition: { code, name: j.competition.name },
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
      for (const raw of xml.split(/<item[ >]/i).slice(1, 9)) {
        const title = tag(raw, 'title'), link = tag(raw, 'link'), date = tag(raw, 'pubDate');
        if (!title || !link) continue;
        const t = Date.parse(date);
        items.push({ title, url: link, source: f.name, lang: f.lang, published_at: isNaN(t) ? new Date().toISOString() : new Date(t).toISOString(), desc: tag(raw, 'description').slice(0, 300) });
      }
    } catch (e) { log('skip feed', f.name, e.message); }
  }
  items.sort((a, b) => b.published_at.localeCompare(a.published_at));
  const seen = new Set();
  return items.filter((i) => !seen.has(i.url) && seen.add(i.url)).slice(0, MAX_NEWS);
}

async function summarize(items) {
  // Reuse summaries already written for the same URL, so only new items cost AI quota.
  const prev = new Map((old.news || []).map((n) => [n.url, n]));
  const todo = items.filter((i) => !prev.has(i.url) || !prev.get(i.url).summary_ar);
  let ai = { model: GEMINI_MODEL, ok: false };
  const done = new Map();
  if (todo.length && GEMINI_KEY) {
    const prompt = `أنت محرر رياضي عربي. لكل خبر أدناه اكتب: عنوان عربي قصير وجذاب (title_ar)، وملخص من جملتين بالعربية البسيطة (summary_ar)، ووسم دوري أو بطولة (league_tag) مثل "الدوري المصري" أو "الدوري الإنجليزي" أو "دوري الأبطال" أو "عام". التزم بما في النص فقط ولا تضف معلومات. أعد JSON فقط: مصفوفة عناصرها {i, title_ar, summary_ar, league_tag}.\n\n` +
      todo.map((n, i) => `${i}. [${n.source}] ${n.title} | ${n.desc}`).join('\n');
    try {
      let j = null, lastErr = '';
      for (const model of GEMINI_MODELS) {
        for (let attempt = 0; attempt < 2 && !j; attempt++) {
          if (attempt) await sleep(4000);
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: 'POST', signal: AbortSignal.timeout(60000), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.3 } }),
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
    if (r) return { ...base, title_ar: r.title_ar, summary_ar: r.summary_ar, league_tag: r.league_tag || 'عام', ai_written: true };
    if (p && p.summary_ar) return { ...base, title_ar: p.title_ar, summary_ar: p.summary_ar, league_tag: p.league_tag, ai_written: p.ai_written };
    // fallback: original headline, no AI text
    return { ...base, title_ar: n.title, summary_ar: '', league_tag: 'عام', ai_written: false };
  });
  return { news, ai };
}

log('start', { fd: !!FD_KEY, gemini: !!GEMINI_KEY, model: GEMINI_MODEL });
const result = { version: 1, updated_at: new Date().toISOString(), delayed_scores: true, matches: old.matches || [], standings: old.standings || [], news: old.news || [], ai: old.ai || {} };
if (FD_KEY) {
  try { result.matches = await getMatches(); } catch (e) { log('matches failed', e.message); }
  try { const s = await getStandings(); if (s.length) result.standings = s; } catch (e) { log('standings failed', e.message); }
} else log('no FOOTBALL_DATA_KEY: keeping old matches/standings');
try { const items = await getNews(); log('news items', items.length); if (items.length) { const r = await summarize(items); result.news = r.news; result.ai = r.ai; } } catch (e) { log('news failed', e.message); }

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
log(`wrote ${OUT}: ${result.matches.length} matches, ${result.standings.length} tables, ${result.news.length} news`);
