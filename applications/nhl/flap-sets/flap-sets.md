# NHL flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the NHL display. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/nhl/); nothing is printed yet.

The board is a header row plus 18 body rows, each a 200 mm name module and two 33 mm digit modules: the
same hardware as the project's other league displays, so only the flaps differ. Team names are plain
text; no team or league logos are printed. Team names are for the 2026–27 season; check them before
printing.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project. Each flap carries
  the top half of its own item and the bottom half of the next, so changing item *k* reprints flaps
  *k* and *k−1*.
- **Divider at 45 and colours at 46–51** on the name, header name and digit drums, the same slots as the
  other league sets, so a whole-board colour change lands together. The header digit drum has no divider.
- **Main name (44 text flaps, 43 used):** the 32 team nicknames (`BLUES`, `GOLDEN KNIGHTS`), the four
  division words (a standings page is the conference in the header, then `CENTRAL` and its eight teams,
  then `PACIFIC` and its eight: 18 rows), and the game states in game order: `FACEOFF`, `PERIOD`,
  `INT`, `PERIOD`, `OT`, `SO`, `FINAL`. `PERIOD` is printed twice so the first period, the first
  intermission and the second period step forward; the second intermission to the third period is the
  game's one long turn. Slot 44 is open (a second `INT` would not remove that turn).
- **Digits:** both digit modules share one drum. `0`–`9` plus squeezed `10`–`19` give points to 199 on
  the two modules (`11` and `2` read 112) and scores on the right. The period or intermission number goes
  on the right module (`PERIOD` + `2`, `INT` + `1`). `OT` and `SO` are squeezed two-letter flaps for
  finals (`FINAL` + `OT`). Face-off minutes `:00 :15 :30 :45` go on the right module with the hour on
  the left (7 :00, 10 :30), on a 12-hour clock. Then arrows, `?`, and three symbols: a puck, a trophy
  and a star (the my-team flap; a builder can print their team's logo there).
- **Header name:** `NHL`, `LIVE`, `TONIGHT`, the days, the conferences and divisions, `GOAL` (the
  scoring pattern's header), `PLAYOFFS`, `ROUND` (with the round number on the header digits),
  `CONFERENCE FINAL`, `STANLEY CUP FINAL`, `ALL-STAR BREAK` and `SEASON STARTS IN`. 19 slots open.
- **Header digit:** four repeated blocks of `0`–`9`, for round numbers and a countdown to 99.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Name | Header name | Digit | Header digit |
|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | AVALANCHE | NHL | − | 0 |
| 2 | BLACKHAWKS | LIVE | 0 | 1 |
| 3 | BLUE JACKETS | TONIGHT | 1 | 2 |
| 4 | BLUES | MONDAY | 2 | 3 |
| 5 | BRUINS | TUESDAY | 3 | 4 |
| 6 | CANADIENS | WEDNESDAY | 4 | 5 |
| 7 | CANUCKS | THURSDAY | 5 | 6 |
| 8 | CAPITALS | FRIDAY | 6 | 7 |
| 9 | DEVILS | SATURDAY | 7 | 8 |
| 10 | DUCKS | SUNDAY | 8 | 9 |
| 11 | FLAMES | SCHEDULE | 9 | 0 |
| 12 | FLYERS | RESULTS | 10 | 1 |
| 13 | GOLDEN KNIGHTS | EASTERN | 11 | 2 |
| 14 | HURRICANES | WESTERN | 12 | 3 |
| 15 | ISLANDERS | ATLANTIC | 13 | 4 |
| 16 | JETS | METROPOLITAN | 14 | 5 |
| 17 | KINGS | CENTRAL | 15 | 6 |
| 18 | KRAKEN | PACIFIC | 16 | 7 |
| 19 | LIGHTNING | GOAL | 17 | 8 |
| 20 | MAMMOTH | PLAYOFFS | 18 | 9 |
| 21 | MAPLE LEAFS | ROUND | 19 | 0 |
| 22 | OILERS | CONFERENCE FINAL | :00 | 1 |
| 23 | PANTHERS | STANLEY CUP FINAL | :15 | 2 |
| 24 | PENGUINS | ALL-STAR BREAK | :30 | 3 |
| 25 | PREDATORS | SEASON STARTS IN | :45 | 4 |
| 26 | RANGERS | open | OT | 5 |
| 27 | RED WINGS | open | SO | 6 |
| 28 | SABRES | open | ↑ | 7 |
| 29 | SENATORS | open | ↓ | 8 |
| 30 | SHARKS | open | = | 9 |
| 31 | STARS | open | ? | 0 |
| 32 | WILD | open | puck | 1 |
| 33 | ATLANTIC | open | trophy | 2 |
| 34 | METROPOLITAN | open | star | 3 |
| 35 | CENTRAL | open | open | 4 |
| 36 | PACIFIC | open | open | 5 |
| 37 | FACEOFF | open | open | 6 |
| 38 | PERIOD | open | open | 7 |
| 39 | INT | open | open | 8 |
| 40 | PERIOD | open | open | 9 |
| 41 | OT | open | open | open |
| 42 | SO | open | open | open |
| 43 | FINAL | open | open | open |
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
- **Points, not W–L–OTL.** A record needs three numbers; the two digit modules show points (to 199).
- **No game clock.** The status row shows the period, not the time left in it.
- **Playoff series** use the same two rows per matchup, with series wins on the right digit.
