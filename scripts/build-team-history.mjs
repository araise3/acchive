// Builds site/src/lib/team-history.json: for every VCT partner team, who held each of its five
// starting seats at every VCT event since 2023 (China's partners left out).
//   node scripts/build-team-history.mjs <data dir>
// The data dir holds the NRG Scrapbook's scraped files: player_buckets.json, match_results.json and
// match_players.json (from vlr.gg), agent_roles.json (agent -> role), player_urls.json (vlr.gg
// profiles) and liquipedia_rosters.json (Liquipedia page names). Esports World Cup events are left
// out: they're not VCT.
//
// The seat model is the Scrapbook's roster timeline: an event's five seats are the five players with
// the most maps for the team there. A sixth with at least half the maps of the seat it most likely
// shared splits that seat. A seat is a succession chain, not a person: a continuing player keeps
// their column, a returning one takes back their old column if it is free, and anyone new takes the
// free column whose last holder played the same role (Duelist, Initiator, Controller, Sentinel): reduxx
// takes over zekken's column, not just the first free one. A player's role at an event is the role of
// the agents they played most there. Events are ordered by their first match.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fold, PARTNER_TEAMS } from './lib.mjs';

const dir = process.argv[2];
if (!dir) throw new Error('Usage: node scripts/build-team-history.mjs <data dir>');
const read = name => JSON.parse(readFileSync(join(dir, name), 'utf8'));
const buckets = read('player_buckets.json');
const results = read('match_results.json').rows;
const matchPlayers = read('match_players.json').rows;
const agentKey = a => String(a).toLowerCase().replace(/[^a-z]/g, '');
const roleOf = new Map(Object.entries(read('agent_roles.json')).map(([a, r]) => [agentKey(a), r]));
const players = JSON.parse(readFileSync(new URL('../players.json', import.meta.url), 'utf8'));
const vlrUrls = read('player_urls.json'); // lower-cased vlr name -> vlr.gg profile
const liquipediaRosters = read('liquipedia_rosters.json').teams;

// ---- links ----
// A player's name links to their Liquipedia page, else their vlr.gg profile. Liquipedia pages come
// from the team's own Liquipedia roster, so a same-named player elsewhere is never linked. These
// players aren't on it under their vlr name; each page was checked against the player's country.
// Governor (Peter No) is Korean American, listed as American there. (Bati and cgrs have no page of
// their own, so they link to vlr.)
const LIQUIPEDIA_PAGES = {
  Kada: 'KAdavra', garnetS: 'GarnetS', ban: 'Ban', lenne: 'Lenne', Surf: 'Surf', qck: 'AmbitioN', AtaKaptan: 'ATA KAPTAN',
  sh1n: 'Shin', NagZ: 'Nagzet', benG: 'BenG', infiltrator: 'Infiltrator', nzr: 'Nozwerr', KiTae: 'KiTae', RgLMeister: 'RgLM',
  FiNESSE: 'FNS', Serial: 'SerialKiller', Governor: 'Governor',
};
const liquipediaUrl = page => `https://liquipedia.net/valorant/${encodeURIComponent(page.replace(/ /g, '_'))}`;
const lpTeamByName = new Map(Object.keys(liquipediaRosters).map(n => [fold(n), n]));
function playerLinks(teamName, names) {
  const roster = liquipediaRosters[lpTeamByName.get(fold(teamName))] ?? {};
  const pages = new Map([...(roster.players ?? []), ...(roster.formerPlayers ?? [])].map(x => [fold(x.id), x.id]));
  const links = {};
  for (const name of names) {
    const page = pages.get(fold(name)) ?? LIQUIPEDIA_PAGES[name];
    const url = page ? liquipediaUrl(page) : vlrUrls[name.toLowerCase()];
    if (url) links[name] = url;
  }
  return links;
}

const NUM_SEATS = 5;
const MIN_OVERFLOW_SHARE = 1 / 3; // a sixth player needs half the maps of the seat they share

// ---- events ----
const eventDate = new Map(); // event id -> first match date
for (const r of results) if (!eventDate.has(r.e) || r.date < eventDate.get(r.e)) eventDate.set(r.e, r.date);

