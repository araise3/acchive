// Builds site/src/lib/player-links.json: each pro's Liquipedia page, or their vlr.gg profile where
// Liquipedia has none, for the names in the site's pros table.
//   node scripts/build-player-links.mjs [--vlr <player_urls.json>]
// --vlr: a file of vlr.gg profiles by lower-cased name (the NRG Scrapbook's player_urls.json);
// pros not in it link to a vlr.gg player search instead.
//
// A page counts only if it's a player page whose nationality matches the pro's country, so a
// same-named player from elsewhere is never linked. Where the plain name is someone else (or a
// disambiguation page), Liquipedia's "Name (Nationality player)" page is tried. Pros the check
// can't settle (dual nationals, pages under another name) are pinned in LIQUIPEDIA_PAGES (lib.mjs).
import { readFileSync, writeFileSync } from 'node:fs';
import { LIQUIPEDIA_PAGES } from './lib.mjs';

const API = 'https://liquipedia.net/valorant/api.php';
const args = process.argv.slice(2);
const vlrPath = args.includes('--vlr') ? args[args.indexOf('--vlr') + 1] : null;
const vlrUrls = vlrPath ? JSON.parse(readFileSync(vlrPath, 'utf8')) : {};
const players = JSON.parse(readFileSync(new URL('../players.json', import.meta.url), 'utf8'));

// Liquipedia's nationality categories ("Korean Players") by country code.
const NATIONALITY = {
  ar: 'Argentine', at: 'Austrian', au: 'Australian', be: 'Belgian', bg: 'Bulgarian', bm: 'Bermudian', br: 'Brazilian', ca: 'Canadian',
  ch: 'Swiss', cl: 'Chilean', cn: 'Chinese', co: 'Colombian', cz: 'Czech', de: 'German', dk: 'Danish', do: 'Dominican', ee: 'Estonian',
  eg: 'Egyptian', es: 'Spanish', fi: 'Finnish', fr: 'French', gb: 'British', gt: 'Guatemalan', hk: 'Hong Kong', hr: 'Croatian',
  hu: 'Hungarian', id: 'Indonesian', in: 'Indian', it: 'Italian', jp: 'Japanese', kg: 'Kyrgyz', kh: 'Cambodian', kr: 'Korean',
  kz: 'Kazakhstani', lt: 'Lithuanian', lv: 'Latvian', ma: 'Moroccan', md: 'Moldovan', mk: 'Macedonian', mn: 'Mongolian', mx: 'Mexican',
  my: 'Malaysian', nl: 'Dutch', no: 'Norwegian', nz: 'New Zealand', ph: 'Filipino', pk: 'Pakistani', pl: 'Polish', pt: 'Portuguese',
  ro: 'Romanian', rs: 'Serbian', ru: 'Russian', sa: 'Saudi Arabian', se: 'Swedish', sg: 'Singaporean', th: 'Thai', tr: 'Turkish',
  tw: 'Taiwanese', ua: 'Ukrainian', us: 'American', uy: 'Uruguayan', ve: 'Venezuelan', vn: 'Vietnamese',
};

let lastCall = 0;
async function api(params) {
  const wait = lastCall + 2100 - Date.now(); // Liquipedia asks for one request every 2 seconds
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastCall = Date.now();
  const res = await fetch(`${API}?${new URLSearchParams({ format: 'json', ...params })}`, {
    headers: { 'User-Agent': 'acchive-rosters/1.0 (https://github.com/araise3/acchive)', 'Accept-Encoding': 'gzip' },
  });
  if (!res.ok) throw new Error(`Liquipedia ${res.status}`);
  return res.json();
}

// Title -> { title (after redirects), player, nationalities, disambiguation } for up to 50 titles.
async function lookup(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    // Category lists are capped per request across the whole batch: follow "continue" until every
    // page has all of its categories.
    const pages = new Map(), hop = new Map();
    let cont = {};
    do {
      const j = await api({ action: 'query', titles: batch.join('|'), redirects: '1', prop: 'categories|pageprops', cllimit: 'max', clshow: '!hidden', ...cont });
      for (const r of [...(j.query.normalized || []), ...(j.query.redirects || [])]) hop.set(r.from, r.to);
      for (const p of Object.values(j.query.pages)) {
        const had = pages.get(p.title);
        pages.set(p.title, had ? { ...had, ...p, categories: [...(had.categories || []), ...(p.categories || [])] } : p);
      }
      cont = j.continue ?? null;
    } while (cont);
    for (const t of batch) {
      let to = t;
      for (let k = 0; k < 4 && hop.has(to); k++) to = hop.get(to);
      const p = pages.get(to);
      if (!p || p.missing !== undefined) continue;
      const cats = (p.categories || []).map(c => c.title.replace(/^Category:/, ''));
      out.set(t, {
        title: p.title,
        player: cats.includes('Players') || cats.includes('Staffs'), // retired pros are often staff now
        nationalities: cats.filter(c => / (Players|Staffs)$/.test(c)).map(c => c.replace(/ (Players|Staffs)$/, '')),
        disambiguation: p.pageprops?.disambiguation !== undefined,
      });
    }
  }
  return out;
}

