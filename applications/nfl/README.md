# NFL

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/nfl/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it shows

A header row plus 20 team rows, each a 200 mm name module and two 33 mm digit modules. It's the same
hardware as the project's other league displays; only the flaps differ, so a display can switch
leagues by changing flaps.

| Mode | Layout |
|---|---|
| Standings | One conference per page: the conference in the header (with W and L over the digits), then each division word and its four teams with their win–loss records. 4 × 5 rows fill the board. |
| Playoff picture | Seeds 1–7 with the seed number, then the next three teams; the two conferences alternate. A colour version turns the playoff teams' records yellow (bye), blue (division leader) or green (wild card). |
| Live | 3 rows per game: status (`QTR` + quarter, `HALFTIME`, `OT`, `FINAL`), away, home. 6 games per page; a full Sunday afternoon pages through. |
| Results, schedule | 2 rows per game, away above home; the schedule shows kick-off times on a 12-hour clock, Eastern or Pacific. |
| Season | Bye week, Super Bowl, off-season countdown, and colour patterns (touchdown, champions). |

20 rows because one conference by division is the page people read: 16 teams plus a row naming each
division. Smaller builds use the same modules and printed drums, following one team:

| Board | Rows | Modules | Shows |
|---|---|---|---|
| Full | header + 20 | 63 | everything above |
| Team board | header + 4 | 15 | the team's division standings, its live game, next game and last result |
| Game, 3 rows | 3 | 9 | the team's game: status, away, home |
| Game, 2 rows | 2 | 6 | the team's game: away and home, the score alternating with the quarter |

The followed team is one setting (`MY_TEAM` in the demo's data; the Colts in the samples). The star flap
marks it wherever a digit module is free, and the single-game boards flash its colour for a touchdown,
since `TOUCHDOWN` is a header flap.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap, and the reasoning;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). The main name drum is full
(32 nicknames, four division words, seven game states, one open slot), so a new team means
replacing a slot rather than adding one.

## Limits

- **One number per row.** Records show wins and losses; win percentage and point differential don't fit.
- **No game clock**, only the quarter: the time left would need more digit modules.
- **Team names only.** No team or league logos are planned; the star flap is the builder's own.

## Data

Not chosen. The approach would follow the Premier League app's
[data sources](../premier-league/data-sources.md): owner-supplied credentials, polling one scoreboard
request for all games, and checking each provider's terms for a personal display.