// Short labels, as in a roster sheet: one team plays in one region and the year is shown apart, so
// "Vct 2026 Americas Kickoff" -> "Kickoff", "Valorant Masters Toronto 2025" -> "Toronto".
function eventLabel(name) {
  let m;
  if ((m = /^Valorant Masters (\w+) \d{4}$/.exec(name))) return m[1];
  if (/^Valorant Champions \d{4}$/.test(name)) return 'Champs';
  if (/LOCK\/\/IN/i.test(name)) return 'LOCK//IN';
  if ((m = /^(?:Vct|Champions Tour) \d{4} (?:Americas |Emea |EMEA |Pacific |China )?(.+)$/.exec(name))) {
    return { 'Last Chance Qualifier': 'LCQ', 'Champions China Qualifier': 'Qualifier', 'Champions Qualifier': 'Qualifier' }[m[1]] ?? m[1].replace(/^Masters /, '');
  }
  return name;
}
const isVct = name => !/^Esports World Cup/.test(name);
const events = {};
for (const [id, e] of Object.entries(buckets.events)) {
  if (isVct(e.name)) events[id] = { label: eventLabel(e.name), name: e.name, date: eventDate.get(Number(id)) ?? null, international: e.region === 'International' };
}

// ---- seats ----
const seatMaps = seat => seat.occupants.reduce((n, o) => n + o.maps, 0);

function eventSeats(playerMaps, eventId, playerDates, previous) {
  const sorted = [...playerMaps].sort((a, b) => b[1] - a[1]);
  const seats = sorted.slice(0, NUM_SEATS).map(([player, maps]) => ({ occupants: [{ player, maps }] }));
  for (const [player, maps] of sorted.slice(NUM_SEATS)) {
    seats.sort((a, b) => seatMaps(a) - seatMaps(b));
    if (maps / (maps + seatMaps(seats[0])) >= MIN_OVERFLOW_SHARE) seats[0].occupants.push({ player, maps });
  }
  return seats.map(seat => {
    const occupants = [...seat.occupants];
    // Who played first sits on top in a split seat.
    if (occupants.length > 1) occupants.sort((a, b) => (playerDates.get(`${eventId}:${a.player}`) || '').localeCompare(playerDates.get(`${eventId}:${b.player}`) || ''));
    const byMaps = [...occupants].sort((a, b) => b.maps - a.maps);
    let primary = byMaps[0].player;
    // A starter who stepped out for part of an event keeps the seat over their stand-in.
    if (occupants.length > 1) {
      const continuing = byMaps.filter(o => previous.includes(o.player));
      if (continuing.length === 1) primary = continuing[0].player;
    }
    return { occupants, primary };
  });
}

// Ordered picks of k items from a list, in list order first.
function* permutations(items, k) {
  if (k === 0) { yield []; return; }
  for (let i = 0; i < items.length; i++) {
    for (const rest of permutations([...items.slice(0, i), ...items.slice(i + 1)], k - 1)) yield [items[i], ...rest];
  }
}

