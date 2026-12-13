// Writes src/lib/peaks.json, the per-account peak ranks the site shows in its Peak RR column, from
// the result files scripts/resolve-peaks.mjs writes: pro-players-with-peaks.json (every listed pro)
// and players-missing-peaks-with-peaks.json (a hand-made list of stragglers), the first file to have
// an account's peak winning. Keyed by puuid, so it keeps working when a player is renamed or the
// list gains players without a peak yet.
//
//   node scripts/peaks.mjs [result files...]

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";

const files = process.argv.length > 2
  ? process.argv.slice(2)
  : ["pro-players-with-peaks.json", "players-missing-peaks-with-peaks.json"].map((f) => new URL(`../../${f}`, import.meta.url)).filter((f) => existsSync(f));
if (!files.length) throw new Error("No peak result files to read.");

const accounts = {};
let generatedAt = null;
for (const file of files) {
  const data = JSON.parse(await readFile(file, "utf8"));
  if (!generatedAt || String(data.generatedAt) > generatedAt) generatedAt = data.generatedAt ?? generatedAt;
  for (const p of data.players || [])
    for (const a of p.accounts || []) {
      const key = String(a.puuid || "").toLowerCase();
      if (key && a.peak?.tier && !accounts[key]) {
        const { tier, name, rr, act } = a.peak;
        accounts[key] = { tier, name, rr, act };
      }
    }
}

await writeFile(new URL("../src/lib/peaks.json", import.meta.url), JSON.stringify({ generatedAt, accounts }, null, 1) + "\n", "utf8");
console.log(`Wrote src/lib/peaks.json from ${files.length} file(s): ${Object.keys(accounts).length} accounts with a peak.`);
