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
const W = 900, PAD = 16;
const C = { bg: '#0d1117', panel: '#161b22', line: '#30363d', text: '#e6edf3', dim: '#8b949e', on: '#3fb950', off: '#565e69' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = (a, b) => `${b ? ((100 * a) / b).toFixed(1).replace(/\.0$/, '') : 0}% (${a}/${b})`;

const svg = [];
let y = PAD;
const text = (x, ty, s, { size = 13, fill = C.text, weight = 400 } = {}) =>
  svg.push(`<text x="${x}" y="${ty}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text>`);

const share = items => pct(items.filter(i => i.ok).length, items.length);

// Items as squares, filled left to right, top to bottom. Small squares (cell < 8) leave out the names
// and are drawn as one path per colour: thousands of elements would only bloat the file.
function squares(x, ty, cols, items, cell, gap) {
  const at = i => [x + (i % cols) * (cell + gap), ty + Math.floor(i / cols) * (cell + gap)];
  if (cell < 8) {
    for (const ok of [true, false]) {
      const d = items.map((it, i) => (it.ok === ok ? `M${at(i).join(' ')}h${cell}v${cell}h-${cell}z` : '')).join('');
      if (d) svg.push(`<path fill="${ok ? C.on : C.off}" d="${d}"/>`);
    }
    return;
  }
  items.forEach((it, i) => {
    const [cx, cy] = at(i);
    svg.push(`<rect x="${cx}" y="${cy}" width="${cell}" height="${cell}" rx="2" fill="${it.ok ? C.on : C.off}"><title>${esc(it.name)}</title></rect>`);
  });
}
const box = (x, ty, w, h) => svg.push(`<rect x="${x}" y="${ty}" width="${w}" height="${h}" rx="4" fill="${C.panel}" stroke="${C.line}"/>`);

// A row of boxes, one per group: the name, its share on a second line, then the squares. Every box
// has the same number of square rows, so they end level and their widths compare the group sizes.
// Groups too small to fill a box as wide as their label share the last column, stacked.
// Returns the row's height.
const BOX_PAD = 8, HEAD = 42, BOX_GAP = 6, MIN = 112;
function row(ty, groups, cell, gap) {
  groups = groups.filter(g => g.items.length);
  const step = cell + gap, free = W - 2 * PAD;
  const width = cols => 2 * BOX_PAD + cols * step - gap;
  const fit = rows => {
    const big = [], small = [];
    for (const g of groups) {
      const cols = Math.ceil(g.items.length / rows);
      if (width(cols) < MIN) small.push(g);
      else big.push({ ...g, cols, w: width(cols) });
    }
    const n = big.length + (small.length ? 1 : 0);
    const spare = free - big.reduce((sum, g) => sum + g.w, 0) - (small.length ? MIN : 0) - (n - 1) * BOX_GAP;
    return { rows, big, small, spare };
  };
  let rows = 1;
  while (fit(rows).spare < 0) rows++;
  const { big, small, spare } = fit(rows);
  const height = n => HEAD + n * step - gap + BOX_PAD;

  // what's left of the row goes to the stacked column, or else evenly to the boxes
  const smallW = MIN + spare, smallCols = Math.floor((smallW - 2 * BOX_PAD + gap) / step);
  const smallH = small.map(g => height(Math.ceil(g.items.length / smallCols)));
  const h = Math.max(big.length ? height(rows) : 0, smallH.reduce((a, b) => a + b, 0) + Math.max(0, small.length - 1) * BOX_GAP);

  const draw = (g, x, by, w, bh, cols) => {
    box(x, by, w, bh);
    text(x + BOX_PAD, by + 17, g.label, { size: 12, weight: 600 });
    text(x + BOX_PAD, by + 32, share(g.items), { size: 11, fill: C.dim });
    squares(x + BOX_PAD, by + HEAD, cols, g.items, cell, gap);
  };
  let x = PAD;
  big.forEach((g, i) => {
    const extra = small.length ? 0 : Math.floor(spare / big.length) + (i < spare % big.length ? 1 : 0);
    draw(g, x, ty, g.w + extra, h, g.cols);
    x += g.w + extra + BOX_GAP;
  });
  // stacked boxes split the row's height evenly when they fit that way
  const even = Math.floor((h - (small.length - 1) * BOX_GAP) / small.length);
  const stretch = smallH.every(sh => sh <= even);
  let by = ty;
  small.forEach((g, i) => {
    const bh = i === small.length - 1 ? ty + h - by : stretch ? even : smallH[i];
    draw(g, x, by, smallW, bh, smallCols);
    by += bh + BOX_GAP;
  });
  return h;
}

// What the colours mean, at the top right.
{
  let x = W - PAD;
  for (const [label, fill, w] of [['Missing', C.off, 58], ['Covered', C.on, 62]]) {
    x -= w;
    svg.push(`<rect x="${x}" y="${y + 4}" width="10" height="10" rx="2" fill="${fill}"/>`);
    text(x + 15, y + 13, label, { size: 11, fill: C.dim });
    x -= 12;
  }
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
  // Regions two by two, their teams four to a row. The squares are as large as lets the biggest
  // roster stay on one line, so every box is the same height.
  const rw = (W - 2 * PAD - PAD) / 2, tw = (rw - 3 * BOX_GAP) / 4;
  const most = Math.max(...byRegion.flatMap(r => r.teams.map(t => t.players.length)));
  const cell = Math.max(8, Math.min(11, Math.floor((tw - 2 * BOX_PAD + 2) / most) - 2));
  const cols = Math.floor((tw - 2 * BOX_PAD + 2) / (cell + 2));
  const teamH = 26 + Math.ceil(most / cols) * (cell + 2) - 2 + BOX_PAD;
  for (let i = 0; i < byRegion.length; i += 2) {
    const pair = byRegion.slice(i, i + 2);
    pair.forEach((r, j) => {
      const x = PAD + j * (rw + PAD);
      text(x, y + 12, `${r.region}: ${share(r.teams.flatMap(t => t.players))}`, { size: 12 });
      r.teams.forEach((t, k) => {
        const tx = x + (k % 4) * (tw + BOX_GAP), ty = y + 20 + Math.floor(k / 4) * (teamH + BOX_GAP);
        box(tx, ty, tw, teamH);
        text(tx + BOX_PAD, ty + 17, `${t.code} ${t.players.filter(p => p.ok).length}/${t.players.length}`, { size: 11, fill: C.dim });
        squares(tx + BOX_PAD, ty + 26, cols, t.players, cell, 2);
      });
    });
    const lines = Math.ceil(Math.max(...pair.map(r => r.teams.length)) / 4);
    const rowH = 20 + lines * (teamH + BOX_GAP) - BOX_GAP;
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
    y += row(y, groups, tier === 1 ? 7 : 5, 1) + 14;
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
  y += row(y, groups, 8, 2) + PAD;
}

const out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y}" viewBox="0 0 ${W} ${y}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">
<rect width="${W}" height="${y}" rx="8" fill="${C.bg}"/>
${svg.join('\n')}
</svg>
`;
writeFileSync(new URL('../.github/assets/status.svg', import.meta.url), out);
console.log(`Wrote .github/assets/status.svg (${W}×${y}, ${(out.length / 1024).toFixed(0)} KB).`);
