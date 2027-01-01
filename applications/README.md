# applications/

Displays built from the shared hardware, PCBs and firmware, one folder per application. An
application holds its own controller build, configuration and flap sets; it uses the shared parts
(the default controller in [`firmware/controller/`](../firmware/), the module firmware, the boards)
rather than copying them.

Each application has a browser demo on the [project site](https://drewferg11.github.io/split-flap/demo/),
grouped by category and tagged **Built**, **In progress** or **Future**. Future apps have a flap plan and
a demo but no hardware yet; their demo pages link to an App Ideas discussion where people vote for what
gets built next.

Module sizes are in units of row width: **1U** has a 33 mm flap for one character or icon, **5U** a 197 mm flap for a
word or a name. The sizes between suit short words. The 1U is built, 2U to 6U are in test; all sizes are in
[module-versions.md](../hardware/module-versions.md).

### Sports

| Folder | Status | What |
|---|---|---|
| [`premier-league/`](premier-league/) | In progress | Premier League (EPL): table and live scores. Concept, plan, flap sets; firmware planned (#15) |
| [`la-liga/`](la-liga/) | Future | La Liga: the Premier League layout with Spain's clubs, cups and zones |
| [`serie-a/`](serie-a/) | Future | Serie A: the Premier League layout with Italy's clubs, cups and zones |
| [`bundesliga/`](bundesliga/) | Future | Bundesliga: 18 clubs, the Premier League layout with Germany's cups and zones |
| [`ligue-1/`](ligue-1/) | Future | Ligue 1: 18 clubs, the Premier League layout with France's cups and zones |
| [`nfl/`](nfl/) | Future | NFL: division standings with win–loss records, live games, playoff picture |
| [`nhl/`](nhl/) | Future | NHL: conference standings with points, live games, playoff series |
| [`mlb/`](mlb/) | Future | MLB: league standings with wins and games back, live games, postseason |
| [`nba/`](nba/) | Future | NBA: conference standings with wins and games back, live games with scores past 100, playoffs |
| [`indycar/`](indycar/) | Future | IndyCar: running order with car numbers, pit stops and flags; the 33-car Indy 500 in three pages |
| [`nascar/`](nascar/) | Future | NASCAR: top-ten running order with car numbers, stage points, pit road and flags |
| [`golf/`](golf/) | Future | Golf: leaderboard with ties and scores to par, surnames spelled on character modules |

### Home & utility

| Folder | Status | What |
|---|---|---|
| [`message-board/`](message-board/) | Future | Message board: three rows of fifteen character modules for short messages, words wrapped and centred |
| [`room-sign/`](room-sign/) | Future | Room status sign: an icon and a phrase by a door (`KNOCK FIRST`, `BACK AT 2:30`) |
| [`print-status/`](print-status/) | Future | 3D print status: state and percentage, finish time and the next human step |
| [`calendar-clock/`](calendar-clock/) | Future | Calendar clock: weekday, month and date over the time, one flap per minute (2U and 1U modules) |
| [`departures/`](departures/) | Future | Departures board: time, destination, platform and status for six trains (4U status module) |
| [`home-assistant/`](home-assistant/) | Future | Home Assistant board: locks, chores, energy and temperatures read from Home Assistant |
| [`weather/`](weather/) | Future | Weather: conditions and temperature now over a three-day forecast (3U day modules) |
| [`countdown/`](countdown/) | Future | Countdown: days to an event, a focus timer, or days since, on digits printed counting down |

### Sky & nature

| Folder | Status | What |
|---|---|---|
| [`moon-phase/`](moon-phase/) | Future | Moon phase: picture, phase, percentage lit, and rise or set time |
| [`flight-tracker/`](flight-tracker/) | Future | Overhead flight tracker: aircraft silhouette and type, operator, direction (5U, 4U and 1U modules) |

### Art & play

| Folder | Status | What |
|---|---|---|
| [`drawing-prompts/`](drawing-prompts/) | Future | Drawing prompts: a subject and a constraint, each on its own module |
| [`seed-city/`](seed-city/) | Future | Seed City: a one-module sculpture that grows from a seed to a city and back |
| [`word-clock/`](word-clock/) | Future | Word clock: the time as a sentence on three 5U word modules, or to the minute on one row (4U and 3U) |

## Naming

One slug per application, used for the folder, the release tag (`app/<slug>/vX.Y.Z`) and
`component` in its `release.toml`: lowercase, hyphens, and whatever people call the league:
`premier-league`, `nfl`, `nba`, `mls`. One app per league; table, live scores and fixtures are
modes inside it. The full name with its abbreviation, e.g. "Premier League (EPL)", goes in the
manifest's `name` (the release title) and the app's README.

**Releases:** CI builds the firmware from the tagged source, and each release lists the exact
`pcb/`, `hw/` and `fw/` versions it was tested with.
