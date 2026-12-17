# Home Assistant board flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the home assistant board board. Status:
**planned**, for the [demo](https://drewferg11.github.io/split-flap/demo/home-assistant/); nothing is printed
yet.

Four rows, each a 33 mm icon, a 200 mm phrase and two 33 mm digits: locks and doors, chores, energy
and temperature. All four rows use the same three drums, so any row can show any state.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project.
- **Icon:** plain drawings: lock, unlock, door, garage, window, washer, dishes, bin, sun, battery,
  thermometer, drop (leak), bell, parcel, moon, check and warning.
- **Phrase:** grouped by row: security, chores, energy, climate, then alerts and modes.
- **Digit** `0`–`9` four times round, then `-` for temperatures below zero. A number going up turns
  the units module one flap; going down one turns it nine, because the drums only turn forward.
- **Colours** at 46–51 on every drum, so a row can turn orange for a door left open or the whole
  board red for a leak.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Icon | Phrase | Digit |
|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) |
| 1 | lock icon | ALL LOCKED | 0 |
| 2 | unlock icon | FRONT UNLOCKED | 1 |
| 3 | door icon | BACK DOOR OPEN | 2 |
| 4 | garage icon | GARAGE OPEN | 3 |
| 5 | window icon | WINDOW OPEN | 4 |
| 6 | washer icon | WASHER RUNNING | 5 |
| 7 | dishes icon | WASHER DONE | 6 |
| 8 | bin icon | DRYER RUNNING | 7 |
| 9 | sun icon | DRYER DONE | 8 |
| 10 | battery icon | DISHES RUNNING | 9 |
| 11 | thermometer icon | DISHES DONE | 0 |
| 12 | drop icon | BINS OUT TONIGHT | 1 |
| 13 | bell icon | SOLAR TODAY | 2 |
| 14 | parcel icon | SOLAR NOW | 3 |
| 15 | moon icon | BATTERY | 4 |
| 16 | check icon | INSIDE | 5 |
| 17 | warning icon | OUTSIDE | 6 |
| 18 | open | UPSTAIRS | 7 |
| 19 | open | HUMIDITY | 8 |
| 20 | open | LEAK DETECTED | 9 |
| 21 | open | DOORBELL | 0 |
| 22 | open | PARCEL ARRIVED | 1 |
| 23 | open | AWAY MODE | 2 |
| 24 | open | GOOD NIGHT | 3 |
| 25 | open | ALL GOOD | 4 |
| 26 | open | open | 5 |
| 27 | open | open | 6 |
| 28 | open | open | 7 |
| 29 | open | open | 8 |
| 30 | open | open | 9 |
| 31 | open | open | 0 |
| 32 | open | open | 1 |
| 33 | open | open | 2 |
| 34 | open | open | 3 |
| 35 | open | open | 4 |
| 36 | open | open | 5 |
| 37 | open | open | 6 |
| 38 | open | open | 7 |
| 39 | open | open | 8 |
| 40 | open | open | 9 |
| 41 | open | open | - |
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
