# NFL flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the NFL display. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/nfl/); nothing is printed yet.

The board is a header row plus 20 body rows, each a 200 mm name module and two 33 mm digit modules: the
same hardware as the project's other league displays, so only the flaps differ. Team names are plain
text; no team or league logos are printed.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project. Each flap carries
  the top half of its own item and the bottom half of the next, so changing item *k* reprints flaps
  *k* and *k−1*.
- **Divider at 45 and colours at 46–51** on the name, header name and digit drums, the same slots as the
  other league sets: from home every module travels the same distance to a colour, so a whole-board
  colour change lands together. The header digit drum has no divider.
- **Main name (44 text flaps, all used):** the 32 team nicknames (`CHIEFS`, `49ERS`), the four division
  words (a standings page is the conference in the header, then `EAST` and its four teams, `NORTH` ...:
  4 × 5 = 20 rows), and the game states in game order: `KICKOFF`, `QTR`, `HALFTIME`, `QTR`, `OT`,
  `FINAL`, `FINAL OT`. `QTR` is printed twice so a game only ever steps forward: the second half uses
  the second `QTR`. One slot (44) is still open.
- **Digits:** both digit modules share one drum. `0`–`9` plus squeezed `10`–`19` give scores to 199
  and win–loss records to 19–19 (`12` on the left module, `5` on the right reads 12–5). Kick-off
  minutes `:00 :05 :15 :20 :25 :30 :45` go on the right module with the hour on the left (1 :00,
  4 :25, 8 :20), on a 12-hour clock. Then movement arrows, `?` (data unavailable), and three symbols:
  a football, a trophy and a star (the my-team flap; a builder can print their team's logo there).
- **Header name:** `NFL`, `WEEK`, `LIVE`, days, the conferences and the eight divisions, `TOUCHDOWN`
  (the scoring pattern's header), playoff rounds, `BYE WEEK` and the off-season headers. 15 slots open.
- **Header digit:** three repeated blocks of `0`–`9`, `W`, `L` (week numbers, the W/L column labels,
  and a countdown to 99), so a header number is never more than about a third of a turn away.
- **Teams in other sports or new teams** mean reprinting the name set; a relocation that keeps the
  nickname needs no change.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Name | Header name | Digit | Header digit |
|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | 49ERS | NFL | − | 0 |
| 2 | BEARS | WEEK | 0 | 1 |
| 3 | BENGALS | LIVE | 1 | 2 |
| 4 | BILLS | THURSDAY | 2 | 3 |
| 5 | BRONCOS | SUNDAY | 3 | 4 |
| 6 | BROWNS | MONDAY | 4 | 5 |
| 7 | BUCCANEERS | SATURDAY | 5 | 6 |
| 8 | CARDINALS | SCHEDULE | 6 | 7 |
| 9 | CHARGERS | RESULTS | 7 | 8 |
| 10 | CHIEFS | AFC | 8 | 9 |
| 11 | COLTS | NFC | 9 | W |
| 12 | COMMANDERS | AFC EAST | 10 | L |
| 13 | COWBOYS | AFC NORTH | 11 | 0 |
| 14 | DOLPHINS | AFC SOUTH | 12 | 1 |
| 15 | EAGLES | AFC WEST | 13 | 2 |
| 16 | FALCONS | NFC EAST | 14 | 3 |
| 17 | GIANTS | NFC NORTH | 15 | 4 |
| 18 | JAGUARS | NFC SOUTH | 16 | 5 |
| 19 | JETS | NFC WEST | 17 | 6 |
| 20 | LIONS | TOUCHDOWN | 18 | 7 |
| 21 | PACKERS | PLAYOFF PICTURE | 19 | 8 |
| 22 | PANTHERS | WILD CARD | :00 | 9 |
| 23 | PATRIOTS | DIVISIONAL | :05 | W |
| 24 | RAIDERS | AFC CHAMPIONSHIP | :15 | L |
| 25 | RAMS | NFC CHAMPIONSHIP | :20 | 0 |
| 26 | RAVENS | SUPER BOWL | :25 | 1 |
| 27 | SAINTS | BYE WEEK | :30 | 2 |
| 28 | SEAHAWKS | PRESEASON | :45 | 3 |
| 29 | STEELERS | SEASON STARTS IN | ↑ | 4 |
| 30 | TEXANS | open | ↓ | 5 |
| 31 | TITANS | open | = | 6 |
| 32 | VIKINGS | open | ? | 7 |
| 33 | EAST | open | football | 8 |
| 34 | NORTH | open | trophy | 9 |
| 35 | SOUTH | open | star | W |
| 36 | WEST | open | open | L |
| 37 | KICKOFF | open | open | open |
| 38 | QTR | open | open | open |
| 39 | HALFTIME | open | open | open |
| 40 | QTR | open | open | open |
| 41 | OT | open | open | open |
| 42 | FINAL | open | open | open |
| 43 | FINAL OT | open | open | open |
| 44 | open | open | open | open |
| 45 | divider | divider | divider | open |
| 46 | yellow | yellow | yellow | yellow |
| 47 | blue | blue | blue | blue |
| 48 | orange | orange | orange | orange |
| 49 | green | green | green | green |
| 50 | red | red | red | red |
| 51 | white | white | white | white |

## Notes

- **Away team first.** US scoreboards list the away team on top, so a game is status, away, home.
- **One number per row.** Standings show wins and losses on the two digit modules; win percentage, ties
  and point differential don't fit. Ties are rare enough to leave out.
- **No game clock.** The status row shows the quarter (`QTR` + `3`), not the time left in it: a clock
  would need four more digit modules per row.