function rosterRows(team) {
  const perEvent = new Map(); // event -> Map(player -> maps)
  for (const b of buckets.buckets) {
    if (b.t !== team) continue;
    if (!perEvent.has(b.e)) perEvent.set(b.e, new Map());
    const m = perEvent.get(b.e);
    m.set(b.p, (m.get(b.p) || 0) + (b.maps || 0));
  }
  const ids = [...perEvent.keys()].filter(id => events[id]).sort((a, b) => (eventDate.get(a) || '').localeCompare(eventDate.get(b) || '') || a - b);

  const ownMatches = new Map();
  for (const r of results) if (r.team1 === team || r.team2 === team) ownMatches.set(r.id, r);
  const playerDates = new Map(); // `${event}:${player}` -> first match date
  const roleCounts = new Map(); // `${event}:${player}` -> Map(role -> maps)
  for (const mp of matchPlayers) {
    if (mp.t !== team || !ownMatches.has(mp.m)) continue;
    const r = ownMatches.get(mp.m);
    const key = `${r.e}:${mp.p}`;
    if (!playerDates.has(key) || r.date < playerDates.get(key)) playerDates.set(key, r.date);
    if (!roleCounts.has(key)) roleCounts.set(key, new Map());
    for (const agent of mp.ag || []) {
      const role = roleOf.get(agentKey(agent));
      if (role) roleCounts.get(key).set(role, (roleCounts.get(key).get(role) || 0) + 1);
    }
  }
  const top = counts => [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const add = (into, counts) => { for (const [r, n] of counts || []) into.set(r, (into.get(r) || 0) + n); return into; };
  // Players flex between events, so a newcomer's role is the one they played most over their whole
  // time on the team, and a column's role the one its holder played most over their last 3 events.
  const careerRole = new Map();
  for (const [key, counts] of roleCounts) {
    const player = key.slice(key.indexOf(':') + 1);
    careerRole.set(player, add(careerRole.get(player) || new Map(), counts));
  }
  const roleOfPlayer = player => top(careerRole.get(player) || []);

  let columns = new Array(NUM_SEATS).fill(null);
  const columnHistory = Array.from({ length: NUM_SEATS }, () => []); // the holder's recent role counts per column
  const home = new Map(); // player -> the column they last held
  const rows = ids.map(id => {
    const seats = eventSeats(perEvent.get(id), id, playerDates, columns);
    const assigned = new Array(NUM_SEATS).fill(null);
    const rest = [];
    for (const s of seats) {
      const i = columns.indexOf(s.primary);
      if (i !== -1 && !assigned[i]) assigned[i] = s; else rest.push(s);
    }
    const rest2 = [];
    for (const s of rest) {
      const i = home.get(s.primary);
      if (i !== undefined && !assigned[i]) assigned[i] = s; else rest2.push(s);
    }
    // Newcomers go where their role was: the free columns are matched to them with the fewest role
    // mismatches; ties keep the first free column for the first newcomer.
    const free = assigned.map((s, i) => (s ? -1 : i)).filter(i => i !== -1);
    const columnRole = columnHistory.map(h => top(h.slice(-3).reduce(add, new Map())));
    const roles = rest2.map(s => roleOfPlayer(s.primary));
    let best = null;
    for (const perm of permutations(free, rest2.length)) {
      const cost = perm.reduce((n, col, k) => n + (roles[k] && columnRole[col] && roles[k] === columnRole[col] ? 0 : 1), 0);
      if (!best || cost < best.cost) best = { cost, perm };
    }
    best?.perm.forEach((col, k) => { assigned[col] = rest2[k]; });
    const previousColumns = columns;
    columns = assigned.map(s => s?.primary ?? null);
    assigned.forEach((s, i) => {
      if (!s) return;
      home.set(s.primary, i);
      if (columns[i] !== previousColumns[i]) columnHistory[i] = [];
      columnHistory[i].push(roleCounts.get(`${id}:${s.primary}`));
    });
    return {
      event: String(id),
      seats: assigned.map(s => s && { primary: s.primary, occupants: s.occupants.map(o => [o.player, o.maps]) }),
    };
  });
  const roles = Object.fromEntries([...careerRole.keys()].map(p => [p, roleOfPlayer(p)]).filter(([, r]) => r));
  return { rows, roles };
}

// ---- colours ----
// A colour per player, like a roster spreadsheet's: its bright first row (toned a little so it
// doesn't glare on a dark page), then its lighter tints, all light enough for black names (4.5:1).
// Players take colours in order of first appearance: the first in palette order that stays far
// from every player whose block touches theirs, in normal and in red-green colour-blind vision
// (OKLab distance ×100, Machado 2009), and a little less far from everyone in the same event; then a
// clean-up pass recolours and swaps while that brings close pairs down. Of six approaches tried on
// all teams, this one left no touching pair closer than 15 (8 for colour-blind readers).
const PALETTE = ['#33e0e6', '#e64ce6', '#ff9f1a', '#f2e830', '#38e04a', '#f03c3c', '#4a86e8', '#b4a7d6', '#93c47d', '#e06666',
  '#f9cb9c', '#a4c2f4', '#ffe599', '#8e7cc3', '#6fa8dc', '#f6b26b', '#76a5af', '#c27ba0', '#b6d7a8', '#ffd966', '#6d9eeb',
  '#e69138', '#d5a6bd', '#f1c232', '#9fc5e8', '#ea9999', '#a2c4c9', '#dd7e6b', '#6aa84f', '#b7b7b7', '#d9d9d9'];
const SPREAD = 25; // from players whose blocks touch
const ROW_SPREAD = 20; // from the rest of the five at the same event
const toLinear = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const CVD = {
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
};
function oklab(hex, cvd) {
  let v = toLinear(hex);
  if (cvd) v = CVD[cvd].map(r => Math.max(0, Math.min(1, r[0] * v[0] + r[1] * v[1] + r[2] * v[2])));
  const [l, m, s] = [[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]]
    .map(r => Math.cbrt(r[0] * v[0] + r[1] * v[1] + r[2] * v[2]));
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const distance = (a, b, cvd) => { const x = oklab(a, cvd), y = oklab(b, cvd); return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
// Colour-blind distances count for more: they're the ones that run short.
const apart = (a, b) => Math.min(distance(a, b), 1.6 * distance(a, b, 'deuteranopia'), 1.6 * distance(a, b, 'protanopia'));

function playerColors(rows) {
  const order = [], touching = new Map(), together = new Map();
  const touch = (a, b) => { if (a === b) return; for (const [x, y] of [[a, b], [b, a]]) { if (!touching.has(x)) touching.set(x, new Set()); touching.get(x).add(y); } };
  rows.forEach((row, i) => row.seats.forEach((seat, c) => {
    const here = seat?.occupants.map(o => o[0]) ?? [];
    for (const p of here) if (!order.includes(p)) order.push(p);
    for (const p of here) for (const other of row.seats) for (const [q] of other?.occupants ?? []) {
      if (q !== p) { if (!together.has(p)) together.set(p, new Set()); together.get(p).add(q); }
    }
    here.forEach((p, k) => {
      if (k) touch(here[k - 1], p);
      for (const q of row.seats[c + 1]?.occupants ?? []) touch(p, q[0]);
      for (const q of rows[i + 1]?.seats[c]?.occupants ?? []) touch(p, q[0]);
    });
  }));
  const colors = {};
  for (const p of order) {
    const near = [...(touching.get(p) || [])].map(q => colors[q]).filter(Boolean);
    const sameEvent = [...(together.get(p) || [])].map(q => colors[q]).filter(Boolean);
    const score = c => Math.min(100, ...near.map(n => apart(c, n)), ...sameEvent.map(n => apart(c, n) + SPREAD - ROW_SPREAD));
    // One colour per player on a team: a shared colour reads as the same player.
    const taken = new Set(Object.values(colors));
    const free = PALETTE.filter(c => !taken.has(c));
    colors[p] = free.find(c => score(c) >= SPREAD) ?? free.reduce((a, b) => (score(b) > score(a) ? b : a), free[0] ?? PALETTE[0]);
  }
  polish(colors, order, touching, together);
  return colors;
}

// Hill-climb on the greedy result: keep recolouring or swapping players while that lowers the
// penalty, which counts touching pairs closer than SPREAD and same-event pairs closer than ROW_SPREAD.
function polish(colors, order, touching, together) {
  const cache = new Map();
  const d = (a, b) => { const k = a < b ? a + b : b + a; if (!cache.has(k)) cache.set(k, apart(a, b)); return cache.get(k); };
  const cost = (p, c) => {
    let x = 0;
    for (const q of touching.get(p) || []) x += 4 * Math.max(0, SPREAD - d(c, colors[q])) ** 2;
    for (const q of together.get(p) || []) if (!touching.get(p)?.has(q)) x += Math.max(0, ROW_SPREAD - d(c, colors[q])) ** 2;
    return x;
  };
  for (let round = 0, improved = true; improved && round < 50; round++) {
    improved = false;
    for (const p of order) {
      const now = cost(p, colors[p]);
      if (!now) continue;
      const taken = new Set(Object.values(colors));
      for (const c of PALETTE) if (!taken.has(c) && cost(p, c) < now - 1e-9) { colors[p] = c; improved = true; break; }
      if (improved) continue;
      for (const q of order) {
        if (q === p) continue;
        const [cp, cq] = [colors[p], colors[q]], before = now + cost(q, cq);
        colors[p] = cq; colors[q] = cp;
        if (cost(p, cq) + cost(q, cp) < before - 1e-9) { improved = true; break; }
        colors[p] = cp; colors[q] = cq;
      }
    }
  }
}

// ---- teams ----
const byName = new Map([...new Set(buckets.buckets.map(b => b.t))].map(n => [fold(n), n]));
const teams = {};
for (const p of players) {
  // China's partners are left out.
  if (!p.teamCode || !PARTNER_TEAMS.has(p.teamCode) || p.region === 'China' || teams[p.teamCode]) continue;
  const vlr = byName.get(fold(p.team));
  const { rows, roles } = vlr ? rosterRows(vlr) : { rows: [], roles: {} };
  teams[p.teamCode] = {
    name: p.team,
    region: p.region,
    roles, // the role each player played most for the team
    colors: playerColors(rows),
    links: playerLinks(p.team, [...new Set(rows.flatMap(r => r.seats.flatMap(s => s?.occupants.map(o => o[0]) ?? [])))]),
    rows,
  };
}

const used = new Set(Object.values(teams).flatMap(t => t.rows.map(r => r.event)));
const out = {
  events: Object.fromEntries(Object.entries(events).filter(([id]) => used.has(id))),
  through: [...eventDate.values()].sort().at(-1),
  teams,
};
const path = new URL('../site/src/lib/team-history.json', import.meta.url);
writeFileSync(path, JSON.stringify(out) + '\n');
const withRows = Object.values(teams).filter(t => t.rows.length);
console.log(`${withRows.length} of ${Object.keys(teams).length} partner teams, ${used.size} events, through ${out.through}; ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
