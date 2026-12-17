# Departures flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the departures board. Status:
**planned**, for the [demo](https://drewferg11.github.io/split-flap/demo/departures/); nothing is printed
yet.

Six rows, one departure each: the time on three 33 mm modules (hour, minute tens, minute units), the
destination on a 200 mm module, the platform on a 33 mm module and the status on a proposed 132 mm
module. A fixed label strip over the board names the columns, and a fixed colon sits between hour and
minutes. All station names are invented.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project.
- **Hour** `00`–`23` twice round; **minute tens** `0`–`5` eight times; **minute units** `0`–`9` five
  times. Each repeats its cycle so a later time is usually a short turn forward.
- **Destination:** 24 invented stations and `NO MORE TRAINS`, then open slots for a real line's stops,
  and the six colours at 46–51.
- **Platform** `1`–`12` four times round, so a platform change averages a quarter of a turn instead
  of half.
- **Status** (proposed 132 mm) in the order a train goes through them: `ON TIME`, the delays from 5 to
  60 minutes in increasing order, `DELAYED`, `PLAT CHANGED`, `BOARDING`, `FINAL CALL`, `DEPARTED`;
  then `CANCELLED` and `BUS REPLACES`, and the six colours. Each step of a growing delay is one
  flap, and a train's statuses never wrap past the blank.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Hour | Minute tens | Minute units | Destination | Platform | Status |
|---|---|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | 00 | 0 | 0 | CENTRAL | 1 | ON TIME |
| 2 | 01 | 1 | 1 | AIRPORT | 2 | 5 MIN LATE |
| 3 | 02 | 2 | 2 | HARBOUR | 3 | 10 MIN LATE |
| 4 | 03 | 3 | 3 | OLD TOWN | 4 | 15 MIN LATE |
| 5 | 04 | 4 | 4 | UNIVERSITY | 5 | 20 MIN LATE |
| 6 | 05 | 5 | 5 | STADIUM | 6 | 30 MIN LATE |
| 7 | 06 | 0 | 6 | HOSPITAL | 7 | 45 MIN LATE |
| 8 | 07 | 1 | 7 | MARKET SQUARE | 8 | 60 MIN LATE |
| 9 | 08 | 2 | 8 | RIVERSIDE | 9 | DELAYED |
| 10 | 09 | 3 | 9 | HILLTOP | 10 | PLAT CHANGED |
| 11 | 10 | 4 | 0 | LAKESIDE | 11 | BOARDING |
| 12 | 11 | 5 | 1 | NORTH PARK | 12 | FINAL CALL |
| 13 | 12 | 0 | 2 | SOUTH PIER | 1 | DEPARTED |
| 14 | 13 | 1 | 3 | EAST GATE | 2 | CANCELLED |
| 15 | 14 | 2 | 4 | WEST END | 3 | BUS REPLACES |
| 16 | 15 | 3 | 5 | MILL LANE | 4 | open |
| 17 | 16 | 4 | 6 | CASTLE HILL | 5 | open |
| 18 | 17 | 5 | 7 | BRIDGE STREET | 6 | open |
| 19 | 18 | 0 | 8 | FERRY TERMINAL | 7 | open |
| 20 | 19 | 1 | 9 | SEAFRONT | 8 | open |
| 21 | 20 | 2 | 0 | ORCHARD VALE | 9 | open |
| 22 | 21 | 3 | 1 | MAPLE JUNCTION | 10 | open |
| 23 | 22 | 4 | 2 | CEDAR FIELDS | 11 | open |
| 24 | 23 | 5 | 3 | FOX HOLLOW | 12 | open |
| 25 | 00 | 0 | 4 | NO MORE TRAINS | 1 | open |
| 26 | 01 | 1 | 5 | open | 2 | open |
| 27 | 02 | 2 | 6 | open | 3 | open |
| 28 | 03 | 3 | 7 | open | 4 | open |
| 29 | 04 | 4 | 8 | open | 5 | open |
| 30 | 05 | 5 | 9 | open | 6 | open |
| 31 | 06 | 0 | 0 | open | 7 | open |
| 32 | 07 | 1 | 1 | open | 8 | open |
| 33 | 08 | 2 | 2 | open | 9 | open |
| 34 | 09 | 3 | 3 | open | 10 | open |
| 35 | 10 | 4 | 4 | open | 11 | open |
| 36 | 11 | 5 | 5 | open | 12 | open |
| 37 | 12 | 0 | 6 | open | 1 | open |
| 38 | 13 | 1 | 7 | open | 2 | open |
| 39 | 14 | 2 | 8 | open | 3 | open |
| 40 | 15 | 3 | 9 | open | 4 | open |
| 41 | 16 | 4 | 0 | open | 5 | open |
| 42 | 17 | 5 | 1 | open | 6 | open |
| 43 | 18 | 0 | 2 | open | 7 | open |
| 44 | 19 | 1 | 3 | open | 8 | open |
| 45 | 20 | 2 | 4 | open | 9 | open |
| 46 | 21 | 3 | 5 | yellow | 10 | yellow |
| 47 | 22 | 4 | 6 | blue | 11 | blue |
| 48 | 23 | 5 | 7 | orange | 12 | orange |
| 49 | open | open | 8 | green | open | green |
| 50 | open | open | 9 | red | open | red |
| 51 | open | open | open | white | open | white |
