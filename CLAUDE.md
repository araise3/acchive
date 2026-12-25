# prodex

An index of VALORANT pros and their account PUUIDs (`players.json`), plus the site that shows it
(`site/`). [README.md](README.md) covers the data format, workflows and sources;
[CONTRIBUTING.md](CONTRIBUTING.md) covers what counts as evidence for an account. This file holds
what you need on top of those when changing the repo.

## Commands

From the root (Node 20+, no dependencies to install):

```sh
npm run fix      # validate players.json, then sort and format it
npm run check    # validate only, as CI does
npm test         # node --test
node --test --test-name-pattern "partner" tests/lib.test.mjs   # one test
```

From `site/` (run `npm ci` first):

```sh
npm run dev      # page only; /api and /go are proxied to the live Worker
npm run preview  # build, then run the Worker locally
npm run build    # there are no site tests or linter, and CI doesn't build the site: run this after changes
```

- The suggest form can't be submitted from `npm run dev`: the live Worker rejects the localhost origin.
- `npm run preview` uses local KV, which starts empty, so accounts have no stored Riot ID. With a real
  `GITHUB_TOKEN` set, the suggest form files real issues.
- `site/.dev.vars` (wrangler's local secrets file) is not in `.gitignore`. Never commit it.

## Pushing to main has effects

- Any push deploys the site.
- A push that changes players in `players.json` also publishes a public release and starts Riot IDs,
  which starts Peaks when it succeeds.
- The Peaks bot commits to `main` several times a day, so pull before pushing.

## Source and generated files

Edit `players.json` by hand. Don't hand-edit these; change the script that writes them:

| File | Written by |
| :--- | :--- |
| `pro-players-riot-ids.json` | `scripts/peak-accounts.mjs` (Peaks workflow) |
| `peak-results.jsonl`, `pro-players-with-peaks.json`, `players-missing-peaks-with-peaks.json` | `scripts/resolve-peaks.mjs` (Peaks workflow) |
| `site/src/lib/peaks.json` | `site/scripts/peaks.mjs` (Peaks workflow) |
| `.github/assets/status.svg` | `scripts/build-status.mjs` (Peaks workflow) |
| `site/src/lib/player-links.json` | `scripts/build-player-links.mjs`, by hand |
| `site/src/lib/logo-sizes.json` | `site/scripts/normalize-logos.py`, by hand |
| `data/vct-players.json` | `scripts/build-vct-players.mjs`, by hand, about an hour |

`players-missing-peaks.json` is a hand-made extra input for the Peaks workflow.

## Rules that are easy to break

- `players.json` holds PUUIDs only, never Riot IDs. The first account is the main, so order matters.
- Never add an account on a matching name alone. Ask for the evidence if none was given.
- Everyone with the same `teamCode` must have the same `team` and `region`. Without a team, `region`
  must equal `baseRegion`.
- `scripts/lib.mjs` is also bundled into the Worker, so keep Node-only imports out of it.
- Scripts in `scripts/` use no npm packages.
- Keep the request spacing in scripts that call Liquipedia, tracker.gg or vlravg; it follows their limits.

## Common tasks

- **Add or fix a pro:** edit `players.json`, then `npm run fix` and `npm test`. Run
  `node scripts/build-player-links.mjs` to refresh the name links. It queries Liquipedia for the whole
  list; pros without a page there get a vlr.gg search link.
- **Wrong Liquipedia match:** pin the page in `LIQUIPEDIA_PAGES` in `scripts/lib.mjs`.
- **Add a team logo:** save it as `site/public/images/teams/<teamcode in lower case>.png`, then run
  `python scripts/normalize-logos.py` from `site/` (needs Pillow). It also crops the PNGs in place.
  If the logo is white, add its code to `WHITE` in `site/src/components/TeamLogo.jsx`, or it won't show in light mode.
- **Change the partner teams:** edit `PARTNER_TEAMS` in `scripts/lib.mjs`.

## Site design

The site follows Apple's [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines).
Colors, type, materials and focus are set in `site/src/index.css`.

- The appearance follows the system, so check changes in light and dark. Use the color tokens, not fixed colors.
- Keep text at 4.5:1 contrast or more, and touch targets 44px tall (`pointer-coarse:`).
- Breakpoints ignore the text size set on iPhone; `@container` widths in `rem` follow it. Check phones with
  `html` at 32px too.
- The focus ring shows for the keyboard only (`html[data-focus]`, set in `site/src/main.jsx`).
- The components in `site/src/components/ui` are adapted; `shadcn add` can overwrite them.

## How the data reaches the site

- The Worker (`site/worker/index.js`) serves the latest GitHub release, cached for 10 minutes. The
  `players.json` bundled at deploy is only the fallback.
- Current Riot IDs come from Workers KV, written by `scripts/resolve-riot-ids.mjs`.
- Peaks, name links and logo sizes are bundled into the page, so they change only on deploy.
- Peaks are cached by Riot ID in `peak-results.jsonl`. An account with a final result (`ok`,
  `notFound`, `mismatch`, `noData`) isn't looked up again until its Riot ID changes, so a new peak
  doesn't show up by itself. To force a lookup, remove its line from that file.

## Secrets

GitHub Actions: `TRN_API_KEY` (Peaks), `CLOUDFLARE_KV_TOKEN` (Riot IDs), `ROSTERMANIA_TOKEN` (Rosters
and Peaks; reads a private repository). On the Worker: `GITHUB_TOKEN` (files suggestions as issues).
