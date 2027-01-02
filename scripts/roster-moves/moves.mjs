// Rule: when someone is reported or announced as joining a team, the same announcement also
// marks them as leaving the team they're on, at the same confirmation level, until the old
// team posts its own announcement. A departure that's already confirmed is never touched.

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const RANK = { unknown: 0, rumored: 1, confirmed: 2 };

// Applies the rule for one join entry. Returns the entries it changed.
export function departureFromJoin(data, join) {
  if (!join || join.status !== "join") return [];
  const level = join.confirmed === "confirmed" ? "confirmed" : "rumored";
  const changed = [];
  for (const o of data.entries) {
    if (o === join || o.team === join.team || o.kind !== join.kind || norm(o.name) !== norm(join.name)) continue;
    if (o.country && join.country && o.country !== join.country) continue; // two people with the same handle
    if (o.status === "join") continue; // two rumoured destinations: leave both alone
    if (o.status === "leave" && o.confirmed === "confirmed" && o.source) continue; // old team already announced it
    if (o.status === "stay" && o.confirmed === "confirmed" && level === "rumored") continue; // a rumour doesn't undo an announced renewal
    if (o.status === "leave" && (RANK[o.confirmed] || 0) > RANK[level] && o.source) continue;
    if (o.status === "leave" && o.confirmed === level && o.source) continue; // already backed at this level
    Object.assign(o, { status: "leave", confirmed: level, source: join.source || o.source || "", date: join.date || o.date || null, loggedAt: join.loggedAt || o.loggedAt || null });
    changed.push(o);
  }
  return changed;
}

export function applyDepartureRule(data) {
  const changed = [];
  for (const j of data.entries.filter((e) => e.status === "join")) changed.push(...departureFromJoin(data, j));
  return changed;
}
