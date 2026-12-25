// Writes pro-players-riot-ids.json, the account list scripts/resolve-peaks.mjs works through: every
// pro in players.json, each account with its current Riot ID. The Riot IDs come from the site's
// /api/players, which the Riot IDs workflow keeps current; an account it has none for keeps the
// one already in the file, or is left out of the peak run until it has one.
//
//   node scripts/peak-accounts.mjs [--api <url>]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const API = args.includes('--api') ? args[args.indexOf('--api') + 1] : 'https://valorant-pro-trackers.araise197.workers.dev/api/players';
const OUT = new URL('../pro-players-riot-ids.json', import.meta.url);

const players = JSON.parse(readFileSync(new URL('../players.json', import.meta.url), 'utf8'));
const res = await fetch(API, { headers: { 'User-Agent': 'acchive-peaks (https://github.com/araise3/prodex)' } });
if (!res.ok) throw new Error(`${API} answered HTTP ${res.status}`);
const live = await res.json();

const riotIds = new Map(); // puuid -> Riot ID
if (existsSync(OUT)) for (const p of JSON.parse(readFileSync(OUT, 'utf8')).players || [])
  for (const a of p.accounts || []) if (a.puuid && a.riotId) riotIds.set(a.puuid.toLowerCase(), a.riotId);
for (const p of live.players || [])
  for (const a of p.accounts || []) if (a.puuid && a.riotId) riotIds.set(a.puuid.toLowerCase(), a.riotId);

let missing = 0;
const out = players.map(p => ({
  ...p,
  accounts: p.accounts.map(a => {
    const riotId = riotIds.get(a.puuid.toLowerCase()) ?? null;
    if (!riotId) missing++;
    return { puuid: a.puuid, riotId };
  }),
}));
writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), riotIdsUpdatedAt: live.riotIdsUpdatedAt ?? null, players: out }, null, 2) + '\n');
const accounts = out.reduce((n, p) => n + p.accounts.length, 0);
console.log(`Wrote pro-players-riot-ids.json: ${out.length} pros, ${accounts} accounts${missing ? `, ${missing} without a Riot ID yet` : ''}.`);
