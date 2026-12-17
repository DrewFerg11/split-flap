# NFL

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/nfl/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it shows

The Premier League display's hardware with NFL flaps: a header row plus 20 body rows, each a 200 mm
name module and two 33 mm digit modules. Nothing else changes, so one display can run either league
with the other set of flaps.

| Mode | Layout |
|---|---|
| Standings | One conference per page: the conference in the header (with W and L over the digits), then each division word and its four teams with their win–loss records. 4 × 5 rows fill the board. |
| Playoff picture | Seeds 1–7 with the seed number, then the next three teams; the two conferences alternate. A colour version turns the playoff teams' records yellow (bye), blue (division leader) or green (wild card). |
| Live | 3 rows per game: status (`QTR` + quarter, `HALFTIME`, `OT`, `FINAL`), away, home. 6 games per page; a full Sunday afternoon pages through. |
| Results, schedule | 2 rows per game, away above home; the schedule shows kick-off times on a 12-hour clock, Eastern or Pacific. |
| Season | Bye week, Super Bowl, off-season countdown, and colour patterns (touchdown, champions). |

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
