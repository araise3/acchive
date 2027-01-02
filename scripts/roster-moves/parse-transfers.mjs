// node scripts/roster-moves/parse-transfers.mjs <page.json> <rows.json>
// Parses the {{Transfer Row}} templates of a Liquipedia "Player Transfers" page (see docs/roster-moves.md).
import fs from "node:fs";
const j = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));

function splitTop(s) { // split template params on top-level |
  const parts = []; let depth = 0, cur = "";
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === "{{" || two === "[[") { depth++; cur += two; i++; continue; }
    if (two === "}}" || two === "]]") { depth--; cur += two; i++; continue; }
    if (s[i] === "|" && depth === 0) { parts.push(cur); cur = ""; continue; }
    cur += s[i];
  }
  parts.push(cur);
  return parts;
}
function templates(text, name) {
  const out = []; let i = 0;
  while ((i = text.indexOf("{{" + name, i)) !== -1) {
    let depth = 0, k = i;
    for (; k < text.length; k++) {
      if (text.startsWith("{{", k)) { depth++; k++; } else if (text.startsWith("}}", k)) { depth--; k++; if (depth === 0) break; }
    }
    out.push(text.slice(i + 2, k - 1));
    i = k;
  }
  return out;
}
const rows = [];
for (const p of j.query.pages) {
  const t = p.revisions ? p.revisions[0].slots.main.content : "";
  const body = t.replace(/<!--[\s\S]*?-->/g, "");
  for (const tpl of templates(body, "Transfer Row")) {
    const params = {};
    for (const part of splitTop(tpl).slice(1)) {
      const eq = part.indexOf("=");
      if (eq > 0) params[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
    }
    const ref = params.ref || "";
    const url = (ref.match(/url=([^|}]+)/) || [, ""])[1].trim();
    const inside = /inside source/.test(ref);
    const names = [];
    for (const n of ["", "2", "3", "4", "5", "6"]) if (params["name" + n]) names.push({ name: params["name" + n].replace(/\[\[|\]\]/g, "").split("|").pop(), flag: (params["flag" + n] || "").toUpperCase() });
    rows.push({ date: params.date, players: names, team1: params.team1 || "", role1: params.role1 || "", team2: params.team2 || "", role2: params.role2 || "", url, inside });
  }
}
fs.writeFileSync(process.argv[3], JSON.stringify(rows, null, 1));
console.log(rows.length, "rows");
