# MLB

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/mlb/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it shows

A header row plus 18 team rows, each a 200 mm name module and two 33 mm digit modules. It's the same
hardware as the project's other league displays; only the flaps differ.

| Mode | Layout |
|---|---|
| Standings | One league per page: the league in the header, then each division word and its five teams with their wins. 3 × 6 rows fill the board. A games-back page uses `−` for the leader and `½` for half games; a colour version marks the postseason places. |
| Live | 3 rows per game: status (`TOP`, `MID`, `BOT`, `END` with the inning, `DELAYED`, `FINAL`), away, home. 6 games per page; a full day pages through, including extra innings (`TOP` + `12`). |
| Results, schedule | 2 rows per game, away above home; the schedule shows first-pitch times on a 12-hour clock, Eastern or Central. |
| Postseason | A round's series, two rows per matchup with series wins on the right digit; the World Series and the champions. |
| Season | Off-season countdown to opening day, and colour patterns (home run, champions). |

18 rows because one league is three divisions of five plus a row naming each, and six live games at
3 rows each also fill 18. Smaller builds use the same modules and printed drums, following one team:

| Board | Rows | Modules | Shows |
|---|---|---|---|
| Full | header + 18 | 57 | everything above |
| Team board | header + 5 | 18 | the team's division (wins, games back), its live game, next game and last result |
| Game, 3 rows | 3 | 9 | the team's game: status, away, home |
| Game, 2 rows | 2 | 6 | the team's game: away and home, the score alternating with the inning |

The team board is five rows because an MLB division has five teams. The followed team is one setting
(`MY_TEAM` in the demo's data; the Cardinals in the samples). The star flap marks it wherever a digit
module is free, and the single-game boards flash its colour for a home run, since `HOME RUN` is a header
flap.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap, and the reasoning;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). The main name drum is full: 30
nicknames, three division words and 11 game states (the half-innings printed twice).

## Limits

- **One number per row.** Wins, or games back on its own page; a W–L record needs two numbers past 19.
- **No outs, count or runners**, only the half-inning and its number.
- **Team names only.** No team or league logos are planned; the star flap is the builder's own.

## Data

Not chosen. The approach would follow the Premier League app's
[data sources](../premier-league/data-sources.md): owner-supplied credentials, polling one scoreboard
request for all games, and checking each provider's terms for a personal display.
