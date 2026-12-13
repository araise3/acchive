// Draws .github/assets/status.svg, the README's status overview: how much of each VCT partner
// roster is on the list, how many of the tier 1 and tier 2 players since 2023 are, and how many
// listed accounts have a peak rank yet. One square per player or account, green when it's
// covered, grey when it's still missing.
//
//   node scripts/build-status.mjs [--rostermania <file>]
//
// Rosters come from Rostermania's data file (default ../rostermania/data/rostermania.json), read the
// same way scripts/roster-changes.mjs reads it; without one the roster panel is left out. Peaks come
// from site/src/lib/peaks.json. Tier 1 and 2 players come from data/vct-players.json
// (scripts/build-vct-players.mjs); a player counts as listed when a pro's Liquipedia page
// (site/src/lib/player-links.json) is theirs, or, without a page, by name. The Peaks workflow runs
// this after every peak refresh.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fold, PARTNER_TEAMS } from './lib.mjs';

const args = process.argv.slice(2);
const rmPath = args.includes('--rostermania') ? args[args.indexOf('--rostermania') + 1] : new URL('../../rostermania/data/rostermania.json', import.meta.url);
const players = JSON.parse(readFileSync(new URL('../players.json', import.meta.url), 'utf8'));
const peaks = JSON.parse(readFileSync(new URL('../site/src/lib/peaks.json', import.meta.url), 'utf8')).accounts;
const links = JSON.parse(readFileSync(new URL('../site/src/lib/player-links.json', import.meta.url), 'utf8'));
const vctFile = new URL('../data/vct-players.json', import.meta.url);

