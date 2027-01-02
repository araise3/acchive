import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyContracts } from '../scripts/roster-moves/contracts.mjs';
import { departureFromJoin } from '../scripts/roster-moves/moves.mjs';
import { enforceSourceRule, isUnsourcedPage } from '../scripts/roster-moves/sources.mjs';

const log = JSON.parse(await readFile(new URL('../data/rosters.json', import.meta.url), 'utf8'));

test('the committed roster log is well formed', () => {
  const codes = new Set(log.teams.map(t => t.code));
  assert.equal(codes.size, log.teams.length, 'team codes are unique');
  assert.equal(new Set(log.entries.map(e => e.id)).size, log.entries.length, 'entry ids are unique');
  for (const e of log.entries) {
    const at = `${e.team} ${e.name}`;
    assert.ok(codes.has(e.team), `${at}: unknown team`);
    assert.ok(['player', 'coach'].includes(e.kind), `${at}: kind`);
    assert.ok(['stay', 'join', 'leave', 'open'].includes(e.status), `${at}: status`);
    assert.ok(['confirmed', 'rumored', 'unknown'].includes(e.confirmed), `${at}: confirmed`);
    assert.ok([null, 'IGL', 'HC', 'AC', 'A'].includes(e.role), `${at}: role`);
    assert.ok(e.country, `${at}: country`);
    assert.ok(!isUnsourcedPage(e.source), `${at}: overview page as source`);
  }
});

test('no logged move is confirmed by a report alone', () => {
  assert.equal(enforceSourceRule(structuredClone(log)), 0);
});

test('a join marks the player as leaving their old team, but a rumor never undoes a renewal', () => {
  const join = { team: 'B', kind: 'player', name: 'x', status: 'join', confirmed: 'rumored', source: 'https://example.com/a', date: '2027-01-01' };
  const stay = confirmed => ({ team: 'A', kind: 'player', name: 'X', status: 'stay', confirmed });
  const open = stay('unknown'), renewed = stay('confirmed');
  departureFromJoin({ entries: [join, open] }, join);
  assert.deepEqual([open.status, open.confirmed, open.source], ['leave', 'rumored', join.source]);
  departureFromJoin({ entries: [join, renewed] }, join);
  assert.equal(renewed.status, 'stay');
  // Two people share a handle: PRX's alecks (FR) and FULL SENSE's Alecks (IT).
  const namesake = { ...stay('unknown'), country: 'FR' };
  departureFromJoin({ entries: [{ ...join, country: 'IT' }, namesake] }, { ...join, country: 'IT' });
  assert.equal(namesake.status, 'stay');
});

test('contract years are only ever raised', () => {
  const entry = (name, contractYearEnd) => ({ team: 'A', name, status: 'stay', contractYearEnd });
  const data = { teams: [{ code: 'A', name: 'Alpha' }], entries: [entry('up', 2026), entry('down', 2028)] };
  applyContracts(data, [{ league: 'L', updated: '', rows: ['up', 'down'].map(name => ({ team: 'Alpha', tag: 'A', name, year: 2027 })) }]);
  assert.deepEqual(data.entries.map(e => e.contractYearEnd), [2027, 2028]);
});
