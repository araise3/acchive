// Writes data/vct-players.json: every player who played a tier 1 event (VCT: the international
// leagues, Masters, Champions) or a tier 2 one (VCT Challengers and Ascension) since franchising
// began in 2023, as Liquipedia lists them. scripts/build-status.mjs counts how many are on the list.
//
//   node scripts/build-vct-players.mjs [--cache <dir>] [--years 2023,2024,2025,2026]
//
// Tier 1 is VCT (VCT/<year>/... pages), tier 2 is VCL, the Challengers (VCL/<year>/... pages), each
// page that Liquipedia rates S, A or B (it rates most regional Challengers leagues B). Qualifiers,
// relegations, Road to VCL, Game Changers and showmatches are left out: their teams are mostly not
// Challengers teams. Rosters come from each page's
// {{Opponent}} / {{TeamCard}} lineups; pages that import their lineups from match data are read
// rendered (Liquipedia allows one parse request per 30 s, so a first run takes a while; everything
// is cached in --cache, default the system temp folder). Player links are followed through
// redirects to their current page. Roster data © Liquipedia contributors, CC BY-SA 3.0.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (flag, def) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : def);
const CACHE = opt('--cache', join(tmpdir(), 'acchive-vct-players'));
const YEARS = opt('--years', '2023,2024,2025,2026').split(',');
mkdirSync(join(CACHE, 'html'), { recursive: true });

