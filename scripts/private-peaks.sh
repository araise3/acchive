#!/usr/bin/env bash
# Runs resolve-peaks.mjs for the Riot IDs in the dispatch inputs, prints counts only, and writes the
# results encrypted to $RUNNER_TEMP/peaks/peaks.cms. See .github/workflows/peaks.yml.
set -euo pipefail

dir="$RUNNER_TEMP/peaks"
mkdir -p "$dir"
node -e '
  const { inputs } = JSON.parse(require("fs").readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const [, dir] = process.argv;
  const ids = JSON.parse(inputs.accounts);
  require("fs").writeFileSync(dir + "/in.json", JSON.stringify({ players: [{ handle: "-", accounts: ids.map((riotId) => ({ riotId })) }] }));
  require("fs").writeFileSync(dir + "/cert.pem", inputs.certificate);
  console.log(ids.length + " accounts to look up");
' "$dir" 2> /dev/null || { echo "The inputs could not be read."; exit 1; }

code=0
node scripts/resolve-peaks.mjs --in "$dir/in.json" --cache "$dir/cache.jsonl" --out "$dir/out.json" > "$dir/log.txt" 2>&1 || code=$?
grep -E '^account results: ' "$dir/log.txt" || echo "The lookup stopped early (exit code $code)."

# The log goes along, so a failed run can be looked into without showing it here.
touch "$dir/out.json"
(cd "$dir" && tar -cf - out.json log.txt) > "$dir/peaks.tar"
openssl cms -encrypt -binary -aes-256-cbc -outform DER -in "$dir/peaks.tar" -out "$dir/peaks.cms" "$dir/cert.pem"
exit "$code"
