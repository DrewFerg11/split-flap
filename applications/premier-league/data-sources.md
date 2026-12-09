# Data sources — where the Premier League data comes from

Research note, 2026-12-08 to 2026-12-09. Every free endpoint below was called on those dates and
returned 2026/27 data: spot checks on [2026-12-08](#tests-run-2026-12-08), then a
[live test during two Champions League games](#live-test-ucl-matchday-6-2026-12-09). Prices were
read from each provider's own pricing page on 2026-12-08, except API-Football's (its site refused
automated reads; the figure is from its RapidAPI listing). Recheck prices before paying for
anything. No firmware uses these sources yet.

## Decision (Drew, 2026-12-09)

* **Open-source build:** the **premierleague.com backend** as the main source, **ESPN** as the
  fallback. Both are free, need no key or account, and gave correct data for every event in the
  live test. Each display fetches for itself (see [Terms of use](#terms-of-use)).
* **A sold version:** needs a paid, licensed source; candidates are below, to be tested later.
* Both free sources are undocumented website backends: they can change without notice, and the
  firmware must keep showing the last good data when they do.

## What the display needs

| Mode | Data | Freshness |
|---|---|---|
| **Table** | position, club, points for 20 clubs; point deductions; ideally a live table during matches | minutes are fine |
| **Live game** | score, match minute, goals, yellow/red cards per match | **under 1 minute** |

Only one mode shows at a time; the board flips between them.

Constraints (Drew, 2026-12-08): free for the open-source build; **under $10/month** if a paid
source is needed; the project may be sold later, and a sold version should run on a paid,
properly licensed source.

## Ranked options

### Free (personal and open-source builds)

| # | Source | Key | Live | Table | Payload | Notes |
|---|---|---|---|---|---|---|
| 1 | **premierleague.com backend** (`sdp-prem-prod.premier-league-prod.pulselive.com`) | none | score, clock, period, red cards; per-match events (goals, cards, subs, assists) | yes, with a `live` flag and a `deductions` list | **small**: standings 8.5 KB, a matchweek's matches 5.8 KB, one match's events 2.6 KB | The league's own numbers, also covers FA Cup, League Cup, UCL and UEL. CDN cache 30 s, yet fastest in the live test below. Events carry player IDs, not names. Undocumented. |
| 2 | **ESPN** (`site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard`, `/apis/v2/sports/soccer/eng.1/standings`) | none | score, minute, goals and cards **with player names** | yes | scoreboard 36 KB, standings 69 KB | CDN cache 6 s, CORS open (usable from the browser demo). Used by Home Assistant's TeamTracker and Adafruit's scoreboard guides. Undocumented. |
| 3 | **Fantasy Premier League** (`fantasy.premierleague.com/api/fixtures/?event=N`) | none | score, minutes, started/finished; per-fixture goals, assists, cards by player ID | no (compute it) | one gameweek ~3 KB before kick-off; names need `bootstrap-static` (1.8 MB) | Run by the league for its game. Goes offline during the summer season reset. |
| 4 | **football-data.org** free | free key | **delayed** (amount undocumented) | yes | small | The only documented free table. 12 competitions, 10 calls/min. Fine for the table, too slow for live. |
| 5 | **Highlightly** Basic | free key | yes | yes | — | 100 requests/day: enough for the table, not for live polling. |
| 6 | **TheSportsDB** free (key `123`) | shared | no (paid only) | **top 5 rows only** on the free key | 2.7 KB | Not usable free for a 20-row table. |
| 7 | **openfootball/football.json** (GitHub) | none | no | compute it | 55 KB/season | Volunteer-updated: on 2026-12-08 it had 50 of the 140 played matches. Fine for fixtures and season changes only. |
| 8 | **fixturedownload.com** (`/feed/json/epl-2026`) | none | no | compute it | 81 KB | Fixtures and final scores. |

### Paid, under $10/month

| Source | Price | Live | Notes |
|---|---|---|---|
| **Highlightly Pro** | $9.49/mo | yes | 7,500 requests/day, 12/s: enough to poll every 15 s through a matchday. Live refresh rate not published: measure it. Also on RapidAPI. |
| **BALLDONTLIE EPL ALL-STAR** | $9.99/mo (per league) | matches + match events | 60 requests/min. Free tier is standings only, 5/min. 7-day trial of the top tier. Live refresh rate not published. |
| TheSportsDB Single Developer | $9/mo | 2-minute livescore | Too slow for the 1-minute target. |

### Over budget or ruled out

| Source | Why |
|---|---|
| football-data.org Free w/ Livescores | €12/mo, just over budget; 20 calls/min. The closest documented fallback. |
| API-Football Pro | ~$19/mo, 7,500/day. Free plan is reported to cover only past seasons (2022–2024). |
| Sportmonks | Premier League from the €29/mo Starter plan; not on the free plan. |
| Sportradar, Stats Perform (Opta) | Enterprise contracts. |
| FotMob, SofaScore | Block automated access (signed headers, Cloudflare); FotMob's robots.txt disallows `/api/*`. |
| Scraping web pages (BBC, premierleague.com HTML) | Fragile; the JSON backends above are better. |

## Terms of use

The free sources 1–3 are undocumented website backends, used without an agreement:

* premierleague.com's terms forbid commercial use and **re-utilising or redistributing** its
  material, including building a database from it.
* ESPN's (Disney) terms forbid extracting data by automated means.
* Football DataCo licenses Premier League match data commercially.

Fair reading: one display fetching for its owner's wall is personal use and low risk; it is how
TeamTracker and similar projects work. **A server we run that relays these feeds to many
displays, or any sold unit, is redistribution**: those need a paid source whose licence allows it.
Check that licence before selling. Some cheap tiers license one developer or app rather than
data shown on customers' devices.

## Architecture

**Each display fetches for itself (open-source build).** The premierleague.com payloads are small
enough to parse on the ESP32-S3 directly, so no server is needed. Each display does its own
personal-use fetching, which keeps the project clear of the redistribution problem above.

**Relay (optional, and the route for a sold version).** A relay is a small program on the
internet that fetches from the sources, combines them and hands the display a few hundred bytes
shaped for the board. Places to run it: a Cloudflare Worker (free tier), a Raspberry Pi, or a
Home Assistant add-on. Use it for:

* a paid key, kept off the devices;
* failover between sources, and checking that they agree;
* changing sources without a firmware update.

**Several sources, with failover.** Primary: premierleague.com. Secondary: ESPN, which has
different hosting and data, and player names. Third: FPL. Two rules follow:

* Each source names clubs differently ("Spurs", "Tottenham Hotspur", "TOT"). Map every
  source to the **name-drum flap index** from [`flap-sets/`](flap-sets/); that index is the
  display's own club ID.
* A table computed from results (points, goal difference, goals scored, then head-to-head) goes
  wrong on **point deductions**. Prefer a source's own table; the premierleague.com table carries
  them.

**Polling.** Fixtures are known in advance, so poll fast only during match windows. Live game:
every 15 s. Table: every 5 min while matches are on, otherwise a few times a day. Back off on
errors and keep showing the last good data. This is the "sensible behaviour when the source is
down" requirement in [plan.md](plan.md).

## What the board can show in live-game mode

The data has goal scorers and card players by name. The option 2 board (name drum + 2 digits per
row) can only show printed club names and two digits. Player names would need letter modules
(option 1) or extra flaps. Without them, live-game mode can show: both clubs, both scores, the
minute, and digit counts such as cards per team.

Against the planned flaps (the demo's single-game view): status, minute, both clubs (OPPONENT for
a non-Premier League club), scores, and an event log of GOAL!, RED CARD and NO GOAL with minute
and club are all in the data. Yellow cards are in the data but have no flap. **VAR CHECK can't
be driven**: no source reports a check in progress, only its outcome.

## Tests run (2026-12-08)

| Test | Result |
|---|---|
| **Live race**, premierleague.com vs ESPN, polled every 3 s during the UCL evening games | premierleague.com was **ahead every time**: 7 full-time whistles by 10–47 s (median ~30 s), and the AEK–Galatasaray equaliser by 24 s. Both well inside the 1-minute target; for comparison with TV, see the live test below. |
| **Table agreement** (position, points, goal difference, played) | premierleague.com, ESPN, and a table computed from FPL results **match exactly** for all 20 clubs. |
| **Club names → name drum** | All three sources map onto the 20 club flaps in [`flap-sets/`](flap-sets/), which match the 2026/27 clubs. Each uses different spellings (premierleague.com "Brighton and Hove Albion", ESPN "AFC Bournemouth", FPL "Man Utd", "Spurs", "Nott'm Forest"), so a mapping table per source is needed. |
| **Live-game flaps** | premierleague.com timeline: kick-off, half-time, second-half start, full time, goal, penalty, own goal, yellow, second yellow, red, **GOAL_DISALLOWED, VAR_GOAL_DISALLOWED, VAR_PENALTY_AWARDED**. That drives KICK OFF … FULL TIME, GOAL!, RED CARD and **NO GOAL**. ESPN: kick-off, half-time, goals, cards, delays; no VAR outcomes. No source exposes a VAR check *in progress*, only its outcome: VAR CHECK can't be driven live yet. |
| **Cup and European coverage** | premierleague.com backend: FA Cup (competition 1), League Cup (2), UCL (5), UEL (6). ESPN: FA Cup, League Cup, UCL, UEL, UECL, Community Shield, Super Cup, Club World Cup. FPL: Premier League only. |
| **Live data quirks (ESPN)** | Over 15 min of live polling, ESPN's CDN nodes disagreed: the clock stepped back once (90'+1' → 90'), and the status flipped between IN_PROGRESS and SECOND_HALF in 5 of 9 games. Firmware/relay must never step backwards: keep the newest state, ignore older ones. premierleague.com stayed monotonic. |
| **Rate limits** | 60 requests at 1/s to each of premierleague.com, ESPN and FPL: all 200, no throttling. The display would poll at 1 per 15 s. |
| **Payload for the ESP32** | premierleague.com 4–9 KB, uncompressed only. ESPN scoreboard 36 KB (4.8 KB gzipped). FPL gameweek 26 KB (3 KB gzipped). None send ETags, so no cheap "not modified" polling. TLS chains could not be checked from the test machine (its proxy re-signs traffic): check on the ESP32's certificate bundle. |

## Live test, UCL matchday 6 (2026-12-09)

Liverpool 1–2 Porto and Arsenal 2–4 Real Madrid, second halves. Drew watched on TV with
[`live-check.html`](live-check.html) open (polling both sources every 5 s) and tapped each event
as it appeared on screen. Delays are measured from each event's real time, which both sources
report identically to the second.

| Event | premierleague.com | ESPN | Drew's TV |
|---|---|---|---|
| LIV 60' goal | +59 s | +69 s | +63 s |
| LIV 80' goal | +43 s | +58 s | +91 s |
| LIV 89' goal | +27 s | +42 s | +71 s |
| LIV yellow cards (×6) | +17 to +52 s | +32 to +73 s | +33 to +60 s |
| LIV full time | +19 s | +34 s | +60 s |
| ARS yellow cards (×3) | +79 to +115 s | +99 to +135 s | +35 to +36 s |
| ARS full time | +26 s | +70 s | +41 s |

* **premierleague.com was first on all 13 events**: median 28 s (goals 27–59 s). ESPN was
  15–45 s behind it every time, median 69 s, and ESPN's score updated 10–30 s after its own goal
  event.
* **Card delays depend on the match**, not the source: Arsenal's cards were slow in both by the
  same margin, so they share an upstream feed and a backup source doesn't help.
* **Against the 1-minute target**: goals and whistles met it on premierleague.com; cards not
  always. Against a typical stream (Drew's Liverpool stream ran about 60 s behind real time), the
  board would have been level with or ahead of the TV.
* **Board output**: both sources produced identical final boards for both games, including
  Arsenal's six-goal event log (3 + 12 rows).

What the firmware must handle, all seen live:

* **Events are revised and re-issued.** premierleague.com shifted event times by 1–3 s and moved
  one card from 91' to 90'; ESPN re-issued the 89' goal 10 minutes later when it reclassified it
  as "Goal - Volley". Identify an event by type, team and player, not by ID or timestamp, or
  GOAL! flashes twice.
* **Unknown statuses.** premierleague.com reported an undocumented period `Live` for 5–40 s in
  both games at the same moment (21:24 UTC). Treat any unknown status as "no change".
* **Never step backwards** (as already seen on ESPN on 2026-12-08).
* **Score and event arrive separately** on ESPN: show GOAL! on whichever arrives first.

Other findings from 2026-12-09:

* **Both sources report the same event times to the second**, so they share an upstream feed.
  ESPN protects against premierleague.com's endpoint breaking, not against a slow feed.
* **The match minute ticks late** on both (up to about a minute). The start time of each half is
  in both timelines, so the minute can be counted locally instead.
* **premierleague.com's single-match endpoint** (`/v1/matches/{id}`) was served up to 30 s old
  by its CDN while the matchweek list (`/v2/matches?…&matchweek=N`) was 3 s old: poll the list.
* **Event identity.** premierleague.com's timeline has no event ID. ESPN's scoreboard `details`
  have none either; its `summary` `keyEvents` have stable IDs and real event times but are
  400–500 KB per match.
* **ESPN refused a headless test browser** (HTTP 403, apparently bot detection) but worked in
  Drew's own browser and from scripts (curl, Python). An ESP32 client should be checked against
  it early.

Not seen yet: kick-off, half-time, red card, VAR, disallowed goal, extra time, penalties.

## Test page: `live-check.html`

[`live-check.html`](live-check.html) is a standalone page used for the live test. It polls both
sources every 5 s from the browser (both send `Access-Control-Allow-Origin: *`), draws the board
rows each source would produce, and records taps made while watching, so each source can be
compared with the viewer's TV. Open it from any static host or as a local file; a claude.ai
artifact can't, because artifacts block requests to other sites. Known limits: the game list is
fixed to UCL matchday 6 (2026-12-09); its change log repeats revised events, and shows the
`Live` status as going backwards; the "your screen vs real time" column is blank for goals.

## To do

- [ ] Watch a full Premier League match: kick-off, half-time, and the standings `live` flag during
      matches. Fix the test page's limits first.
- [ ] Check the TLS certificate chains on the ESP32 (certificate bundle).
- [ ] Find the premierleague.com player-name lookup, or take names from ESPN.
- [ ] Trial Highlightly Pro or BALLDONTLIE ALL-STAR for latency, before deciding the paid route.
- [ ] Before selling: pick a paid source whose licence covers customer devices.

## Endpoints tested

```
https://sdp-prem-prod.premier-league-prod.pulselive.com/api/v5/competitions/8/seasons/2026/standings
https://sdp-prem-prod.premier-league-prod.pulselive.com/api/v2/matches?competition=8&season=2026&matchweek=14
https://sdp-prem-prod.premier-league-prod.pulselive.com/api/v1/matches/{matchId}
https://sdp-prem-prod.premier-league-prod.pulselive.com/api/v1/matches/{matchId}/events
https://sdp-prem-prod.premier-league-prod.pulselive.com/api/v1/matches/{matchId}/timeline
https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard
https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event={eventId}
https://site.api.espn.com/apis/v2/sports/soccer/eng.1/standings
https://fantasy.premierleague.com/api/fixtures/?event={gameweek}
https://fantasy.premierleague.com/api/bootstrap-static/
https://www.thesportsdb.com/api/v1/json/123/lookuptable.php?l=4328&s=2026-2027
https://fixturedownload.com/feed/json/epl-2026
https://raw.githubusercontent.com/openfootball/football.json/master/2026-27/en.1.json
```

`https://api.football-data.org/v4/competitions/PL/standings` needs a free key (403 without one).

premierleague.com competition IDs: 8 Premier League, 1 FA Cup, 2 League Cup, 5 Champions League,
6 Europa League, 7 EFL Trophy, 10 Championship. `season` is the starting year (2026 = 2026/27).
ESPN league codes: `eng.1`, `eng.fa`, `eng.league_cup`, `uefa.champions`, `uefa.europa`,
`uefa.europa.conf`, `eng.charity`, `uefa.super_cup`, `fifa.cwc`.

## Related projects

* [vasqued2/ha-teamtracker](https://github.com/vasqued2/ha-teamtracker): Home Assistant live
  scores from ESPN.
* [pseudo-r/Public-ESPN-API](https://github.com/pseudo-r/Public-ESPN-API): community
  documentation for ESPN's endpoints.
* [probberechts/soccerdata](https://github.com/probberechts/soccerdata): Python scrapers for
  several sources, for a relay.
* [openfootball/football.json](https://github.com/openfootball/football.json): open fixtures and
  results.