const API = 'https://liquipedia.net/valorant/api.php';
const UA = 'acchive-rosters/1.0 (https://github.com/araise3/acchive)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cached = (name, make) => async () => {
  const file = join(CACHE, name);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const value = await make();
  writeFileSync(file, JSON.stringify(value));
  return value;
};
async function api(params, { post = false } = {}) {
  for (let attempt = 1; ; attempt++) {
    const body = new URLSearchParams({ format: 'json', ...params });
    const res = post
      ? await fetch(API, { method: 'POST', body, headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip' } })
      : await fetch(`${API}?${body}`, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip' } });
    if (res.ok) { await sleep(2500); return res.json(); }
    if (attempt === 4) throw new Error(`Liquipedia answered HTTP ${res.status}`);
    await sleep(60_000 * attempt);
  }
}

// ---- 1. every VCT/VCL page of those years ----
const titles = await cached('pages.json', async () => {
  const out = [];
  for (const prefix of YEARS.flatMap(y => [`VCT/${y}`, `VCL/${y}`])) {
    let cont = {};
    do {
      const j = await api({ action: 'query', list: 'allpages', apprefix: prefix, aplimit: '500', ...cont });
      out.push(...j.query.allpages.map(p => p.title));
      cont = j.continue ?? null;
    } while (cont);
  }
  return out;
})();
const SKIP = /Game Changers|Statistics|Showmatch|Additional Content|Player Information|Points|Media|Broadcast/i;

// ---- 2. their wikitext ----
async function wikitexts(list) {
  const out = {};
  for (let i = 0; i < list.length; i += 50) {
    const j = await api({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: list.slice(i, i + 50).join('|') }, { post: true });
    for (const p of Object.values(j.query.pages)) out[p.title] = p.revisions?.[0]?.slots?.main?.['*'] ?? null;
    process.stderr.write(`  page texts ${Math.min(i + 50, list.length)}/${list.length}\r`);
  }
  process.stderr.write('\n');
  return out;
}
const texts = await cached('texts.json', () => wikitexts(titles.filter(t => !SKIP.test(t))))();

// Liquipedia's rating from a page's infobox (1 = S, 2 = A, 3 = B, 4 = C); a subpage without one
// inherits its parent's.
const ownRating = t => {
  const m = /\|\s*liquipediatier\s*=\s*([^\n|}]*)/.exec(t || '');
  if (!m) return null;
  const v = m[1].trim();
  return /^(1|S)(-Tier)?$/i.test(v) ? 1 : /^(2|A)(-Tier)?$/i.test(v) ? 2 : /^(3|B)(-Tier)?$/i.test(v) ? 3 : 4;
};
const ratingOf = title => {
  for (let t = title; t.includes('/'); t = t.slice(0, t.lastIndexOf('/'))) {
    const r = ownRating(texts[t]);
    if (r !== null) return r;
  }
  return null;
};
const NOT_CHALLENGERS = /Qualifier|Relegation|Promotion|Up and Down|Access Series|Acess Series|ROAD TO|Weekly|OPEN WATER/i;
const tierOf = title => {
  const r = ratingOf(title);
  if (!r || r > 3) return 0;
  if (title.startsWith('VCT/')) return 1;
  return NOT_CHALLENGERS.test(title) ? 0 : 2;
};
const REGION_OF = [
  [/North America|Brazil|Latin America|LATAM|Americas/i, 'Americas'],
  [/DACH|EMEA|France|MENA|North East|Northern Europe|Spain|Türkiye|Turkey|Italy|Portugal|Poland|Baltic|Balkan|Eastern Europe|CIS|East|United Kingdom|Iberia/i, 'EMEA'],
  [/Japan|Korea|South Asia|Southeast Asia|Oceania|Pacific|Philippines|Vietnam|Indonesia|Malaysia|Singapore|Thailand|Hong Kong|Taiwan/i, 'Pacific'],
  [/China/i, 'China'],
];
const regionOf = title => REGION_OF.find(([re]) => re.test(title.split('/').slice(2).join('/')))?.[1] ?? 'International';

// ---- 3. lineups ----
function splitTop(s) {
  const parts = []; let depth = 0, cur = '';
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue; }
    if (two === '}}' || two === ']]') { depth--; cur += two; i++; continue; }
    if (s[i] === '|' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += s[i];
  }
  parts.push(cur);
  return parts;
}
function templates(text, name) {
  const out = []; const re = new RegExp('\\{\\{\\s*' + name + '\\s*\\|', 'g'); let m;
  while ((m = re.exec(text))) {
    let depth = 1, i = m.index + 2;
    for (; i < text.length && depth; i++) {
      if (text.startsWith('{{', i)) { depth++; i++; } else if (text.startsWith('}}', i)) { depth--; i++; }
    }
    out.push(text.slice(m.index + 2, i - 1).replace(/\}$/, ''));
  }
  return out;
}
const targs = inner => {
  const pos = [], named = {};
  for (const p of splitTop(inner).slice(1)) {
    const eq = p.indexOf('=');
    if (eq > 0 && /^[\w ]+$/.test(p.slice(0, eq).trim())) named[p.slice(0, eq).trim()] = p.slice(eq + 1).trim();
    else pos.push(p.trim());
  }
  return { pos, named };
};
const clean = s => String(s || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, '').trim();
function lineupsFromText(text) {
  const out = [];
  text = clean(text);
  for (const opp of templates(text, 'Opponent')) {
    const { named } = targs(opp);
    if (!named.players) continue;
    for (const per of templates(named.players, 'Person')) {
      const { pos, named: n } = targs(per);
      if (n.type === 'staff' || /coach|analyst|consultant|manager|inactive/i.test(n.role || '')) continue;
      if (/^(false|0|no)$/i.test(n.played || '')) continue;
      const name = clean(pos[0]);
      if (name) out.push({ name, link: clean(n.link) || name });
    }
  }
  for (const card of templates(text, 'TeamCard')) {
    const { named } = targs(card);
    for (let k = 1; k <= 10; k++) {
      const name = clean(named['p' + k]);
      if (!name || named[`p${k}played`] === 'false') continue;
      out.push({ name, link: clean(named[`p${k}link`]) || name });
    }
  }
  return out;
}
// Rendered pages: every player link inside a participant card (new style) or team card (old style).
const decode = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
function lineupsFromHtml(html) {
  html = decode(html);
  const out = [];
  for (const mem of html.split('team-participant-card__member"').slice(1)) {
    const a = /<span class="name"[^>]*><a href="\/valorant\/([^"?]+)"[^>]*>([^<]+)<\/a>/.exec(mem.slice(0, 2000));
    const role = /member-role-right">([^<]+)</.exec(mem.slice(0, 2000))?.[1] || '';
    if (a && !/coach|analyst|inactive|manager/i.test(role)) out.push({ name: a[2], link: decodeURIComponent(a[1]).replace(/_/g, ' ') });
  }
  for (const card of html.split('class="teamcard').slice(1)) {
    const body = card.slice(0, card.search(/class="teamcard|<\/table>\s*<\/div>\s*<\/div>/) + 1 || 8000);
    for (const row of body.split('<tr').slice(1)) {
      if (!/<th[^>]*>\s*\d\s*<\/th>/.test(row)) continue; // players are numbered rows; coaches are "C"
      const a = /<a href="\/valorant\/([^"?]+)"[^>]*>([^<]+)<\/a>/.exec(row.replace(/<span class="flag">[\s\S]*?<\/span>/g, ''));
      if (a) out.push({ name: a[2], link: decodeURIComponent(a[1]).replace(/_/g, ' ') });
    }
  }
  return out;
}

