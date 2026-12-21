// Hadaf push notifications: decides which matches matter and sends them through FCM v1.
// Runs from the existing 30-minute GitHub Action, after data/data.json is refreshed.
// No paid service: FCM is free; auth uses the Firebase service account stored in repo secrets.
import fs from 'node:fs';
import crypto from 'node:crypto';

const SA = process.env.FCM_SA_JSON || (process.env.FCM_SA_FILE ? fs.readFileSync(process.env.FCM_SA_FILE, 'utf8') : '');
if (!SA) { console.log('no FCM_SA_JSON secret; nothing to send'); process.exit(0); }
const sa = JSON.parse(SA);
const PROJECT = sa.project_id;
const DRY = process.argv.includes('--dry');

const DATA = 'data/data.json';
const STATE = 'data/notified.json';
const WINDOW_MIN = Number(process.env.PUSH_WINDOW_MIN || 150); // push for matches starting within ~2.5h
const CAIRO = 'Africa/Cairo';

const feed = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
const now = Date.now();

const CONTINENTAL = ['دوري أبطال أفريقيا', 'كأس الكونفدرالية الأفريقية', 'دوري أبطال أوروبا', 'كأس الأمم الأفريقية', 'كأس العالم', 'كأس الإنتركونتيننتال'];
const BIG_CLUBS = [
  'الأهلي', 'الزمالك', 'بيراميدز', 'الهلال', 'النصر', 'الاتحاد', 'ريال مدريد', 'برشلونة',
  'أتلتيكو مدريد', 'مانشستر سيتي', 'مانشستر يونايتد', 'ليفربول', 'أرسنال', 'تشيلسي', 'توتنهام',
  'بايرن ميونخ', 'بوروسيا دورتموند', 'يوفنتوس', 'إنتر', 'ميلان', 'باريس سان جيرمان', 'بنفيكا',
  'بورتو', 'أياكس', 'الترجي', 'الوداد', 'الرجاء البيضاوي', 'يانج أفريكانز', 'صن داونز'
];
const DERBIES = [
  ['الأهلي', 'الزمالك'], ['ريال مدريد', 'برشلونة'], ['مانشستر يونايتد', 'مانشستر سيتي'],
  ['ليفربول', 'مانشستر يونايتد'], ['ليفربول', 'إيفرتون'], ['إنتر', 'ميلان'], ['روما', 'لاتسيو'],
  ['يوفنتوس', 'إنتر'], ['بوروسيا دورتموند', 'شالكه'], ['بايرن ميونخ', 'بوروسيا دورتموند'],
  ['الهلال', 'النصر'], ['الأهلي', 'الترجي'], ['الزمالك', 'الرجاء البيضاوي']
];

const arName = m => (m.home?.name_ar || m.home?.name || '') + '|' + (m.away?.name_ar || m.away?.name || '');
const teamAr = (m, side) => (side === 'home' ? m.home?.name_ar || m.home?.name : m.away?.name_ar || m.away?.name) || '';
const compName = m => m.competition?.name || '';

function isImportant(m) {
  const comp = compName(m);
  const stage = String(m.stage || m.round || m.competition?.stage || '');
  if (/النهائي/.test(comp) || /النهائي/.test(stage)) return 'final';
  const h = teamAr(m, 'home'), a = teamAr(m, 'away');
  for (const [x, y] of DERBIES) {
    if ((h.includes(x) && a.includes(y)) || (h.includes(y) && a.includes(x))) return 'derby';
  }
  if (CONTINENTAL.some(c => comp.includes(c))) return 'big';
  if (BIG_CLUBS.some(c => (h && (h.includes(c) || c.includes(h))) || (a && (a.includes(c) || c.includes(a))))) return 'big';
  return '';
}

function cairoTime(ms) {
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: CAIRO, hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(ms));
}

// ---- Google auth: JWT -> access token (no libraries) ----
function b64url(buf) { return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function accessToken() {
  const iat = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore',
    aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
    iat, exp: iat + 3600
  }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(header + '.' + claims);
  const sig = b64url(signer.sign(sa.private_key));
  const res = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${sig}` })
  });
  if (!res.ok) throw new Error('token ' + res.status + ' ' + (await res.text()).slice(0, 200));
  return (await res.json()).access_token;
}

// ---- Firestore: users with a token ----
async function loadUsers(token) {
  const out = [];
  let pageToken = '';
  for (let p = 0; p < 10; p++) {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users?pageSize=300` +
      (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
    const r = await fetch(url, { headers: { authorization: 'Bearer ' + token } });
    if (!r.ok) { console.log('firestore ' + r.status + ' ' + (await r.text()).slice(0, 200)); break; }
    const j = await r.json();
    for (const d of j.documents || []) {
      const f = d.fields || {};
      const val = k => (f[k] && (f[k].stringValue || (f[k].arrayValue ? (f[k].arrayValue.values || []).map(v => v.stringValue) : ''))) || '';
      const tok = val('fcm_token');
      if (!tok) continue;
      const favs = Array.isArray(val('favs')) ? val('favs') : [];
      const team = val('team');
      out.push({ token: tok, favs: favs.concat(team ? [team] : []).filter(Boolean) });
    }
    pageToken = j.nextPageToken || '';
    if (!pageToken) break;
  }
  return out;
}

