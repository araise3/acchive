// resolve-peaks.mjs — resolve each pro player's lifetime peak rank + RR via Tracker Network.
//
// Mirrors ascend-companion-re's peak lookup (`__ascTProf` / `__ascTProfParse` in
// patches/frontend_patches.py):
//   GET /api/v2/valorant/standard/profile/riot/<Riot ID>?source=overwolf-2
//   headers: TRN-API-Key (the key shipped in Valorant Tracker), Content-Type, User-Agent: OverwolfClient
// api.tracker.network answers non-browser clients with a Cloudflare JS challenge, so the request
// goes to the identical api.tracker.gg host (same path + key; the host tracker.gg's own website
// reads peak RR from, per the repo's README).
//
// Profiles that are private on tracker.gg get status `private`: the website source answers them with
// HTTP 451 CollectorResultStatus::Private (or privacy != public), while overwolf-2 answers 200 with
// only the non-ranked segments. `private` is NOT a final status, so private accounts are re-probed on
// every run and fill in automatically once the owner makes the profile public.
//
// Pacing: one request at a time, 2 s apart (the repo's cadence). No fuse; backs off on 429
// (honours Retry-After), retries 5xx/network with growing pauses, pauses 3 min on a 403 block
// page and aborts the run if the block persists.
// Resumable: every resolved account is appended to peak-results.jsonl; re-running skips done ids until
// their result is two weeks old. Then they are looked up again, so a new peak shows up.

import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';

