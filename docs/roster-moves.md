# Logging roster moves

`data/rosters.json` is the roster log: every VCT team acchive tracks and its roster moves, kept by
hand. The **Rosters** workflow compares it with `players.json` every Monday, and the status overview
draws the partner rosters from it. It started as the data of the Rostermania site (2027 off-season).

1. Look for new moves (below) and add them to `data/rosters.json`.
2. Run `npm run rosters`. It applies the pairing and source rules, then fills in contract years
   (Riot's Global Contract Database) and missing countries (Liquipedia).
   `node scripts/roster-moves/update.mjs --check` only shows what would change.
3. Run `npm test`, then commit with a subject naming the moves and a body with the source and date.

## Entries

`{ id, team, kind, name, country, status, confirmed, role, contractYearEnd, source, date, loggedAt }`

- `id`: 13 random hex characters. `team`: a code from `teams[].code`. `kind`: `player` or `coach`.
- `status`: `stay`, `join`, `leave` or `open` (still under contract, allowed to explore).
- `confirmed`: `confirmed`, `rumored` or `unknown` (a stay nobody announced).
- `role`: `null`, `IGL`, `HC`, `AC` or `A` (analyst). `country`: ISO-2, from Liquipedia.
- `date`: the day the move first surfaced; keep it when the move is confirmed later.
- `loggedAt`: the report's publish time. Update the file's `updatedAt` when editing by hand.

## Rules

- **Confirmed only from first-party posts**: the org's own account or site, or the player or coach.
  Sheep Esports, Lion Esports, Liquipedia, VLR news and other outlets are always `rumored`.
- **Exception: VLR match pages** (`vlr.gg/<id>/<team>-vs-<team>-…`) of an official match confirm the
  lineup the org fielded. Use the earliest match they played as the source and its time as
  `loggedAt`. Someone who only joined earlier matches and isn't in the latest lineup is a stand-in:
  skip them. Unannounced stays who sat out every qualifier become `leave` / `rumored`, sourced to the
  team's first match. Never change an announced join or renewal this way.
- **Pair every join with a departure.** The player also becomes `leave` on their old team, with the
  same source and level, until that team announces it. Update their existing row there; don't add a
  second one. If it is a rumored leave with an older source, switch the source but keep the `date`.
- Link the article that reported the move **first**, not a later "complete roster" round-up, and
  never the lionesports.com/transfers overview.
- If a join's source is the old team's goodbye post, link the new team's announcement instead.
- A rumor never undoes an announced renewal.
- When a full new five is reported, the team's remaining players (unannounced stays and `open`)
  become `leave` / `rumored` with that source and date. Announced renewals and coaches stay.
- Only track teams that play under an org, not player stacks. Teams that aren't partners get
  `partner: false, prevPartner: false`.

### Starting a new season

Rosters start from the five who played each team's last official match of the season on VLR
(`https://www.vlr.gg/team/matches/<id>/?group=completed`, newest first, then the match page's "all"
stats table). Off-season events and academy squads don't count. Anyone from that five who has gone
since is a `leave`; players benched before that match aren't off-season departures. For a team added
later, also log the moves it already made: on its Liquipedia page, active players who joined since
the off-season began are `join`, former players who left since are `leave`, except when their new
team is the same one.

## Where to look

Check every source, from the newest `loggedAt` in the log onwards. Web search alone misses fresh
reports.

1. **Sheep Esports**: `https://www.sheepesports.com/sitemap-news.xml` lists every article with its
   publish time. It refuses scripts, so open it in a browser. Look for `sources-…` articles about
   VALORANT; the feed covers League of Legends too.
2. **VLR news**: https://www.vlr.gg/news
3. **THESPIKE Brasil**: https://www.thespike.gg/br/valorant/news, for Brazil and LATAM. A verbal
   agreement ("acordo verbal") is `rumored`; advanced negotiations ("negociações avançadas") aren't a
   move yet. The page's HTML has the exact time in `"datePublished"`.
4. **Lion Esports**: `https://lionesports.com/sitemap.xml`; use an article's `lastmod` as `loggedAt`.
5. The orgs' own posts.
6. **Liquipedia**, through its API, with a User-Agent naming the project and gzip. Save the month's
   transfers (and the previous month's near a month boundary) and parse them:
   `https://liquipedia.net/valorant/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&formatversion=2&format=json&titles=Player_Transfers/2027/January`,
   then `node scripts/roster-moves/parse-transfers.mjs page.json rows.json`. Each row has the date,
   players, teams, roles and cited link. "Inactive" means benched, not gone. Skip staff the log doesn't
   track, such as performance coaches and streamers. `action=parse` is limited to one request per 30 s.
