// Head-to-head history for upcoming matches (football-data.org free plan, 10 calls/min). Fail-soft: never breaks the job.
// Writes m.detail.h2h = [{date, home, away, hs, as}] (last 5) into data/data.json, cached in data/h2h.json.
import fs from 'node:fs';
const KEY = process.env.FOOTBALL_DATA_KEY || '';
const OUT = 'data/data.json', CACHE = 'data/h2h.json', MAX_CALLS = 8;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const data = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch {}
  const now = Date.now();
  for (const k of Object.keys(cache)) if (now - (cache[k].at || 0) > 14 * 86400000) delete cache[k];
  let calls = 0, changed = false;
  for (const m of data.matches || []) {
    if (!/^\d+$/.test(String(m.id)) || m.status === 'FINISHED' || m.status === 'CANCELLED') continue;
    const key = [m.home.tla || m.home.name, m.away.tla || m.away.name].join('-');
    if (!cache[key] && KEY && calls < MAX_CALLS) {
      calls++;
      try {
        if (calls > 1) await sleep(7000);
        const res = await fetch(`https://api.football-data.org/v4/matches/${m.id}/head2head?limit=5`, { headers: { 'X-Auth-Token': KEY }, signal: AbortSignal.timeout(20000) });
        if (!res.ok) throw new Error('status ' + res.status);
        const j = await res.json();
        const list = (j.matches || []).map((g) => ({
          date: String(g.utcDate || '').slice(0, 10),
          home: g.homeTeam?.shortName || g.homeTeam?.name || '',
          away: g.awayTeam?.shortName || g.awayTeam?.name || '',
          hs: g.score?.fullTime?.home ?? 0, as: g.score?.fullTime?.away ?? 0,
        })).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
        cache[key] = { at: now, list };
        changed = true;
      } catch (e) { console.log('h2h skip', m.id, e.message); if (/403|404|429/.test(e.message)) break; }
    }
    if (cache[key] && cache[key].list.length) {
      m.detail = Object.assign({}, m.detail || {}, { h2h: cache[key].list });
      changed = true;
    }
  }
  if (changed) { fs.writeFileSync(OUT, JSON.stringify(data)); fs.writeFileSync(CACHE, JSON.stringify(cache)); }
  console.log('h2h done, calls', calls);
} catch (e) { console.log('h2h failed soft', e.message); }
