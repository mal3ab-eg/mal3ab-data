// Mal3ab TV info: adds m.tv = { channels[], venue, commentator, src } to upcoming/live matches in data/data.json.
// Channels + venue: 365Scores public web API (Egypt feed, unofficial). Commentator (+ channel fallback): goal.com Arabic daily "جدول مباريات اليوم" article.
// Everything fails soft. Manual overrides from the admin panel (Firebase) are merged in the app, not here.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { findTeam } from './enrich.mjs';

const OUT = 'data/data.json';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const log = (...a) => console.log('[tv]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, asJson) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ar,en;q=0.8' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(url.slice(0, 60) + ' -> ' + r.status);
  return asJson ? r.json() : r.text();
}
const cairoDay = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);

export const chan = (s) => {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  let m = s.match(/be\s?in\s*(?:sports?)?\s*(?:hd)?\s*(extra|xtra)?\s*(\d+)?/i);
  if (m && /bein/i.test(s.replace(/\s/g, ''))) return 'beIN Sports' + (m[1] ? ' Extra' : '') + (m[2] ? ' ' + m[2] : '');
  return s.replace(/\s*HD$/i, '');
};
// Arabic normalisation for fuzzy team matching
const nAr = (s) => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/(.)\1+/g, '$1').replace(/[^\u0621-\u064Aa-z0-9 ]/gi, ' ').replace(/\b(نادي|فريق|ال)(?=\s)/g, '').replace(/\bال/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const bi = (s) => { const t = s.replace(/ /g, ''); const r = new Set(); for (let i = 0; i < t.length - 1; i++) r.add(t.slice(i, i + 2)); return r; };
const dice = (a, b) => { if (!a || !b) return 0; if (a === b) return 1; const x = bi(a), y = bi(b); let n = 0; x.forEach((k) => { if (y.has(k)) n++; }); return (2 * n) / (x.size + y.size || 1); };

async function from365(todo, result) {
  const now = new Date();
  const d1 = cairoDay(now), d2 = cairoDay(new Date(now.getTime() + 24 * 3600e3));
  const url = (lang) => `https://webws.365scores.com/web/games/allscores/?appTypeId=5&langId=${lang}&timezoneName=Africa/Cairo&userCountryId=131&startDate=${d1}&endDate=${d2}&sports=1`;
  const list = (await get(url(1), true)).games || [];
  const idx = new Map();
  for (const g of list) {
    const h = findTeam(g.homeCompetitor?.name), a = findTeam(g.awayCompetitor?.name);
    if (h >= 0 && a >= 0) idx.set(h + '|' + a, g);
  }
  let hit = 0, n = 0;
  for (const m of todo) {
    const g = idx.get(findTeam(m.home.name, m.home.short) + '|' + findTeam(m.away.name, m.away.short));
    if (!g || Math.abs(new Date(g.startTime) - new Date(m.utc_date)) > 6 * 3600e3) continue;
    hit++;
    (m.tv ||= {}).gid = g.id; // 365Scores game id, polled by the app for live data
    if (!g.hasTVNetworks && !g.venue) continue;
    try {
      if (n++) await sleep(250);
      const j = await get(`https://webws.365scores.com/web/game/?appTypeId=5&langId=27&timezoneName=Africa/Cairo&userCountryId=131&gameId=${g.id}`, true);
      const gg = j.game || {};
      const channels = [...new Set((gg.tvNetworks || []).map((t) => chan(t.name)).filter(Boolean))];
      const t = (m.tv ||= {});
      if (channels.length) { t.channels = channels; t.src = '365Scores'; }
      if (gg.venue?.name) t.venue = gg.venue.name;
    } catch (e) { log('game fail', e.message); }
  }
  log('365Scores matched', hit, 'of', todo.length);
}

const decodeHtml = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

async function fromGoal(todo) {
  const home = await get('https://www.goal.com/ar-eg', false);
  const links = [...new Set([...home.matchAll(/href="(\/ar-eg\/[^"]*%D8%AC%D8%AF%D9%88%D9%84-%D9%85%D8%A8%D8%A7%D8%B1%D9%8A%D8%A7%D8%AA-%D8%A7%D9%84%D9%8A%D9%88%D9%85[^"]*)"/g)].map((x) => x[1]))].slice(0, 3);
  const rows = [];
  for (const l of links) {
    try {
      const html = await get('https://www.goal.com' + l, false);
      const body = html.slice(html.indexOf('<article') >= 0 ? html.indexOf('<article') : 0);
      for (const tb of body.matchAll(/<table[\s\S]*?<\/table>/g)) {
        const trs = [...tb[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => decodeHtml(c[1])));
        if (!trs.length) continue;
        const head = trs[0];
        const ci = head.findIndex((c) => /القنوات|القناة/.test(c)), mi = head.findIndex((c) => /التعليق|المعلق/.test(c));
        let last = null;
        for (const r of trs.slice(1)) {
          const pair = (r[0] || '').split(/\s+[-–]\s+/);
          if (pair.length === 2) { last = { h: nAr(pair[0]), a: nAr(pair[1]), ch: [], com: '' }; rows.push(last); }
          if (!last) continue;
          if (ci >= 0 && r[ci]) last.ch.push(r[ci]);
          if (mi >= 0 && r[mi] && !last.com) last.com = r[mi];
        }
      }
    } catch (e) { log('goal article fail', e.message); }
  }
  let hit = 0;
  for (const m of todo) {
    const h = nAr(m.home.name_ar), a = nAr(m.away.name_ar);
    if (!h || !a) continue;
    let best = null, bs = 0;
    for (const r of rows) { const s = Math.min(dice(h, r.h), dice(a, r.a)); if (s > bs) { bs = s; best = r; } }
    if (best && bs >= 0.6) {
      hit++;
      const t = (m.tv ||= {});
      if (best.com) t.commentator = best.com;
      if (!t.channels && best.ch.length) { t.channels = [...new Set(best.ch.map(chan))]; t.src = 'goal.com'; }
    }
  }
  log('goal.com rows', rows.length, 'matched', hit, 'of', todo.length);
}

try {
  const result = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  let old = {};
  try { old = JSON.parse(execSync('git show HEAD:data/data.json', { maxBuffer: 50 * 1024 * 1024 }).toString()); } catch (e) { log('no previous data'); }
  const oldTv = new Map((old.matches || []).filter((m) => m.tv).map((m) => [m.id, m.tv]));
  const now = Date.now();
  const todo = result.matches.filter((m) => m.status !== 'FINISHED' || now - new Date(m.utc_date) < 4 * 3600e3).filter((m) => Math.abs(new Date(m.utc_date) - now) < 40 * 3600e3);
  try { await from365(todo, result); } catch (e) { log('365Scores failed:', e.message); }
  try { await fromGoal(todo); } catch (e) { log('goal.com failed:', e.message); }
  for (const m of result.matches) if (!m.tv && oldTv.has(m.id)) m.tv = oldTv.get(m.id); // keep old info if sources failed this run
  fs.writeFileSync(OUT, JSON.stringify(result));
  log('done', result.matches.filter((m) => m.tv).length, 'matches with tv info');
} catch (e) { log('failed, data left as is:', e.message); }
