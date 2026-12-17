# MLB flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the MLB display. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/mlb/); nothing is printed yet.

The board is a header row plus 18 body rows, each a 200 mm name module and two 33 mm digit modules: the
same hardware as the project's other league displays, so only the flaps differ. Team names are plain
text; no team or league logos are printed.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project. Each flap carries
  the top half of its own item and the bottom half of the next, so changing item *k* reprints flaps
  *k* and *k−1*.
- **Divider at 45 and colours at 46–51** on the name, header name and digit drums, the same slots as the
  other league sets, so a whole-board colour change lands together. The header digit drum has no divider.
- **Main name (44 text flaps, all used):** the 30 team nicknames (`CARDINALS`, `RED SOX`), the three
  division words (a standings page is the league in the header, then `EAST` and its five teams,
  `CENTRAL`, `WEST`: 3 × 6 = 18 rows), and the game states: `FIRST PITCH`, then `TOP MID BOT END`
  printed twice, `DELAYED` and `FINAL`. Two cycles of the half-innings mean odd innings use the first
  and even innings the second, so the status row steps forward through two innings before one long
  turn back. A postponed game shows `POSTPONED` in the header instead.
- **Digits:** both digit modules share one drum. `0`–`9` plus squeezed `10`–`19` give wins to 199 on the
  two modules (`10` and `4` read 104), scores and innings to 19 on the right (extra innings: `TOP` +
  `12`, `FINAL` + `10`). `½` is for games back (`3` and `½` read 3½; the leader shows `−`). First-pitch
  minutes `:00 :05 :07 :10 :15 :20 :30 :35 :40 :45` go on the right module with the hour on the left,
  on a 12-hour clock. Then arrows, `?`, and three symbols: a baseball, a trophy and a star (the my-team
  flap; a builder can print their team's logo there).
- **Header name:** `MLB`, `LIVE`, `TODAY`, `TONIGHT`, the days, both leagues and all six divisions,
  `WINS`, `GAMES BACK`, the postseason rounds, `HOME RUN` (the scoring pattern's header), `POSTPONED`,
  `ALL-STAR BREAK` and `OPENING DAY IN`. 10 slots open.
- **Header digit:** four repeated blocks of `0`–`9`, for round game numbers and a countdown to 99.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Name | Header name | Digit | Header digit |
|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | ANGELS | MLB | − | 0 |
| 2 | ASTROS | LIVE | 0 | 1 |
| 3 | ATHLETICS | TODAY | 1 | 2 |
| 4 | BLUE JAYS | TONIGHT | 2 | 3 |
| 5 | BRAVES | MONDAY | 3 | 4 |
| 6 | BREWERS | TUESDAY | 4 | 5 |
| 7 | CARDINALS | WEDNESDAY | 5 | 6 |
| 8 | CUBS | THURSDAY | 6 | 7 |
| 9 | DIAMONDBACKS | FRIDAY | 7 | 8 |
| 10 | DODGERS | SATURDAY | 8 | 9 |
| 11 | GIANTS | SUNDAY | 9 | 0 |
| 12 | GUARDIANS | SCHEDULE | 10 | 1 |
| 13 | MARINERS | RESULTS | 11 | 2 |
| 14 | MARLINS | AMERICAN LEAGUE | 12 | 3 |
| 15 | METS | NATIONAL LEAGUE | 13 | 4 |
| 16 | NATIONALS | AL EAST | 14 | 5 |
| 17 | ORIOLES | AL CENTRAL | 15 | 6 |
| 18 | PADRES | AL WEST | 16 | 7 |
| 19 | PHILLIES | NL EAST | 17 | 8 |
| 20 | PIRATES | NL CENTRAL | 18 | 9 |
| 21 | RANGERS | NL WEST | 19 | 0 |
| 22 | RAYS | WINS | ½ | 1 |
| 23 | RED SOX | GAMES BACK | :00 | 2 |
| 24 | REDS | WILD CARD | :05 | 3 |
| 25 | ROCKIES | POSTSEASON | :07 | 4 |
| 26 | ROYALS | WILD CARD SERIES | :10 | 5 |
| 27 | TIGERS | DIVISION SERIES | :15 | 6 |
| 28 | TWINS | ALCS | :20 | 7 |
| 29 | WHITE SOX | NLCS | :30 | 8 |
| 30 | YANKEES | WORLD SERIES | :35 | 9 |
| 31 | EAST | HOME RUN | :40 | 0 |
| 32 | CENTRAL | POSTPONED | :45 | 1 |
| 33 | WEST | ALL-STAR BREAK | ↑ | 2 |
| 34 | FIRST PITCH | OPENING DAY IN | ↓ | 3 |
| 35 | TOP | open | = | 4 |
| 36 | MID | open | ? | 5 |
| 37 | BOT | open | baseball | 6 |
| 38 | END | open | trophy | 7 |
| 39 | TOP | open | star | 8 |
| 40 | MID | open | open | 9 |
| 41 | BOT | open | open | open |
| 42 | END | open | open | open |
| 43 | DELAYED | open | open | open |
| 44 | FINAL | open | open | open |
| 45 | divider | divider | divider | open |
| 46 | yellow | yellow | yellow | yellow |
| 47 | blue | blue | blue | blue |
| 48 | orange | orange | orange | orange |
| 49 | green | green | green | green |
| 50 | red | red | red | red |
| 51 | white | white | white | white |

## Notes

- **Away team first.** North American scoreboards list the away team on top, so a game is status, away,
  home.
- **One number per row.** Standings show wins, or games back on a separate page; a W–L record needs two
  numbers past 19.
- **No outs, count or runners.** The status row shows the half-inning and its number only.
- **Postseason series** use two rows per matchup with series wins on the right digit.