const pageUrl = title => `https://liquipedia.net/valorant/${encodeURIComponent(title.replace(/ /g, '_')).replace(/%2F/g, '/')}`;
const vlrOf = p => vlrUrls[p.handle.toLowerCase()] ?? `https://www.vlr.gg/search/?q=${encodeURIComponent(p.handle)}&type=players`;
const nationalityOf = p => NATIONALITY[(p.countryCode || '').toLowerCase()];

const links = {}, noPage = [], doubtful = [];
const pinned = players.filter(p => Object.hasOwn(LIQUIPEDIA_PAGES, p.handle));
const rest = players.filter(p => !Object.hasOwn(LIQUIPEDIA_PAGES, p.handle));

// Pinned pages: trusted as they are.
for (const p of pinned) {
  const page = [LIQUIPEDIA_PAGES[p.handle]].flat()[0];
  if (page) links[p.handle] = pageUrl(page); else { links[p.handle] = vlrOf(p); noPage.push(p); }
}

const first = await lookup(rest.map(p => p.handle));
const retry = [];
for (const p of rest) {
  const hit = first.get(p.handle);
  const nat = nationalityOf(p);
  if (hit?.player && !hit.disambiguation && (!nat || hit.nationalities.includes(nat))) { links[p.handle] = pageUrl(hit.title); continue; }
  retry.push(p);
  if (hit?.player && !hit.disambiguation) doubtful.push({ p, page: hit.title, nationalities: hit.nationalities });
}
// Page names are case-sensitive after the first letter ("kitae" isn't "KiTae"): Liquipedia's
// case-insensitive exact title match finds the page's own spelling (a request per pro).
for (const p of retry) {
  if (first.get(p.handle)?.player) continue;
  const j = await api({ action: 'query', list: 'search', srsearch: p.handle, srwhat: 'nearmatch', srlimit: '5' });
  const title = j.query.search.map(r => r.title).find(t => t.toLowerCase() === p.handle.toLowerCase());
  if (title && title !== p.handle) p._spelling = title;
}
const spelled = await lookup(retry.filter(p => p._spelling).map(p => p._spelling));
for (const p of retry.filter(p => p._spelling)) {
  const hit = spelled.get(p._spelling);
  const nat = nationalityOf(p);
  if (hit?.player && !hit.disambiguation && (!nat || hit.nationalities.includes(nat))) { links[p.handle] = pageUrl(hit.title); p._done = true; }
  else if (hit?.player && !hit.disambiguation) doubtful.push({ p, page: hit.title, nationalities: hit.nationalities });
}
retry.splice(0, retry.length, ...retry.filter(p => !p._done));
const second = await lookup(retry.filter(nationalityOf).map(p => `${p.handle} (${nationalityOf(p)} player)`));
for (const p of retry) {
  const hit = nationalityOf(p) && second.get(`${p.handle} (${nationalityOf(p)} player)`);
  if (hit?.player) { links[p.handle] = pageUrl(hit.title); const d = doubtful.findIndex(x => x.p === p); if (d !== -1) doubtful.splice(d, 1); continue; }
  links[p.handle] = vlrOf(p);
  noPage.push(p);
}

const out = new URL('../site/src/lib/player-links.json', import.meta.url);
writeFileSync(out, JSON.stringify(Object.fromEntries(Object.entries(links).sort(([a], [b]) => a.localeCompare(b, 'en'))), null, 1) + '\n');
console.log(`${players.length - noPage.length} of ${players.length} pros on Liquipedia; ${noPage.length} link to vlr.gg`);
if (doubtful.length) {
  console.log('\nA player page under the name, but another nationality (linked to vlr.gg; pin it if it is them):');
  for (const { p, page, nationalities } of doubtful) console.log(`  ${p.handle} (${p.countryCode}, ${p.team || 'no team'}): ${page} is ${nationalities.join('/') || 'no nationality'}`);
}
console.log('\nNo Liquipedia page:');
for (const p of noPage.sort((a, b) => a.handle.localeCompare(b.handle, 'en'))) {
  if (!doubtful.some(d => d.p === p)) console.log(`  ${p.handle} (${p.countryCode || '?'}, ${p.team || 'no team'})`);
}