const events = titles.filter(t => !SKIP.test(t) && texts[t] && tierOf(t) > 0);
const imported = events.filter(t => /import\s*=\s*true/.test(texts[t]));
console.error(`${events.length} tier 1/2 pages, ${imported.length} with imported lineups`);
for (const [i, title] of imported.entries()) {
  const file = join(CACHE, 'html', title.replace(/[\/:]/g, '_') + '.json');
  if (existsSync(file)) continue;
  const res = await fetch(`${API}?${new URLSearchParams({ action: 'parse', page: title, prop: 'text', format: 'json' })}`, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip' } });
  if (!res.ok) { console.error(`  HTTP ${res.status} for ${title}, retrying later`); await sleep(60_000); continue; }
  writeFileSync(file, await res.text());
  console.error(`  rendered ${i + 1}/${imported.length}: ${title}`);
  await sleep(31_000);
}

// ---- 4. players, at their highest tier, newest event first ----
const key = link => link.replace(/_/g, ' ').trim().replace(/^./, c => c.toUpperCase()); // MediaWiki: first letter is case-insensitive
const players = new Map();
for (const title of [...events].sort().reverse()) {
  const tier = tierOf(title);
  const file = join(CACHE, 'html', title.replace(/[\/:]/g, '_') + '.json');
  const html = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).parse?.text?.['*'] ?? '' : '';
  for (const p of [...lineupsFromText(texts[title]), ...lineupsFromHtml(html)]) {
    if (!p.link || /[{}[\]]|^Template:|^Category:/.test(p.link)) continue;
    const k = key(p.link);
    const cur = players.get(k);
    if (!cur || tier < cur.tier) players.set(k, { page: k, name: p.name, tier, region: regionOf(title) });
    else if (tier === cur.tier && cur.region === 'International') cur.region = regionOf(title); // their league over Masters/Champions
  }
}
console.error(`${players.size} players`);

// ---- 5. follow renamed players' links to their current page ----
const pages = [...players.keys()];
const target = await cached(`redirects-${pages.length}.json`, async () => {
  const out = {};
  for (let i = 0; i < pages.length; i += 50) {
    const j = await api({ action: 'query', redirects: '1', titles: pages.slice(i, i + 50).join('|') }, { post: true });
    const hop = new Map([...(j.query.normalized || []), ...(j.query.redirects || [])].map(r => [r.from, r.to]));
    const missing = new Set(Object.values(j.query.pages).filter(p => p.missing !== undefined).map(p => p.title));
    for (const t of pages.slice(i, i + 50)) {
      let to = t;
      for (let n = 0; n < 3 && hop.has(to); n++) to = hop.get(to);
      out[t] = missing.has(to) ? null : to;
    }
    process.stderr.write(`  links ${Math.min(i + 50, pages.length)}/${pages.length}\r`);
  }
  process.stderr.write('\n');
  return out;
})();
const merged = new Map();
for (const p of players.values()) {
  const page = target[p.page] ?? null; // null: no page of their own (a red link)
  const k = page ?? `?${p.name}`;
  const cur = merged.get(k);
  if (!cur || p.tier < cur.tier) merged.set(k, { name: p.name, page, tier: p.tier, region: p.region });
  else if (p.tier === cur.tier && cur.region === 'International') cur.region = p.region;
}

const list = [...merged.values()].sort((a, b) => a.tier - b.tier || a.region.localeCompare(b.region) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
const out = `{"source":"Liquipedia (CC BY-SA 3.0)","years":${JSON.stringify(YEARS)},"generatedAt":${JSON.stringify(new Date().toISOString())},"players":[\n${list.map(p => JSON.stringify(p)).join(',\n')}\n]}\n`;
mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../data/vct-players.json', import.meta.url), out);
const t1 = list.filter(p => p.tier === 1).length;
console.log(`Wrote data/vct-players.json: ${list.length} players (${t1} tier 1, ${list.length - t1} tier 2 only).`);
