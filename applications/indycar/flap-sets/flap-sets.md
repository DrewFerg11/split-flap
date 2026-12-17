# IndyCar flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the IndyCar display. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/indycar/); nothing is printed yet.

The board is a header row plus 11 position rows, each a 200 mm name module and two 33 mm digit modules:
the same hardware as the project's league displays, so only the flaps differ. The row number is the
position; the driver's surname goes on the name module and the car number on the two digit modules.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project. Each flap carries
  the top half of its own item and the bottom half of the next, so changing item *k* reprints flaps
  *k* and *k−1*.
- **Colours at 46–51** on every drum, the same slots as the other sets, so a whole-board colour change
  (a yellow header for a caution, a checker of white for the finish) lands together.
- **Driver (44 text flaps):** surnames, alphabetical. An Indianapolis 500 field is 33 cars and a regular race fewer, so 44 names cover the full-time drivers and the one-off 500 entries with room to spare. **The names below are invented
  placeholders** for the demo; replace them with the season's entry list before printing.
- **Digits:** the header and body digit modules share one drum. `0`–`9` is printed twice (1–10 and
  21–30), so a car number's digits turn about half as far as on a drum with one run; squeezed `10`–`19`
  on the left module take laps to go to 199 (`19` and `9` read 199). Then `↑` `↓` `−` for places gained
  or lost, `?`, and three symbols: pit (a wrench), a checkered flag and a trophy.
- **Header name:** `INDYCAR`, `INDY 500`, the board titles (`RUNNING ORDER`, `LAPS TO GO`, `POSITIONS` with the first position on the digits, `STARTING GRID`, `PIT STOPS`, `MOVERS`), the flags (`GREEN FLAG`, `CAUTION`, `RED FLAG`, `WHITE FLAG`, `CHECKERED FLAG`), `WINNER`, `QUALIFYING` and `PRACTICE`. 29 slots open.
- **Swaps turn both rows.** When one car passes another, both rows change: the two name modules and up
  to four digit modules. The drums only turn forward, so the two name modules turn once round the drum
  between them (52 flaps), whichever name is ahead on the drum. The demo counts the flaps for each lap.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Driver | Header name | Digit |
|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) |
| 1 | ABERNATHY | INDYCAR | 0 |
| 2 | ALCOTT | INDY 500 | 1 |
| 3 | BECKETT | RUNNING ORDER | 2 |
| 4 | BRANDT | LAPS TO GO | 3 |
| 5 | CALLOWAY | POSITIONS | 4 |
| 6 | CORBIN | STARTING GRID | 5 |
| 7 | DELACROIX | PIT STOPS | 6 |
| 8 | DRUMMOND | MOVERS | 7 |
| 9 | EASTWICK | GREEN FLAG | 8 |
| 10 | ELLERY | CAUTION | 9 |
| 11 | FAIRWEATHER | RED FLAG | 10 |
| 12 | FENWICK | WHITE FLAG | 11 |
| 13 | GARRISON | CHECKERED FLAG | 12 |
| 14 | GODWIN | WINNER | 13 |
| 15 | HALVORSEN | QUALIFYING | 14 |
| 16 | HOLLOWAY | PRACTICE | 15 |
| 17 | IBARRA | open | 16 |
| 18 | JANSSEN | open | 17 |
| 19 | KAUFMANN | open | 18 |
| 20 | KOWALSKI | open | 19 |
| 21 | LACHANCE | open | 0 |
| 22 | LINDGREN | open | 1 |
| 23 | MARCHETTI | open | 2 |
| 24 | MORETTI | open | 3 |
| 25 | NAKAMURA | open | 4 |
| 26 | NORDSTROM | open | 5 |
| 27 | OKAFOR | open | 6 |
| 28 | ORTEGA | open | 7 |
| 29 | PELLETIER | open | 8 |
| 30 | PRUITT | open | 9 |
| 31 | QUINTERO | open | ↑ |
| 32 | RADCLIFFE | open | ↓ |
| 33 | ROSSITER | open | − |
| 34 | SALAZAR | open | ? |
| 35 | SORENSEN | open | pit |
| 36 | THORNE | open | checkered |
| 37 | TREMBLAY | open | trophy |
| 38 | UNDERWOOD | open | open |
| 39 | VASQUEZ | open | open |
| 40 | VOSS | open | open |
| 41 | WAKEFIELD | open | open |
| 42 | WESTBROOK | open | open |
| 43 | YAMADA | open | open |
| 44 | ZELLER | open | open |
| 45 | open | open | open |
| 46 | yellow | yellow | yellow |
| 47 | blue | blue | blue |
| 48 | orange | orange | orange |
| 49 | green | green | green |
| 50 | red | red | red |
| 51 | white | white | white |

## Notes

- **11 rows** because a 33-car Indianapolis 500 field is three pages of 11; the top 11 is the first page.
- **Car numbers, not gaps.** Two digit modules show a car number; a time gap (`+1.234`) needs more modules.
- **Pit stops** replace the car number with the pit symbol and the stop count while a car is in the pits.
