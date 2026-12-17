# 3D print status flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the print status board. Status:
**planned**, for the [demo](https://drewferg11.github.io/split-flap/demo/print-status/); nothing is
printed yet.

Two rows of four modules: a 33 mm icon, a 200 mm phrase and two 33 mm digits. The top row is the
printer's state with the percentage done; the bottom row is the detail: `DONE AT` and the finish time,
`HOURS LEFT`, or what happens next. Both rows use the same three drums.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project.
- **Phrase:** the states in the order a print goes through them (`IDLE`, `HEATING`, `PRINTING`, ...,
  `PRINT DONE`, `REMOVE PART`, `INSPECT PART`), then the problems and the detail phrases. A print
  steps forward through the drum; only starting the next print wraps round.
- **Digits:** `0`–`9` plus squeezed `10`–`19`, so the pair shows the percentage to 99 (and `10` + `0`
  for 100) and the finish hour on the left with `:00 :15 :30 :45` on the right.
- **Colours** at 46–51 on every drum: the board can turn green when a print finishes or red when it
  needs attention.
- **Icons** are plain drawings, no printer brand: printer, thermometer, nozzle, pause, warning, cross,
  snowflake (cooling), check, hand, clock, magnifier and hourglass.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Icon | Phrase | Digit |
|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) |
| 1 | printer | IDLE | 0 |
| 2 | thermometer | HEATING | 1 |
| 3 | nozzle | PRINTING | 2 |
| 4 | pause | PAUSED | 3 |
| 5 | warning | FILAMENT OUT | 4 |
| 6 | cross | CHECK PRINTER | 5 |
| 7 | snowflake | PRINT FAILED | 6 |
| 8 | check | CANCELLED | 7 |
| 9 | hand | COOLING DOWN | 8 |
| 10 | clock | PRINT DONE | 9 |
| 11 | magnifier | REMOVE PART | 10 |
| 12 | hourglass | INSPECT PART | 11 |
| 13 | open | CLEAN SUPPORTS | 12 |
| 14 | open | READY | 13 |
| 15 | open | DONE AT | 14 |
| 16 | open | HOURS LEFT | 15 |
| 17 | open | NEXT IN QUEUE | 16 |
| 18 | open | NOTHING QUEUED | 17 |
| 19 | open | WAITING FOR YOU | 18 |
| 20 | open | open | 19 |
| 21 | open | open | :00 |
| 22 | open | open | :15 |
| 23 | open | open | :30 |
| 24 | open | open | :45 |
| 25 | open | open | ? |
| 26 | open | open | open |
| 27 | open | open | open |
| 28 | open | open | open |
| 29 | open | open | open |
| 30 | open | open | open |
| 31 | open | open | open |
| 32 | open | open | open |
| 33 | open | open | open |
| 34 | open | open | open |
| 35 | open | open | open |
| 36 | open | open | open |
| 37 | open | open | open |
| 38 | open | open | open |
| 39 | open | open | open |
| 40 | open | open | open |
| 41 | open | open | open |
| 42 | open | open | open |
| 43 | open | open | open |
| 44 | open | open | open |
| 45 | open | open | open |
| 46 | yellow | yellow | yellow |
| 47 | blue | blue | blue |
| 48 | orange | orange | orange |
| 49 | green | green | green |
| 50 | red | red | red |
| 51 | white | white | white |
