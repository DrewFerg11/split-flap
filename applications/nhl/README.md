# NHL

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/nhl/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it shows

A header row plus 18 team rows, each a 200 mm name module and two 33 mm digit modules. It's the same
hardware as the project's other league displays; only the flaps differ.

| Mode | Layout |
|---|---|
| Standings | One conference per page: the conference in the header, then each division word and its eight teams with their points. 2 × 9 rows fill the board. A colour version marks the playoff places: division leaders, the next two in each division, and the two wild cards. |
| Live | 3 rows per game: status (`PERIOD` or `INT` with its number, `OT`, `SO`, `FINAL` with `OT` or `SO` on the right digit), away, home. 6 games per page; a busy night pages through. |
| Results, schedule | 2 rows per game, away above home; the schedule shows face-off times on a 12-hour clock, Eastern or Central. |
| Playoffs | A round's series, two rows per matchup with series wins on the right digit; the Stanley Cup final and the champions. |
| Season | Off-season countdown, and colour patterns (goal, champions). |

18 rows because one conference is two divisions of eight plus a row naming each, and six live games at
3 rows each also fill 18. Smaller builds use the same modules and printed drums, following one team:

| Board | Rows | Modules | Shows |
|---|---|---|---|
| Full | header + 18 | 57 | everything above |
| Team board | header + 8 | 27 | the team's division standings, its game and a divisional rival's, its next game and last result |
| Game, 3 rows | 3 | 9 | the team's game: status, away, home |
| Game, 2 rows | 2 | 6 | the team's game: away and home, the score alternating with the period |

The team board is eight rows because an NHL division has eight teams. The followed team is one setting
(`MY_TEAM` in the demo's data; the Blues in the samples). The star flap marks it wherever a digit module
is free, and the single-game boards flash its colour for a goal, since `GOAL` is a header flap.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap, and the reasoning;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). The main name drum has one open
slot after the 32 nicknames, four division words and seven game states.

## Limits

- **Points only.** A W–L–OTL record needs three numbers; the two digit modules show points (to 199).
- **No game clock**, only the period: the time left would need more digit modules.
- **Team names only.** No team or league logos are planned; the star flap is the builder's own.

## Data

Not chosen. The approach would follow the Premier League app's
[data sources](../premier-league/data-sources.md): owner-supplied credentials, polling one scoreboard
request for all games, and checking each provider's terms for a personal display.