async function send(token, title, body, data) {
  const msg = {
    message: {
      token,
      data: Object.fromEntries(Object.entries({ title, body, ...data }).map(([k, v]) => [k, String(v)])),
      android: { priority: 'high' }
    }
  };
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify(msg)
  });
  return r.ok ? 'ok' : 'err ' + r.status + ' ' + (await r.text()).slice(0, 160);
}

// ---- decide ----
const upcoming = (feed.matches || []).filter(m => {
  const t = Date.parse(m.utc_date);
  if (!t) return false;
  return t >= now - 10 * 60000 && t <= now + WINDOW_MIN * 60000 && m.status !== 'FINISHED';
});

const at = await accessToken();
const users = await loadUsers(at);
console.log('users with token: ' + users.length + ', upcoming: ' + upcoming.length);

let sent = 0;
if (!upcoming.length) console.log('no upcoming matches in window');
for (const m of upcoming) {
  const id = String(m.id || arName(m));
  if (state[id]) continue;
  const kind = isImportant(m);
  const h = teamAr(m, 'home'), a = teamAr(m, 'away');
  const fans = users.filter(u => u.favs.some(f => (h && f === h) || (a && f === a)));
  const audience = kind ? users : fans;
  if (!audience.length) { if (DRY) console.log('skip (no audience): ' + h + ' x ' + a + ' kind=' + (kind || 'favourite-only')); continue; }

  const when = cairoTime(Date.parse(m.utc_date));
  const title = kind === 'final' ? '🏆 نهائي — ' + compName(m)
    : kind === 'derby' ? '🔥 ديربي النهاردة'
    : kind ? '⭐ ماتش كبير'
    : '⚽ ماتش فريقك';
  const body = `${h} × ${a} — ${when}${m.tv?.channels?.length ? ' • ' + m.tv.channels[0] : ''}`;
  if (DRY) { console.log('[dry] ' + title + ' | ' + body + ' -> ' + audience.length + ' devices'); state[id] = now; continue; }
  for (const u of audience) {
    const r = await send(u.token, title, body, { key: 'feed-' + id, match: id });
    if (r !== 'ok') console.log('send: ' + r);
    else sent++;
  }
  state[id] = now;
  console.log('pushed: ' + title + ' | ' + body + ' -> ' + audience.length);
}

// keep the state file small: drop entries older than 7 days
for (const k of Object.keys(state)) if (now - Number(state[k]) > 7 * 86400000) delete state[k];
fs.writeFileSync(STATE, JSON.stringify(state, null, 0));

// ---- broadcasts written by the dashboard (settings/push_*) ----
async function broadcasts(token, users) {
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
  const q = { structuredQuery: { from: [{ collectionId: 'settings' }], where: { fieldFilter: { field: { fieldPath: 'kind' }, op: 'EQUAL', value: { stringValue: 'push' } } } } };
  const r = await fetch(base + ':runQuery', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(q) });
  if (!r.ok) { console.log('broadcast query ' + r.status + ' ' + (await r.text()).slice(0, 200)); return 0; }
  const rows = await r.json();
  let total = 0;
  for (const row of rows) {
    const d = row.document; if (!d) continue;
    const f = d.fields || {};
    const str = k => (f[k] && f[k].stringValue) || '';
    if (str('status') !== 'pending') continue;
    const title = str('title'), body = str('body'), id = d.name.split('/').pop();
    let ok = 0, err = 0;
    for (const u of users) {
      const res = DRY ? 'dry' : await send(u.token, title, body, { key: 'bc-' + id });
      if (res === 'ok' || res === 'dry') ok++; else { err++; if (err < 4) console.log('broadcast send: ' + res); }
    }
    const fields = { ...f, status: { stringValue: DRY ? 'dry-run' : 'sent' }, sent_at: { stringValue: new Date().toISOString() }, sent_count: { integerValue: String(ok) }, fail_count: { integerValue: String(err) } };
    const patch = d.name + '?updateMask.fieldPaths=status&updateMask.fieldPaths=sent_at&updateMask.fieldPaths=sent_count&updateMask.fieldPaths=fail_count';
    const pr = await fetch(patch, { method: 'PATCH', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ fields }) });
    if (!pr.ok) console.log('broadcast mark ' + pr.status + ' ' + (await pr.text()).slice(0, 160));
    console.log('broadcast ' + id + ' -> ' + ok + ' ok / ' + err + ' err' + (DRY ? ' (dry run)' : ''));
    total += ok;
  }
  return total;
}
sent += await broadcasts(at, users);
console.log('sent messages: ' + sent);
