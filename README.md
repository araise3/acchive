<div align="center">

<img src="site/public/favicon.svg" width="72" height="72" alt="">

# acchive

**The open index of VALORANT pro accounts.**<br>
Every known account of every listed pro, matched to the player by PUUID, so you always find the real one.

[![Pros](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fgithub.com%2Faraise3%2Facchive%2Freleases%2Flatest%2Fdownload%2Fpro-players.json&query=%24.playerCount&label=pros&style=flat-square&labelColor=1b1b1f&color=dcc9a3)](https://github.com/araise3/acchive/releases/latest)
[![Accounts](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fgithub.com%2Faraise3%2Facchive%2Freleases%2Flatest%2Fdownload%2Fpro-players.json&query=%24.accountCount&label=accounts&style=flat-square&labelColor=1b1b1f&color=dcc9a3)](https://github.com/araise3/acchive/releases/latest)
[![Latest release](https://img.shields.io/github/v/release/araise3/acchive?label=release&style=flat-square&labelColor=1b1b1f&color=3f3f46)](https://github.com/araise3/acchive/releases)
[![Check](https://img.shields.io/github/actions/workflow/status/araise3/acchive/check.yml?branch=main&label=check&style=flat-square&labelColor=1b1b1f)](https://github.com/araise3/acchive/actions/workflows/check.yml)
[![Data: CC BY 4.0](https://img.shields.io/badge/data-CC%20BY%204.0-3f3f46?style=flat-square&labelColor=1b1b1f)](LICENSE)

[**Open the site**](https://acchive.dev) &nbsp;·&nbsp;
[Download JSON](https://github.com/araise3/acchive/releases/latest/download/pro-players.json) &nbsp;·&nbsp;
[Download CSV](https://github.com/araise3/acchive/releases/latest/download/pro-players.csv) &nbsp;·&nbsp;
[Suggest a pro](https://github.com/araise3/acchive/issues/new?template=add-player.yml)

<br>

<a href="https://acchive.dev">
  <img src=".github/assets/site.png" width="860" alt="The acchive site: a searchable table of VALORANT pros with country, team, region, peak RR and a tracker.gg button for each">
</a>

</div>

<br>

## Why

Fans often play under their favorite pro's name, so searching a handle on tracker.gg rarely lands
on the real account. acchive keeps the accounts that actually belong to each pro, by PUUID: the one
account identifier that never changes, even when the player renames.

- **Every account**, not just the main: alts are listed in order, main first.
- **Team, region and country** for each pro, with VCT partner teams marked, kept current every week from the roster log and Liquipedia.
- **Peak rank** for every account from tracker.gg, checked again every two weeks.
- **Dated releases** in JSON and CSV, with a change list for each.
- **Checked on every change**: a CI check validates and formats the list, so the files stay clean.

## Status

How much of each VCT partner roster is on the list, how many of the tier 1 and tier 2 players since
franchising (2023) are on it, and how many listed accounts have a peak rank yet. Each square is one
player or account: green when it's covered, grey when it's still missing. Tier 1 is everyone who
played in VCT (the international leagues, Masters and Champions); tier 2 is everyone else who played
in a VCT Challengers league (VCL). The Peaks workflow redraws it every day.

<img src=".github/assets/status.svg" width="900" alt="Status overview: the share of each VCT partner team's roster on the list, by region and team; the share of tier 1 (VCT) and tier 2 (VCL) players since 2023 on the list, by region; and the share of listed accounts with a peak rank, by region">

The tier 1 and 2 players come from [Liquipedia](https://liquipedia.net/valorant/)'s VCT and VCL
pages ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)), collected into
`data/vct-players.json` by `node scripts/build-vct-players.mjs`. That takes about an hour at
Liquipedia's rate limits, so it's run by hand now and then, not by a workflow.

Missing a pro? [Suggest them](https://github.com/araise3/acchive/issues/new?template=add-player.yml), with the account and how you know it's theirs.

## Quick start

The latest release always lives at the same URL.

```sh
curl -L https://github.com/araise3/acchive/releases/latest/download/pro-players.json -o pro-players.json
```

```js
const res = await fetch("https://github.com/araise3/acchive/releases/latest/download/pro-players.json");
const { version, players } = await res.json();

const aspas = players.find((p) => p.handle === "aspas");
console.log(version, aspas.team, aspas.accounts[0].puuid);
```

To turn a PUUID into the account's current Riot ID (`Name#TAG`), use any service that resolves
accounts, for example the [HenrikDev API](https://docs.henrikdev.xyz).

## Downloads

| File | What's in it |
| :--- | :--- |
| [`pro-players.json`](https://github.com/araise3/acchive/releases/latest/download/pro-players.json) | The full list, wrapped with `version`, `playerCount`, `accountCount` and `partnerPlayerCount`. Each player also has `partner`: `true` when their team is a VCT partner team. |
| [`pro-players.csv`](https://github.com/araise3/acchive/releases/latest/download/pro-players.csv) | One row per account. `account_index` 0 is the player's main; `partner` as in the JSON. |

Every change to the list publishes a release named after its date (`v2026.12.05`, then
`v2026.12.05.2` for a second one that day). Older versions and their change lists are on the
[releases page](https://github.com/araise3/acchive/releases).

## Format

[`players.json`](players.json) is the source: an array of players, sorted by handle.

```json
{
  "handle": "aspas",
  "team": "FUT Esports",
  "teamCode": "FUT",
  "region": "EMEA",
  "baseRegion": "EMEA",
  "countryCode": "BR",
  "accounts": [{ "puuid": "56e7a83e-b9c0-59c9-8485-0254134dbacf" }]
}
```

| Field | Meaning |
| :--- | :--- |
| `handle` | The player's pro name. Unique, ignoring case and accents. |
| `team`, `teamCode` | Their current team, or both `null` without one. The VCT partner teams are listed by code in [`scripts/lib.mjs`](scripts/lib.mjs) (`PARTNER_TEAMS`). |
| `region` | The team's VCT region (`Americas`, `EMEA`, `Pacific`, `China`), or `baseRegion` when they have no team. |
| `baseRegion` | The region they played in during 2026. `null` when unknown. |
| `countryCode` | Two-letter ISO 3166 code (either case), or `null`. |
| `accounts` | One or more `{ "puuid": ... }`. The first is the main account. |

> [!NOTE]
> Accounts are PUUIDs only. Riot IDs change with every rename, so `players.json` never stores them:
> look up the current one from the PUUID when you need it.

## How accounts are matched

Most accounts were matched to players through public sources: ranked leaderboards, team tags in
Riot IDs, linked socials, and which known pros an account plays with most. A matching name alone
is never enough. The list started as the pro search index of
[vlravg](https://github.com/araise3/vlravg).

## The site

[The acchive site](https://acchive.dev) is built on this list:
search any pro, filter by region, country or partner teams, sort by peak RR, and open the real
tracker.gg profile in one click. Each name links to the pro's Liquipedia page, or to vlr.gg when
they have none. Anyone can suggest a missing pro right on the site, no GitHub
account needed: suggestions arrive here as issues. It lives in [`site/`](site), built with React, Vite and shadcn/ui,
and runs on a Cloudflare Worker that deploys on every push to `main`.

It always reads the newest release, so a merged change shows up within minutes without a redeploy.
Tracker links need Riot IDs, so the **Riot IDs** workflow looks up every account's current Riot ID
every 6 hours and stores it with the site's Worker. The site then links tracker.gg directly.

## Peaks

Every day, and after every Riot IDs run, the **Peaks** workflow looks up lifetime peak ranks and RR
on tracker.gg (`scripts/resolve-peaks.mjs`): for accounts without a result yet, and again for those
whose result is two weeks old, up to 100 of them per run. It then rebuilds the site's Peak column
(`site/src/lib/peaks.json`) and the status overview, and commits whatever changed. Riot IDs runs
after every change to `players.json`, so new pros get their peak as soon as their Riot IDs are
known. It reads the Tracker Network API key from the `TRN_API_KEY` secret.

## Rosters

Every Monday the **Rosters** workflow brings each pro's team up to date and opens one pull request,
"Roster changes", with every move and its source. A person looks it over and merges it.

- The roster log, `data/rosters.json`, decides for every team it tracks (the partner teams and
  more), rumours included, as the list does. It is kept by hand, each move with its source:
  [docs/roster-moves.md](docs/roster-moves.md).
- [Liquipedia](https://liquipedia.net/valorant/)'s transfers fill in everyone else, and never put a
  pro on, or take one off, a team the log tracks. Its data is under
  [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- Pros on a partner roster who aren't on the list yet are named in the pull request, so their
  accounts can be added.
- Where several Liquipedia players share a handle, or a pro's page goes by another name,
  `LIQUIPEDIA_PAGES` in `scripts/lib.mjs` pins the right page. The site's name links use the same
  pins (`scripts/build-player-links.mjs`).

## Repository

```
players.json        the list, the single source of truth
data/               the roster log, and tier 1 and 2 players since 2023 for the status overview
scripts/            check, format and build the release files, resolve Riot IDs and peaks, compare rosters,
                    build player links and the status overview (Node 20+, no dependencies);
                    roster-moves/ maintains the roster log
docs/               how roster moves are logged
tests/              tests for the scripts
site/               the acchive site and its Worker
.github/            issue forms, the status overview, and the Check, Release, Riot IDs, Rosters and Peaks workflows
```

## Contributing

Corrections and new accounts are welcome. Either way works:

- **Open an issue** with a form: [add a player or account](https://github.com/araise3/acchive/issues/new?template=add-player.yml),
  [fix a player](https://github.com/araise3/acchive/issues/new?template=fix-player.yml) or
  [remove an account](https://github.com/araise3/acchive/issues/new?template=remove-account.yml). No Git needed.
- **Open a pull request** that edits `players.json`, then run `npm run fix` and `npm test`.

Say how you know an account belongs to the player. [CONTRIBUTING.md](CONTRIBUTING.md) has the
details, including how to find a PUUID and what counts as evidence.

## License

The data is under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and the scripts under
the MIT license; see [LICENSE](LICENSE).

<sub>VALORANT is a trademark of Riot Games. acchive is not affiliated with Riot Games or Tracker Network.</sub>
