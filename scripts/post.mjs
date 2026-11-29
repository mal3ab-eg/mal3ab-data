// Runs after update.mjs: adds Arabic team names, crests and match details to data/data.json. Fails soft.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { decorate, addDetails } from './enrich.mjs';
const OUT = 'data/data.json';
try {
  const result = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  let old = {};
  try { old = JSON.parse(execSync('git show HEAD:data/data.json', { maxBuffer: 50 * 1024 * 1024 }).toString()); } catch (e) { console.log('[post] no previous data', e.message.slice(0, 80)); }
  decorate(result);
  await addDetails(result, old);
  fs.writeFileSync(OUT, JSON.stringify(result));
  console.log('[post] done');
} catch (e) { console.log('[post] failed, data left as is:', e.message); }