// The Tracker Network client key, shipped in the Valorant Tracker app. Not a personal secret, but
// kept out of the tree anyway: set it as the TRN_API_KEY repo/Actions secret (the workflow does)
// or as an environment variable when running locally.
const API_KEY = process.env.TRN_API_KEY;
if (!API_KEY) {
  console.error('TRN_API_KEY is not set. In CI it comes from the repo secret; locally: $env:TRN_API_KEY="..." (PowerShell) or TRN_API_KEY="..." node scripts/resolve-peaks.mjs');
  process.exit(1);
}
// Overridable so the same script/cache can serve other player lists:
//   node scripts/resolve-peaks.mjs --in players-missing-peaks.json --out players-missing-peaks-with-peaks.json
const argVal = (flag, def) => { const i = process.argv.indexOf(flag); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const IN_FILE = argVal('--in', 'pro-players-riot-ids.json');
const CACHE_FILE = argVal('--cache', 'peak-results.jsonl'); // shared by default: one account is fetched once per RECHECK_DAYS
const OUT_FILE = argVal('--out', 'pro-players-with-peaks.json');
const GAP_MS = 2000;
const REQ_TIMEOUT_MS = 15000;
const RECHECK_DAYS = 14;
// Per run, oldest first. The workflow commits only at the end, so a run that hits its time limit loses
// everything; this keeps runs short when many results come due on the same day.
const MAX_RECHECKS = 100;
const FINAL_STATUSES = new Set(['ok', 'notFound', 'mismatch', 'noData']);
// `private` counts as resolved for the output, but stays out of FINAL_STATUSES so private accounts
// are re-probed on the next run (their peaks appear once the profile goes public).
const RESOLVED_STATUSES = new Set([...FINAL_STATUSES, 'private']);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Repo's __ascTierOf: Iron1=3 … Ascendant3=23, Immortal1-3=24-26, Radiant=27, else 0.
const TIERS = ['iron', 'bronze', 'silver', 'gold', 'platinum', 'diamond', 'ascendant', 'immortal'];
function tierOf(n) {
  const m = /^(iron|bronze|silver|gold|platinum|diamond|ascendant|immortal) ([123])$/i.exec(n);
  if (m) return 3 + TIERS.indexOf(m[1].toLowerCase()) * 3 + (+m[2] - 1);
  return /^radiant$/i.test(n) ? 27 : 0;
}

// Repo's __ascTProfParse plus the platformUserIdentifier identity check from __ascTPkPump.
function parseProfile(j, requestedId) {
  const d = j?.data;
  if (!d) return { status: 'noData', why: 'no data' };
  if (j?.errors) return { status: 'noData', why: 'api errors: ' + JSON.stringify(j.errors).slice(0, 160) };
  const pv = d.metadata?.privacy;
  if (pv && pv !== 'public' && pv !== 'ranked') return { status: 'ok', peak: null, why: `privacy=${pv}` };
  const ident = d.platformInfo?.platformUserIdentifier;
  if (typeof ident === 'string' && ident.toLowerCase() !== requestedId.toLowerCase())
    return { status: 'mismatch', peak: null, why: `answered for ${ident}` };
  const seg = (Array.isArray(d.segments) ? d.segments : []).find((x) => x?.type === 'peak-rating');
  // Tracker serves recent accounts under stats.peakRating, but accounts whose peak is from an
  // older act / that lack current-act ranked games under stats.peakRank. Read both (repo reads only peakRating).
  const s = seg?.stats?.peakRating ?? seg?.stats?.peakRank ?? null;
  const name = typeof s?.metadata?.tierName === 'string' ? s.metadata.tierName.trim() : '';
  if (!name) return { status: 'ok', peak: null, why: 'no peak-rating segment' };
  const tier = tierOf(name);
  const v = s.value;
  const rr = v != null && v !== '' && Number.isFinite(+v) ? Math.round(+v) : null;
  const act = typeof s?.metadata?.actName === 'string' ? s.metadata.actName.trim() : null;
  const peak = { tier, name, rr, act };
  if (!tier) return { status: 'ok', peak: null, why: `unknown tier name "${name}"`, rawPeak: peak };
  return { status: 'ok', peak };
}

// Distinguish "private on tracker.gg" from "genuinely no ranked data": the website's own source
// applies the privacy gate (HTTP 451 CollectorResultStatus::Private, or privacy != public), while
// overwolf-2 answers 200 with only the non-ranked segments (DM/TDM) for such profiles.
async function probeWebsitePrivacy(riotId) {
  const url = `https://api.tracker.gg/api/v2/valorant/standard/profile/riot/${encodeURIComponent(riotId)}?source=tracker-website`;
  const headers = { 'Content-Type': 'application/json', 'TRN-API-Key': API_KEY, 'User-Agent': 'OverwolfClient' };
  try {
    const res = await fetch(url, { headers });
    const j = await res.json().catch(() => null);
    if (res.status === 451) {
      const code = j?.errors?.[0]?.code || 'CollectorResultStatus::Private';
      return { private: true, why: `website source: private (HTTP 451, ${code})` };
    }
    if (res.ok) {
      const pv = j?.data?.metadata?.privacy;
      if (pv && pv !== 'public' && pv !== 'ranked') return { private: true, why: `website source: privacy=${pv}` };
    }
    return { private: false };
  } catch {
    return { private: false };
  }
}

async function fetchPeak(riotId) {
  const url = `https://api.tracker.gg/api/v2/valorant/standard/profile/riot/${encodeURIComponent(riotId)}?source=overwolf-2`;
  const headers = { 'Content-Type': 'application/json', 'TRN-API-Key': API_KEY, 'User-Agent': 'OverwolfClient' };
  let attempt = 0;
  let nf404 = 0; // dedicated counter: the riot endpoint is intermittently flaky (200<->404 for the same id)
  for (;;) {
    const ac = new AbortController();
    const tm = setTimeout(() => ac.abort(), REQ_TIMEOUT_MS);
    let res, body;
    try {
      res = await fetch(url, { headers, signal: ac.signal });
      body = await res.text();
    } catch (e) {
      clearTimeout(tm);
      attempt++;
      if (attempt > 4) return { status: 'error', error: `network: ${e.message}` };
      console.log(`    network/${e.name} for ${riotId}, retry ${attempt} in ${30 * attempt}s`);
      await sleep(30000 * attempt);
      continue;
    }
    clearTimeout(tm);
    if (res.status === 429) {
      attempt++;
      if (attempt > 8) return { status: 'error', error: '429 after 8 retries' };
      const ra = Number(res.headers.get('retry-after'));
      const wait = Number.isFinite(ra) && ra > 0 ? Math.round(ra * 1000) : 30000 * attempt;
      console.log(`    429 for ${riotId}, retry ${attempt} in ${Math.round(wait / 1000)}s`);
      await sleep(wait);
      continue;
    }
    if (res.status === 401) return { status: 'error', error: '401 unauthorized', abortRun: true };
    if (res.status === 403) {
      const blocked = body.trimStart().startsWith('<'); // Cloudflare block page, not JSON
      if (blocked) {
        attempt++;
        if (attempt > 3) return { status: 'error', error: '403 block page persists', abortRun: true };
        console.log(`    403 block page for ${riotId}, pausing 180s (retry ${attempt})`);
        await sleep(180000);
        continue;
      }
      return { status: 'error', error: '403 ' + body.slice(0, 160) };
    }
    if (res.status === 404) {
      nf404++;
      if (nf404 > 2) return { status: 'notFound', peak: null };
      console.log(`    404 for ${riotId}, retry ${nf404} in 4s (endpoint flakiness)`);
      await sleep(4000);
      continue;
    }
    if (res.status >= 500) {
      attempt++;
      if (attempt > 4) return { status: 'error', error: `HTTP ${res.status} after retries` };
      console.log(`    HTTP ${res.status} for ${riotId}, retry ${attempt} in ${30 * attempt}s`);
      await sleep(30000 * attempt);
      continue;
    }
    if (res.status === 451) {
      let code = 'CollectorResultStatus::Private';
      try { code = JSON.parse(body)?.errors?.[0]?.code || code; } catch {}
      return { status: 'private', why: `tracker profile private (HTTP 451, ${code})` };
    }
    if (!res.ok) return { status: 'error', error: 'HTTP ' + res.status };
    let j;
    try { j = JSON.parse(body); } catch { return { status: 'error', error: 'unparseable JSON' }; }
    return parseProfile(j, riotId);
  }
}

const beats = (a, b) => a.tier > b.tier || (a.tier === b.tier && (a.rr ?? -1) > (b.rr ?? -1));

function describe(rec) {
  if (rec.status === 'ok' && rec.peak) return `${rec.peak.name}${rec.peak.rr != null ? ' ' + rec.peak.rr + ' RR' : ''}${rec.peak.act ? ' (' + rec.peak.act + ')' : ''}`;
  return `${rec.status}${rec.why ? ': ' + rec.why : ''}${rec.error ? ': ' + rec.error : ''}`;
}

const input = JSON.parse(readFileSync(IN_FILE, 'utf8'));

// Resume: load previously resolved accounts.
const done = new Map(); // lowercase riotId -> record
if (existsSync(CACHE_FILE)) {
  for (const line of readFileSync(CACHE_FILE, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const rec = JSON.parse(line);
      if (FINAL_STATUSES.has(rec.status)) done.set(rec.riotId.toLowerCase(), rec);
    } catch {}
  }
  console.log(`Resuming: ${done.size} accounts already resolved.`);
}

// Build the unique task list (one request per distinct Riot ID, like the repo's one-per-player rule).
const tasks = [];
const due = []; // resolved, but long enough ago to look up again
const cutoff = Date.now() - RECHECK_DAYS * 86400000;
const seen = new Set();
let noId = 0;
for (const p of input.players) {
  for (const a of p.accounts || []) {
    if (!a.riotId || typeof a.riotId !== 'string' || !a.riotId.includes('#')) { noId++; continue; }
    const k = a.riotId.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    const prev = done.get(k);
    if (prev && Date.parse(prev.at) > cutoff) continue;
    (prev ? due : tasks).push({ puuid: a.puuid ?? null, riotId: a.riotId, handle: p.handle, prev });
  }
}
if (noId) console.log(`Warning: ${noId} account(s) without a usable riotId skipped.`);
due.sort((a, b) => (Date.parse(a.prev.at) || 0) - (Date.parse(b.prev.at) || 0));
const rechecks = due.slice(0, MAX_RECHECKS);
if (due.length) console.log(`${due.length} result(s) older than ${RECHECK_DAYS} days, checking ${rechecks.length} of them again.`);
tasks.push(...rechecks);
const total = tasks.length;
console.log(`Resolving ${total} accounts (${done.size - rechecks.length} cached, ~${Math.ceil(tasks.length * (GAP_MS + 400) / 60000)} min at 2 s spacing).`);

let last = 0, n = 0, aborted = null;
for (const task of tasks) {
  const wait = last + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  const rec = await fetchPeak(task.riotId);
  if (rec.status === 'ok' && !rec.peak) {
    // overwolf-2 hid the peak; check the website source to tell "private" from "no ranked data".
    const w = await probeWebsitePrivacy(task.riotId);
    if (w.private) {
      rec.status = 'private';
      rec.why = (rec.why ? rec.why + '; ' : '') + w.why;
    }
    await sleep(GAP_MS); // keep pacing honest for the extra request
  }
  const outRec = { puuid: task.puuid, riotId: task.riotId, handle: task.handle, at: new Date().toISOString(), ...rec };
  if (rec.rawPeak) outRec.rawPeak = rec.rawPeak;
  // A lifetime peak only goes up, so a second look that finds none (private by now, a flaky answer) or
  // a lower one leaves the stored peak alone. After an error the result stays due for the next run.
  const { prev } = task;
  const keep = prev?.peak && prev.puuid === task.puuid && (!rec.peak || beats(prev.peak, rec.peak));
  if (!prev || rec.status !== 'error') appendFileSync(CACHE_FILE, JSON.stringify(keep ? { ...prev, at: outRec.at } : outRec) + '\n');
  n++;
  console.log(`[${n}/${total}] ${task.handle} (${task.riotId}) -> ${describe(outRec)}${prev ? ` (was ${describe(prev)}${keep ? ', kept' : ''})` : ''}`);
  if (rec.abortRun) { aborted = outRec; console.log(`\nRun aborted: ${rec.error}. Progress saved; re-run later to continue.`); break; }
}

// Compact the cache: keep one record per Riot ID. `private` accounts are re-probed on every run
// and each probe appends a line; without this the cache would grow with identical lines. A record
// that differs from the stored one only in its `at` timestamp keeps the stored line, so an
// unchanged run leaves the cache byte-identical and the workflow commits nothing. Final results are
// the exception: their `at` decides when they are looked up again.
if (existsSync(CACHE_FILE)) {
  const latest = new Map(); // riotId -> { line, rec }
  for (const line of readFileSync(CACHE_FILE, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let rec;
    try { rec = JSON.parse(line); } catch { continue; }
    const k = rec.riotId.toLowerCase();
    const prev = latest.get(k);
    if (prev) {
      const a = { ...prev.rec, at: null };
      const b = { ...rec, at: null };
      if (!FINAL_STATUSES.has(rec.status) && JSON.stringify(a) === JSON.stringify(b)) continue; // same data, newer probe: keep the old line
    }
    latest.set(k, { line, rec });
  }
  writeFileSync(CACHE_FILE, [...latest.values()].map((v) => v.line).join('\n') + '\n');
}

// Merge into the final JSON: per-account peak + per-player best peak across accounts.
const byId = new Map();
if (existsSync(CACHE_FILE)) {
  for (const line of readFileSync(CACHE_FILE, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const rec = JSON.parse(line); byId.set(rec.riotId.toLowerCase(), rec); } catch {}
  }
}
const out = JSON.parse(readFileSync(IN_FILE, 'utf8'));
const stats = { ok: 0, noPeak: 0, private: 0, notFound: 0, mismatch: 0, noData: 0, error: 0, unresolved: 0 };
const tierCount = new Map();
for (const p of out.players) {
  let best = null;
  for (const a of p.accounts || []) {
    const rec = a.riotId ? byId.get(a.riotId.toLowerCase()) : undefined;
    if (rec && RESOLVED_STATUSES.has(rec.status)) {
      a.peak = rec.peak ?? null;
      a.peakStatus = rec.status;
      if (rec.why) a.peakWhy = rec.why;
      if (rec.rawPeak) a.rawPeak = rec.rawPeak;
      stats[rec.status === 'ok' ? (rec.peak ? 'ok' : 'noPeak') : rec.status]++;
      const pk = rec.peak;
      if (pk && (!best || beats(pk, best.peak))) {
        best = { peak: pk, riotId: a.riotId, puuid: a.puuid ?? null };
      }
    } else {
      a.peak = null;
      a.peakStatus = rec ? rec.status : 'unresolved';
      stats[rec ? 'error' : 'unresolved']++;
    }
  }
  p.peak = best ? best.peak : null;
  p.peakRiotId = best ? best.riotId : null;
  p.peakPuuid = best ? best.puuid : null;
  if (best) tierCount.set(best.peak.tier, (tierCount.get(best.peak.tier) ?? 0) + 1);
}
// Keep the previous resolvedAt when nothing about the peaks changed, so an unchanged run leaves
// the output byte-identical and the workflow commits nothing.
let prevOut = null;
if (existsSync(OUT_FILE)) {
  try { prevOut = JSON.parse(readFileSync(OUT_FILE, 'utf8')); } catch {}
}
out.resolvedAt =
  prevOut && JSON.stringify(prevOut.players) === JSON.stringify(out.players) && prevOut.resolvedAt
    ? prevOut.resolvedAt
    : new Date().toISOString();
out.resolvedAccounts = byId.size;
writeFileSync(OUT_FILE, JSON.stringify(out, null, 2));

const nameOf = (t) => (t >= 27 ? 'Radiant' : t >= 24 ? 'Immortal ' + (t - 23) : t >= 21 ? 'Ascendant ' + (t - 20) : t >= 18 ? 'Diamond ' + (t - 17) : t >= 15 ? 'Platinum ' + (t - 14) : t >= 12 ? 'Gold ' + (t - 11) : t >= 9 ? 'Silver ' + (t - 8) : t >= 6 ? 'Bronze ' + (t - 5) : t >= 3 ? 'Iron ' + (t - 2) : '?');
console.log('\n=== Summary ===');
console.log(`players: ${out.players.length}, accounts resolved: ${byId.size}`);
console.log(`account results: ${JSON.stringify(stats)}`);
console.log('player peaks by tier:', [...tierCount.entries()].sort((a, b) => b[0] - a[0]).map(([t, c]) => `${nameOf(t)}: ${c}`).join(', '));
console.log(`Wrote ${OUT_FILE}`);
if (aborted) process.exitCode = 1;
