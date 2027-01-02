// Looks up missing player and coach countries on Liquipedia (used by update.mjs).

const API = "https://liquipedia.net/valorant/api.php";
// Liquipedia's API terms ask for an identifying User-Agent and gzip
const HEADERS = { "User-Agent": "acchive-rosters/1.0 (https://github.com/araise3/acchive)", "Accept-Encoding": "gzip" };
const BATCH = 50;
const PAUSE_MS = 2500; // between batches, inside Liquipedia's rate limit

// country name -> ISO code (from Intl), plus Liquipedia spellings
let byName = null;
function countryNames() {
  if (byName) return byName;
  byName = new Map();
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    if (["FX", "UK", "EU", "UN", "XA", "XB", "QO", "ZZ"].includes(code)) continue; // obsolete / non-country codes
    try { const n = names.of(code); if (n && n !== code && !byName.has(n.toLowerCase())) byName.set(n.toLowerCase(), code); } catch {}
  }
  Object.entries({
    "usa": "US", "united states": "US", "uk": "GB", "united kingdom": "GB", "england": "GB-ENG", "scotland": "GB-SCT", "wales": "GB-WLS",
    "south korea": "KR", "korea": "KR", "russia": "RU", "turkey": "TR", "türkiye": "TR", "czech republic": "CZ", "czechia": "CZ",
    "vietnam": "VN", "taiwan": "TW", "hong kong": "HK", "macau": "MO", "north macedonia": "MK", "bosnia and herzegovina": "BA",
    "ivory coast": "CI", "uae": "AE", "united arab emirates": "AE", "saudi arabia": "SA", "the netherlands": "NL", "netherlands": "NL",
  }).forEach(([n, c]) => byName.set(n, c));
  return byName;
}

export function toCountryCode(raw) {
  const s = String(raw || "").replace(/\[\[|\]\]|\{\{|\}\}/g, "").split("|").pop().trim().toLowerCase();
  if (!s) return "";
  if (/^[a-z]{2}$/.test(s)) return s.toUpperCase();
  return countryNames().get(s) || "";
}

const cap = (n) => n.charAt(0).toUpperCase() + n.slice(1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// names -> { name: { status, code?, page?, raw? } }
export async function lookupCountries(names, { fetchImpl = fetch, pause = PAUSE_MS } = {}) {
  const result = {};
  for (let i = 0; i < names.length; i += BATCH) {
    if (i) await sleep(pause);
    const batch = names.slice(i, i + BATCH);
    const url = API + "?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&redirects=1&titles=" + encodeURIComponent(batch.map(cap).join("|"));
    const res = await fetchImpl(url, { headers: HEADERS });
    if (!res.ok) throw new Error("Liquipedia API HTTP " + res.status);
    const q = (await res.json()).query || {};
    // map normalized / redirected titles back to the requested name
    const back = new Map(batch.map((n) => [cap(n), n]));
    for (const x of q.normalized || []) back.set(x.to, back.get(x.from));
    for (const x of q.redirects || []) back.set(x.to, back.get(x.from) || x.from);
    for (const p of q.pages || []) {
      const req = back.get(p.title) || p.title;
      if (p.missing || !p.revisions) { result[req] = { status: "missing" }; continue; }
      const t = p.revisions[0].slots.main.content || "";
      // a shared handle: don't guess which person it is
      if (/\{\{\s*disambig/i.test(t) || /may refer to/i.test(t)) { result[req] = { status: "disambiguation", page: p.title }; continue; }
      const raw = (t.match(/\|\s*country\s*=\s*([^\n|}]*)/) || [, ""])[1].trim();
      const code = toCountryCode(raw);
      result[req] = { status: code ? "ok" : raw ? "unknown-country" : "no-country", page: p.title, raw, code };
    }
  }
  return result;
}
