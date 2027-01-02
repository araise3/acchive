// Checks the roster log (data/rosters.json) after moves were added by hand and fills in the rest:
//   node scripts/roster-moves/update.mjs           apply the rules, contract years and countries
//   node scripts/roster-moves/update.mjs --check   only print what would change
//
//  - a join also marks the player as leaving their old team, at the same level (moves.mjs)
//  - a move with only a news report or wiki as its source is rumored, not confirmed (sources.mjs)
//  - contract end years come from Riot's Global Contract Database (contracts.mjs)
//  - missing countries come from Liquipedia (countries.mjs)
// The rules for logging a move, and where to look for new ones: docs/roster-moves.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { applyContracts, fetchGcd } from './contracts.mjs';
import { lookupCountries } from './countries.mjs';
import { applyDepartureRule } from './moves.mjs';
import { enforceSourceRule } from './sources.mjs';

const check = process.argv.includes('--check');
const path = new URL('../../data/rosters.json', import.meta.url);
const before = readFileSync(path, 'utf8');
const data = JSON.parse(before);
const original = JSON.stringify(data);

const downgraded = enforceSourceRule(data);
if (downgraded) console.log(`${downgraded} confirmed move(s) only had a report as their source: now rumored`);
for (const e of applyDepartureRule(data)) console.log(`${e.team} ${e.name}: leaving (${e.confirmed}), from their join elsewhere`);

const contracts = applyContracts(data, await fetchGcd());
for (const u of contracts.updated) console.log(`${u.team} ${u.name}: contract ${u.from ?? 'none'} -> ${u.to}`);

const missing = [...new Set(data.entries.filter(e => !e.country && e.name).map(e => e.name))];
if (missing.length) {
  const found = await lookupCountries(missing);
  for (const e of data.entries) if (!e.country && found[e.name]?.code) e.country = found[e.name].code;
  for (const name of missing) console.log(`${name}: country ${found[name]?.code || `not found (${found[name]?.status ?? 'missing'})`}`);
}

if (JSON.stringify(data) === original) console.log('Nothing to change.');
else if (!check) {
  data.updatedAt = new Date().toISOString();
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
  console.log('Updated data/rosters.json');
}
