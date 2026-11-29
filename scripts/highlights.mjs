// Mal3ab highlights: latest videos from OFFICIAL YouTube channels only (public RSS, no key). Writes data/highlights.json.
// Only links to the videos on youtube.com are stored (title, thumbnail, date). Nothing is downloaded or re-hosted.
import fs from 'node:fs';

const CHANNELS = [
  { id: 'UCG5qGWdu8nIRZqJ_GgDwQ-w', name: 'Premier League', league: 'PL' },
  { id: 'UCTv-XvfzLX3i4IGWAm4sbmA', name: 'LALIGA', league: 'PD' },
  { id: 'UC6UL29enLNe4mqwTfAyeNuw', name: 'Bundesliga', league: 'BL1' },
  { id: 'UCBJeMCIeLQos7wacox4hmLQ', name: 'Serie A', league: 'SA' },
  { id: 'UCQsH5XtIc9hONE1BQjucM0g', name: 'Ligue 1', league: 'FL1' },
  { id: 'UCyGa1YEx9ST66rYrJTGIKOw', name: 'UEFA', league: 'UEFA' },
  { id: 'UCJUCcJUeh0Cz2xyKwkw5Q1w', name: 'beIN SPORTS', league: 'BEIN' },
  { id: 'UCA86pBGxVPZGrTeTecOtjew', name: 'الأهلي', league: 'EGY' },
];
const OUT = 'data/highlights.json';
const KEEP = /highlight|resumen|riepilogo|sintesi|résumé|resume|goals?|goal of|هدف|أهداف|اهداف|ملخص|matchday|extended|best|تألق/i;
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
const log = (...a) => console.log('[highlights]', ...a);

async function one(ch) {
  const r = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + ch.id, { headers: { 'User-Agent': 'Mozilla/5.0 Chrome/120 Safari/537.36' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(ch.name + ' -> ' + r.status);
  const xml = await r.text();
  const out = [];
  for (const e of xml.split('<entry>').slice(1)) {
    const id = (e.match(/<yt:videoId>([^<]+)/) || [])[1];
    const title = decode((e.match(/<title>([^<]*)/) || [])[1] || '');
    const pub = (e.match(/<published>([^<]+)/) || [])[1];
    if (!id || !title || /^LIVE\b|🔴 ?LIVE|\bLIVE\s*🔴|مباشر|بث مباشر/i.test(title)) continue;
    if (/#shorts?\b/i.test(title)) continue;
    out.push({ id, title, channel: ch.name, league: ch.league, published: pub, thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, url: `https://www.youtube.com/watch?v=${id}`, hl: KEEP.test(title) });
  }
  return out;
}
let all = [];
let old = [];
try { old = JSON.parse(fs.readFileSync(OUT, 'utf8')).videos || []; } catch (e) {}
for (const ch of CHANNELS) {
  try { const v = await one(ch); all.push(...v.slice(0, 15)); log(ch.name, v.length); } catch (e) { log('fail', e.message); all.push(...old.filter((x) => x.channel === ch.name)); }
}
const seen = new Set();
all = all.filter((v) => !seen.has(v.id) && seen.add(v.id)).sort((a, b) => String(b.published).localeCompare(String(a.published))).slice(0, 120);
if (all.length) fs.writeFileSync(OUT, JSON.stringify({ updated_at: new Date().toISOString(), videos: all }));
log('wrote', all.length);