const REGIONS = ['Americas', 'EMEA', 'Pacific', 'China'];
const RM_REGION = { AMER: 'Americas', EMEA: 'EMEA', APAC: 'Pacific', CN: 'China' };
const W = 900, PAD = 16, CELL = 11, GAP = 2;
const C = { bg: '#0d1117', panel: '#161b22', line: '#30363d', text: '#e6edf3', dim: '#8b949e', on: '#3fb950', off: '#6e7681' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = (a, b) => `${b ? ((100 * a) / b).toFixed(1).replace(/\.0$/, '') : 0}% (${a}/${b})`;

const svg = [];
let y = PAD;
const text = (x, ty, s, { size = 13, fill = C.text, weight = 400 } = {}) =>
  svg.push(`<text x="${x}" y="${ty}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text>`);

// A box with a label and its items as squares, filled left to right, top to bottom.
// Small squares (cell < 8) leave out the names: thousands of them would only bloat the file.
function tile(x, ty, w, label, items, cell = CELL, gap = GAP) {
  const cols = Math.max(1, Math.floor((w - 12 + gap) / (cell + gap)));
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const h = 24 + rows * (cell + gap) - gap + 8;
  svg.push(`<rect x="${x}" y="${ty}" width="${w}" height="${h}" rx="4" fill="${C.panel}" stroke="${C.line}"/>`);
  text(x + 6, ty + 16, label, { size: 11, fill: C.dim });
  items.forEach((it, i) => {
    const cx = x + 6 + (i % cols) * (cell + gap), cy = ty + 24 + Math.floor(i / cols) * (cell + gap);
    const fill = it.ok ? C.on : C.off;
    svg.push(cell < 8
      ? `<rect x="${cx}" y="${cy}" width="${cell}" height="${cell}" fill="${fill}"/>`
      : `<rect x="${cx}" y="${cy}" width="${cell}" height="${cell}" rx="2" fill="${fill}"><title>${esc(it.name)}</title></rect>`);
  });
  return h;
}

// A row of boxes, one per group, each as wide as its share of the items but at least wide enough
// for its label. Returns the row's height.
function row(ty, groups, cell = CELL, gap = GAP) {
  groups = groups.filter(g => g.items.length);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const MIN = 120, free = W - 2 * PAD - (groups.length - 1) * 6;
  const small = groups.filter(g => (free * g.items.length) / total < MIN);
  const big = total - small.reduce((n, g) => n + g.items.length, 0), rest = free - small.length * MIN;
  let x = PAD, h = 0;
  for (const g of groups) {
    const w = small.includes(g) ? MIN : g === groups.at(-1) ? W - PAD - x : Math.round((rest * g.items.length) / big);
    h = Math.max(h, tile(x, ty, w, `${g.label}: ${pct(g.items.filter(i => i.ok).length, g.items.length)}`, g.items, cell, gap));
    x += w + 6;
  }
  return h;
}

// ---- Partner rosters, from Rostermania ----
// A player is on a team while their newest entry there is not a leave (rumours count, as on the
// list); they are covered when a listed pro has their handle. Rostermania logs moves, so a team
// whose lineup it never logged also counts the listed pros on that team.
const listed = new Set(players.map(p => fold(p.handle)));
if (existsSync(rmPath)) {
  const rm = JSON.parse(readFileSync(rmPath, 'utf8'));
  const newest = (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.loggedAt).localeCompare(String(a.loggedAt));
  const teams = rm.teams.filter(t => PARTNER_TEAMS.has(t.code));
  const rosters = new Map(teams.map(t => [t.code, new Map()]));
  for (const e of [...rm.entries].sort(newest)) {
    const roster = rosters.get(e.team);
    if (!roster || e.kind !== 'player' || !e.name || roster.has(fold(e.name))) continue;
    roster.set(fold(e.name), e);
  }
  const byRegion = REGIONS.map(region => ({
    region,
    teams: teams.filter(t => RM_REGION[t.region] === region).map(t => ({
      code: t.code,
      players: [
        ...[...rosters.get(t.code).values()].filter(e => e.status !== 'leave').map(e => ({ name: e.name, ok: listed.has(fold(e.name)) })),
        ...players.filter(p => p.teamCode === t.code && !rosters.get(t.code).has(fold(p.handle))).map(p => ({ name: p.handle, ok: true })),
      ].sort((a, b) => b.ok - a.ok || a.name.localeCompare(b.name)),
    })),
  }));
  const all = byRegion.flatMap(r => r.teams.flatMap(t => t.players));
  text(PAD, y + 14, `Partner rosters on the list: ${pct(all.filter(p => p.ok).length, all.length)}`, { size: 15, weight: 600 });
  y += 28;
  // Regions two by two, their teams four to a row.
  const rw = (W - 2 * PAD - PAD) / 2, tw = (rw - 3 * 6) / 4;
  for (let i = 0; i < byRegion.length; i += 2) {
    let rowH = 0;
    byRegion.slice(i, i + 2).forEach((r, j) => {
      const x = PAD + j * (rw + PAD);
      const ps = r.teams.flatMap(t => t.players);
      text(x, y + 12, `${r.region}: ${pct(ps.filter(p => p.ok).length, ps.length)}`, { size: 12 });
      let ty = y + 20, h = 0;
      r.teams.forEach((t, k) => {
        if (k && k % 4 === 0) { ty += h + 6; h = 0; }
        const ok = t.players.filter(p => p.ok).length;
        h = Math.max(h, tile(x + (k % 4) * (tw + 6), ty, tw, `${t.code} ${ok}/${t.players.length}`, t.players));
      });
      rowH = Math.max(rowH, ty + h - y);
    });
    y += rowH + 16;
  }
  y += 8;
} else console.warn(`No Rostermania data at ${rmPath}: leaving out the roster panel.`);

// ---- Tier 1 and tier 2 players since 2023, from Liquipedia ----
if (existsSync(vctFile)) {
  const vct = JSON.parse(readFileSync(vctFile, 'utf8'));
  const page = url => (/liquipedia\.net\/valorant\/(.+)$/.exec(url)?.[1] ?? '').replace(/_/g, ' ');
  const listedPages = new Set(Object.values(links).map(page).filter(Boolean).map(fold));
  const unlinked = new Set(players.filter(p => !page(links[p.handle] || '')).map(p => fold(p.handle)));
  const items = vct.players.map(p => ({
    ...p,
    ok: p.page ? listedPages.has(fold(p.page)) || unlinked.has(fold(p.name)) : listed.has(fold(p.name)),
  }));
  text(PAD, y + 14, `Tier 1 and 2 players since ${vct.years[0]} on the list: ${pct(items.filter(i => i.ok).length, items.length)}`, { size: 15, weight: 600 });
  y += 28;
  for (const [tier, label] of [[1, 'Tier 1 (VCT)'], [2, 'Tier 2 only (VCL)']]) {
    const mine = items.filter(i => i.tier === tier);
    text(PAD, y + 12, `${label}: ${pct(mine.filter(i => i.ok).length, mine.length)}`, { size: 12 });
    y += 20;
    const groups = [...REGIONS, 'International'].map(region => ({
      label: region,
      items: mine.filter(i => i.region === region).sort((a, b) => b.ok - a.ok || a.name.localeCompare(b.name)),
    }));
    y += row(y, groups, tier === 1 ? 7 : 5, 1) + 12;
  }
  y += 8;
} else console.warn('No data/vct-players.json: leaving out the tier 1 and 2 panel.');

// ---- Peak ranks, per account ----
const accounts = players.flatMap(p => p.accounts.map((a, i) => ({
  region: p.region || p.baseRegion || 'No region',
  name: i ? `${p.handle} (alt ${i})` : p.handle,
  ok: Boolean(peaks[a.puuid.toLowerCase()]),
  key: `${p.teamCode ? 0 : 1}${p.team || ''}${p.handle}`,
})));
text(PAD, y + 14, `Accounts with a peak rank: ${pct(accounts.filter(a => a.ok).length, accounts.length)}`, { size: 15, weight: 600 });
y += 28;
{
  const groups = [...REGIONS, 'No region'].map(region => ({
    label: region,
    items: accounts.filter(a => a.region === region).sort((a, b) => b.ok - a.ok || a.key.localeCompare(b.key)),
  }));
  y += row(y, groups) + PAD;
}

const out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y}" viewBox="0 0 ${W} ${y}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">
<rect width="${W}" height="${y}" rx="8" fill="${C.bg}"/>
${svg.join('\n')}
</svg>
`;
writeFileSync(new URL('../.github/assets/status.svg', import.meta.url), out);
console.log(`Wrote .github/assets/status.svg (${W}×${y}, ${(out.length / 1024).toFixed(0)} KB).`);
