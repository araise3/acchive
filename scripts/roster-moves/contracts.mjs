// Contract end years from Riot's Global Contract Database (GCD), a published Google Sheet
// with one tab per league. Only the handle, team and end year are read; the sheet's legal
// names and contact details are never stored.
//
// Rules when applying:
//  - rows are matched to our teams by team name (the sheet's tag column has typos), then tag
//  - a row updates players/coaches on that team who aren't leaving it
//  - an end year is only ever raised: the sheet tabs are updated at different times, so a
//    newer renewal we already logged must not be pulled back to an older end year

export const GCD_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRmmWiBmMMD43m5VtZq54nKlmj0ZtythsA1qCpegwx-iRptx2HEsG0T3cQlG1r2AIiKxBWnaurJZQ9Q/pub";
export const GCD_SHEETS = [
  { league: "AMERICAS", gid: "1856086064" },
  { league: "EMEA", gid: "0" },
  { league: "PACIFIC", gid: "1819901194" },
  { league: "CN", gid: "1474170664" },
];

// sheet team names that don't reduce to one of ours
const TEAM_ALIASES = { kruvisa: "KRU" };

export const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const stripSuffix = (s) => s.replace(/(esports|esport|gaming|gamingclub)$/, "");

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows;
}

// One sheet tab -> { league, updated, rows: [{ team, tag, name, year }] }
export function parseSheet(league, text) {
  const all = parseCsv(text);
  const updated = all[0] && /last update/i.test(all[0][0]) ? (all[0][1] || "").trim() : "";
  const headerAt = all.findIndex((r) => r.some((c) => /tournament handle/i.test(c)));
  if (headerAt < 0) throw new Error("GCD " + league + ": header row not found");
  const head = all[headerAt].map((c) => c.toLowerCase());
  const col = (re) => head.findIndex((c) => re.test(c));
  const iTeam = col(/^team$/), iName = col(/handle/), iEnd = col(/end date/), iTag = col(/team tag/);
  if ([iTeam, iName, iEnd].some((i) => i < 0)) throw new Error("GCD " + league + ": unexpected columns");
  const rows = [];
  for (const r of all.slice(headerAt + 1)) {
    const name = (r[iName] || "").trim();
    const year = Number(((r[iEnd] || "").match(/20\d\d/) || [])[0]);
    if (!name || !year) continue;
    rows.push({ team: (r[iTeam] || "").trim(), tag: iTag >= 0 ? (r[iTag] || "").trim() : "", name, year });
  }
  return { league, updated, rows };
}

export async function fetchGcd(fetchFn = fetch) {
  return Promise.all(GCD_SHEETS.map(async ({ league, gid }) => {
    const res = await fetchFn(GCD_URL + "?gid=" + gid + "&single=true&output=csv", { redirect: "follow" });
    if (!res.ok) throw new Error("GCD " + league + ": HTTP " + res.status);
    return parseSheet(league, await res.text());
  }));
}

function teamResolver(teams) {
  const byKey = new Map();
  for (const t of teams) {
    const n = norm(t.name);
    for (const k of [n, stripSuffix(n)]) if (k && !byKey.has(k)) byKey.set(k, t.code);
  }
  const codes = new Set(teams.map((t) => t.code));
  return (name, tag) => {
    const n = norm(name);
    return TEAM_ALIASES[n] || byKey.get(n) || byKey.get(stripSuffix(n)) || (codes.has(tag.toUpperCase()) ? tag.toUpperCase() : null);
  };
}

// Mutates data.entries. Returns a report of what changed and what couldn't be placed.
export function applyContracts(data, sheets) {
  const resolve = teamResolver(data.teams);
  const report = { checkedAt: new Date().toISOString(), sheets: {}, updated: [], unchanged: 0, leaving: 0, unknownTeams: [], unmatched: [] };
  const unknownTeams = new Set();
  for (const sheet of sheets) {
    report.sheets[sheet.league] = { updated: sheet.updated, rows: sheet.rows.length };
    for (const row of sheet.rows) {
      const code = resolve(row.team, row.tag);
      if (!code) { unknownTeams.add(row.team); continue; }
      const same = data.entries.filter((e) => e.team === code && norm(e.name) === norm(row.name));
      const hits = same.filter((e) => e.status !== "leave");
      if (!hits.length) { if (!same.length) report.unmatched.push(code + ":" + row.name); else report.leaving++; continue; }
      for (const e of hits) {
        if (e.contractYearEnd != null && e.contractYearEnd >= row.year) { report.unchanged++; continue; }
        report.updated.push({ team: code, name: e.name, from: e.contractYearEnd ?? null, to: row.year });
        e.contractYearEnd = row.year;
      }
    }
  }
  report.unknownTeams = [...unknownTeams];
  return report;
}
