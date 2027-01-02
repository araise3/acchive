// Confirmation rule: a move is only "confirmed" when the source is a first-party announcement
// (the org's own account or site, or the player/coach themselves). News outlets, reporters and
// wikis such as Sheep Esports, Lion Esports or Liquipedia count as "rumored" until the org posts.

export const REPORT_DOMAINS = [
  "sheepesports.com",
  "lionesports.com",
  "liquipedia.net",
  "vlr.gg",
  "thespike.gg",
  "dotesports.com",
  "dexerto.com",
  "upcomer.com",
  "esports.gg",
  "invenglobal.com",
  "inven.co.kr",
  "reddit.com",
];

// Overview pages that list rumours without an article behind them: never a valid source.
const UNSOURCED_PAGES = [/^https?:\/\/(www\.)?lionesports\.com\/transfers\/?(\?.*)?$/i];
export const isUnsourcedPage = (url) => UNSOURCED_PAGES.some((re) => re.test(String(url || "").trim()));

// "Complete roster" round-ups (e.g. Sheep's ".../team-heretics-complete-vct-emea-2027-roster/en")
// recap moves that were leaked earlier in their own articles: link and date those instead.
const ROUNDUP_PATH = /(complete|completed|full|final)-[a-z0-9-]*roster|roster-(complete|revealed|recap)/i;
export function isRosterRoundup(url) {
  let u;
  try { u = new URL(String(url || "").trim()); } catch { return false; }
  return isReportSource(u.href) && ROUNDUP_PATH.test(u.pathname);
}

// A VLR match page (e.g. vlr.gg/792043/fluxo-w7m-vs-elevate-vct-2027-...) records who the org
// actually fielded in an official match, so it can confirm a lineup. VLR news articles can't.
export function isMatchRecord(url) {
  let u;
  try { u = new URL(String(url || "").trim()); } catch { return false; }
  const host = u.hostname.toLowerCase();
  return (host === "vlr.gg" || host.endsWith(".vlr.gg")) && /^\/\d+\/[a-z0-9-]+-vs-[a-z0-9-]+\/?$/i.test(u.pathname);
}

export function isReportSource(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return false; }
  if (isMatchRecord(url)) return false;
  return REPORT_DOMAINS.some((d) => host === d || host.endsWith("." + d));
}

// Downgrades "confirmed" rows that only have a report as source. Returns how many changed.
export function enforceSourceRule(data) {
  let n = 0;
  for (const e of data.entries) {
    if (e.confirmed === "confirmed" && isReportSource(e.source)) { e.confirmed = "rumored"; n++; }
  }
  return n;
}
