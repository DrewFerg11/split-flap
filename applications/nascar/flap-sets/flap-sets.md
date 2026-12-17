# NASCAR flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the NASCAR display. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/nascar/); nothing is printed yet.

The board is a header row plus 10 position rows, each a 200 mm name module and two 33 mm digit modules:
the same hardware as the project's league displays, so only the flaps differ. The row number is the
position; the driver's surname goes on the name module and the car number on the two digit modules.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project. Each flap carries
  the top half of its own item and the bottom half of the next, so changing item *k* reprints flaps
  *k* and *k−1*.
- **Colours at 46–51** on every drum, the same slots as the other sets, so a whole-board colour change
  (a yellow header for a caution, a checker of white for the finish) lands together.
- **Driver (44 text flaps):** surnames, alphabetical. A Cup field is about 40 cars, so 44 names hold the regular field and a few part-time entries; an entry who isn't printed shows a blank name with their car number. **The names below are invented
  placeholders** for the demo; replace them with the season's entry list before printing.
- **Digits:** the header and body digit modules share one drum. `0`–`9` is printed twice (1–10 and
  21–30), so a car number's digits turn about half as far as on a drum with one run; squeezed `10`–`19`
  on the left module take laps to go to 199 (`19` and `9` read 199). Then `↑` `↓` `−` for places gained
  or lost, `?`, and three symbols: pit (a wrench), a checkered flag and a trophy.
- **Header name:** `CUP SERIES`, the board titles (`RUNNING ORDER`, `LAPS TO GO`, `POSITIONS` with the first position on the digits, `PIT ROAD`, `MOVERS`), `STAGE` and `END OF STAGE` with the stage number on the digits, the flags (`GREEN FLAG`, `CAUTION`, `RED FLAG`, `WHITE FLAG`, `CHECKERED FLAG`), `OVERTIME`, `WINNER` and `QUALIFYING`. 29 slots open.
- **Swaps turn both rows.** When one car passes another, both rows change: the two name modules and up
  to four digit modules. The drums only turn forward, so the two name modules turn once round the drum
  between them (52 flaps), whichever name is ahead on the drum. The demo counts the flaps for each lap.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Driver | Header name | Digit |
|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) |
| 1 | ACKERMAN | CUP SERIES | 0 |
| 2 | BOONE | RUNNING ORDER | 1 |
| 3 | BRASWELL | LAPS TO GO | 2 |
| 4 | BUCKNER | POSITIONS | 3 |
| 5 | CALDWELL | STAGE | 4 |
| 6 | CANNON | END OF STAGE | 5 |
| 7 | CRENSHAW | PIT ROAD | 6 |
| 8 | DALTON | MOVERS | 7 |
| 9 | DEWITT | GREEN FLAG | 8 |
| 10 | DUNAWAY | CAUTION | 9 |
| 11 | EVERETT | RED FLAG | 10 |
| 12 | FAULKNER | OVERTIME | 11 |
| 13 | FLOYD | WHITE FLAG | 12 |
| 14 | GENTRY | CHECKERED FLAG | 13 |
| 15 | GRIFFITH | WINNER | 14 |
| 16 | HADLEY | QUALIFYING | 15 |
| 17 | HOLCOMB | open | 16 |
| 18 | HOLT | open | 17 |
| 19 | HUFFMAN | open | 18 |
| 20 | IRBY | open | 19 |
| 21 | JENNINGS | open | 0 |
| 22 | KINCAID | open | 1 |
| 23 | LANDRY | open | 2 |
| 24 | LOFTON | open | 3 |
| 25 | MABRY | open | 4 |
| 26 | MCBRIDE | open | 5 |
| 27 | MCCRARY | open | 6 |
| 28 | NEWSOME | open | 7 |
| 29 | NOLAN | open | 8 |
| 30 | OVERBY | open | 9 |
| 31 | PAYNE | open | ↑ |
| 32 | PICKETT | open | ↓ |
| 33 | PRATT | open | − |
| 34 | RAINES | open | ? |
| 35 | RAMSEY | open | pit |
| 36 | RHODES | open | checkered |
| 37 | SLOAN | open | trophy |
| 38 | SPEARS | open | open |
| 39 | STRICKLAND | open | open |
| 40 | SUTTON | open | open |
| 41 | TATUM | open | open |
| 42 | TOLBERT | open | open |
| 43 | WHITLOCK | open | open |
| 44 | WOODALL | open | open |
| 45 | open | open | open |
| 46 | yellow | yellow | yellow |
| 47 | blue | blue | blue |
| 48 | orange | orange | orange |
| 49 | green | green | green |
| 50 | red | red | red |
| 51 | white | white | white |

## Notes

- **10 rows** because stage points go to the top ten: at the end of a stage the board shows them with
  their points, 10 down to 1, on the digit modules. A 40-car field is four pages of 10.
- **Car numbers, not gaps.** Two digit modules show a car number; a time gap needs more modules.
- **Season points** pass 199 and don't fit two digit modules; stage points do.
