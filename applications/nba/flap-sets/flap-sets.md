# NBA flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the NBA display. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/nba/); nothing is printed yet.

The board is a header row plus 15 body rows, each a 200 mm name module and two 33 mm digit modules: the
same hardware as the project's other league displays, so only the flaps differ. Team names are plain
text; no team or league logos are printed.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project. Each flap carries
  the top half of its own item and the bottom half of the next, so changing item *k* reprints flaps
  *k* and *k−1*.
- **Divider at 45 and colours at 46–51** on the name, header name and digit drums, the same slots as the
  other league sets, so a whole-board colour change lands together. The header digit drum has no divider.
- **Main name (44 text flaps, 36 used):** the 30 team nicknames (`PACERS`, `TRAIL BLAZERS`) and the game
  states in game order: `TIP-OFF`, `QTR`, `HALFTIME`, `QTR`, `OT`, `FINAL`. `QTR` is printed twice so a
  game only ever steps forward. NBA standings rank each conference 1–15, so no division words are needed
  on this drum; 8 slots are open.
- **Digits:** both digit modules share one drum. `0`–`9` plus squeezed `10`–`19` give scores to 199 on the
  two modules: `11` on the left and `2` on the right read 112, so a typical NBA score fits without a third
  module. The same pair shows wins, and `½` gives games back (`3` and `½` read 3½; the leader shows `−`).
  The quarter goes on the right module (`QTR` + `4`); `OT` + `2` is double overtime, and a squeezed `OT`
  flap marks an overtime final (`FINAL` + `OT`). Tip-off minutes `:00 :15 :30 :45` go on the right module
  with the hour on the left, on a 12-hour clock. Then arrows, `?`, and three symbols: a basketball, a
  trophy and a star (the my-team flap; a builder can print their team's logo there).
- **Header name:** `NBA`, `LIVE`, `TONIGHT`, the days, both conferences and all six divisions,
  `GAMES BACK`, `PLAY-IN`, the playoff rounds, `NBA CUP`, `BUZZER BEATER` (the scoring pattern's
  header), `ALL-STAR BREAK` and `SEASON STARTS IN`. 13 slots open.
- **Header digit:** four repeated blocks of `0`–`9`, for game numbers and a countdown to 99.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Name | Header name | Digit | Header digit |
|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | 76ERS | NBA | − | 0 |
| 2 | BUCKS | LIVE | 0 | 1 |
| 3 | BULLS | TONIGHT | 1 | 2 |
| 4 | CAVALIERS | MONDAY | 2 | 3 |
| 5 | CELTICS | TUESDAY | 3 | 4 |
| 6 | CLIPPERS | WEDNESDAY | 4 | 5 |
| 7 | GRIZZLIES | THURSDAY | 5 | 6 |
| 8 | HAWKS | FRIDAY | 6 | 7 |
| 9 | HEAT | SATURDAY | 7 | 8 |
| 10 | HORNETS | SUNDAY | 8 | 9 |
| 11 | JAZZ | SCHEDULE | 9 | 0 |
| 12 | KINGS | RESULTS | 10 | 1 |
| 13 | KNICKS | EASTERN | 11 | 2 |
| 14 | LAKERS | WESTERN | 12 | 3 |
| 15 | MAGIC | ATLANTIC | 13 | 4 |
| 16 | MAVERICKS | CENTRAL | 14 | 5 |
| 17 | NETS | SOUTHEAST | 15 | 6 |
| 18 | NUGGETS | NORTHWEST | 16 | 7 |
| 19 | PACERS | PACIFIC | 17 | 8 |
| 20 | PELICANS | SOUTHWEST | 18 | 9 |
| 21 | PISTONS | GAMES BACK | 19 | 0 |
| 22 | RAPTORS | PLAY-IN | ½ | 1 |
| 23 | ROCKETS | PLAYOFFS | :00 | 2 |
| 24 | SPURS | FIRST ROUND | :15 | 3 |
| 25 | SUNS | CONF SEMIFINALS | :30 | 4 |
| 26 | THUNDER | CONFERENCE FINALS | :45 | 5 |
| 27 | TIMBERWOLVES | NBA FINALS | OT | 6 |
| 28 | TRAIL BLAZERS | NBA CUP | ↑ | 7 |
| 29 | WARRIORS | BUZZER BEATER | ↓ | 8 |
| 30 | WIZARDS | ALL-STAR BREAK | = | 9 |
| 31 | TIP-OFF | SEASON STARTS IN | ? | 0 |
| 32 | QTR | open | basketball | 1 |
| 33 | HALFTIME | open | trophy | 2 |
| 34 | QTR | open | star | 3 |
| 35 | OT | open | open | 4 |
| 36 | FINAL | open | open | 5 |
| 37 | open | open | open | 6 |
| 38 | open | open | open | 7 |
| 39 | open | open | open | 8 |
| 40 | open | open | open | 9 |
| 41 | open | open | open | open |
| 42 | open | open | open | open |
| 43 | open | open | open | open |
| 44 | open | open | open | open |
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
- **No game clock.** The status row shows the quarter, not the time left in it.
- **Scores past 199** (they essentially never happen) show `?`.
