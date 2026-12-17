# NBA

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/nba/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it shows

A header row plus 15 team rows, each a 200 mm name module and two 33 mm digit modules. It's the same
hardware as the project's other league displays; only the flaps differ.

| Mode | Layout |
|---|---|
| Standings | One conference per page, ranked 1–15 by record, with wins. A games-back page uses `−` for the leader and `½` for half games; a colour version marks the top seed, seeds 2–6 and the play-in places 7–10. |
| Live | 3 rows per game: status (`QTR` + quarter, `HALFTIME`, `OT` + its number, `FINAL` with `OT` on the right digit), away, home. 5 games per page; a full night pages through. |
| Results, schedule | 2 rows per game, away above home; the schedule shows tip-off times on a 12-hour clock, Eastern or Pacific. |
| Playoffs | A round's series, two rows per matchup with series wins on the right digit; the NBA Finals and the champions. |
| Season | Off-season countdown, and colour patterns (buzzer beater, champions). |

**Scores past 100 fit on two digit modules.** The left module carries squeezed `10`–`19` flaps, so
`11` and `2` read 112, up to 199. No third digit module is needed.

15 rows because NBA standings rank each conference 1–15, and five live games at 3 rows each also fill
15. Smaller builds use the same modules and printed drums, following one team:

| Board | Rows | Modules | Shows |
|---|---|---|---|
| Full | header + 15 | 48 | everything above |
| Team board | header + 5 | 18 | the team's division (wins, games back), its live game, next game and last result |
| Game, 3 rows | 3 | 9 | the team's game: status, away, home |
| Game, 2 rows | 2 | 6 | the team's game: away and home, the score alternating with the quarter |

The followed team is one setting (`MY_TEAM` in the demo's data; the Pacers in the samples). The star
flap marks it wherever a digit module is free, and the single-game boards flash its colour for a buzzer
beater, since `BUZZER BEATER` is a header flap.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap, and the reasoning;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). The main name drum has 8 open
slots after the 30 nicknames and six game states.

## Limits

- **One number per row.** Wins, or games back on its own page; a W–L record needs two numbers past 19.
- **No game clock**, only the quarter: the time left would need more digit modules.
- **Team names only.** No team or league logos are planned; the star flap is the builder's own.

## Data

Not chosen. The approach would follow the Premier League app's
[data sources](../premier-league/data-sources.md): owner-supplied credentials, polling one scoreboard
request for all games, and checking each provider's terms for a personal display.
