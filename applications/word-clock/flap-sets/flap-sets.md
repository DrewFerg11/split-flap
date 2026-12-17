# Word clock flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the word clock. Status: **planned**, for the
[demo](https://drewferg11.github.io/split-flap/demo/word-clock/); nothing is printed yet.

Three 200 mm modules, one above the other, read as a sentence: `TWENTY-FIVE TO` / `SIX` /
`IN THE EVENING`, or `IT IS` / `NINE` / `O'CLOCK`. The time is shown to the five minutes below it.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, flaps 49–51 open.
- **Minutes** (top): the twelve five-minute phrases in clock order, four times round (flaps 1–48), so each
  five minutes turns one flap. `IT IS` stands on the hour. The drum goes round once every four hours; the
  step from `FIVE TO` back to `IT IS` at the end of each four-hour round (midnight, 4:00, 8:00, 12:00,
  16:00 and 20:00) turns 5 flaps, past the open slots and the
  blank.
- **Hour** (middle): `TWELVE`, `ONE` … `ELEVEN`, four times round. The hour changes at twenty-five to,
  when the phrase starts counting *to* the next hour: one flap an hour, and 5 flaps once every 48 hours.
- **Time of day** (bottom): `O'CLOCK` on the hour, then the time of day for the rest of the hour, in pairs
  for all 24 hours (`O'CLOCK`, `AT NIGHT` for midnight to 4, `IN THE MORNING` 5 to 11, `IN THE AFTERNOON`
  12 to 5, `IN THE EVENING` 6 to 11). Two one-flap steps an hour; 5 flaps at midnight.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Minutes | Hour | Time of day |
|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) |
| 1 | IT IS | TWELVE | O'CLOCK |
| 2 | FIVE PAST | ONE | AT NIGHT |
| 3 | TEN PAST | TWO | O'CLOCK |
| 4 | QUARTER PAST | THREE | AT NIGHT |
| 5 | TWENTY PAST | FOUR | O'CLOCK |
| 6 | TWENTY-FIVE PAST | FIVE | AT NIGHT |
| 7 | HALF PAST | SIX | O'CLOCK |
| 8 | TWENTY-FIVE TO | SEVEN | AT NIGHT |
| 9 | TWENTY TO | EIGHT | O'CLOCK |
| 10 | QUARTER TO | NINE | AT NIGHT |
| 11 | TEN TO | TEN | O'CLOCK |
| 12 | FIVE TO | ELEVEN | IN THE MORNING |
| 13 | IT IS | TWELVE | O'CLOCK |
| 14 | FIVE PAST | ONE | IN THE MORNING |
| 15 | TEN PAST | TWO | O'CLOCK |
| 16 | QUARTER PAST | THREE | IN THE MORNING |
| 17 | TWENTY PAST | FOUR | O'CLOCK |
| 18 | TWENTY-FIVE PAST | FIVE | IN THE MORNING |
| 19 | HALF PAST | SIX | O'CLOCK |
| 20 | TWENTY-FIVE TO | SEVEN | IN THE MORNING |
| 21 | TWENTY TO | EIGHT | O'CLOCK |
| 22 | QUARTER TO | NINE | IN THE MORNING |
| 23 | TEN TO | TEN | O'CLOCK |
| 24 | FIVE TO | ELEVEN | IN THE MORNING |
| 25 | IT IS | TWELVE | O'CLOCK |
| 26 | FIVE PAST | ONE | IN THE AFTERNOON |
| 27 | TEN PAST | TWO | O'CLOCK |
| 28 | QUARTER PAST | THREE | IN THE AFTERNOON |
| 29 | TWENTY PAST | FOUR | O'CLOCK |
| 30 | TWENTY-FIVE PAST | FIVE | IN THE AFTERNOON |
| 31 | HALF PAST | SIX | O'CLOCK |
| 32 | TWENTY-FIVE TO | SEVEN | IN THE AFTERNOON |
| 33 | TWENTY TO | EIGHT | O'CLOCK |
| 34 | QUARTER TO | NINE | IN THE AFTERNOON |
| 35 | TEN TO | TEN | O'CLOCK |
| 36 | FIVE TO | ELEVEN | IN THE AFTERNOON |
| 37 | IT IS | TWELVE | O'CLOCK |
| 38 | FIVE PAST | ONE | IN THE EVENING |
| 39 | TEN PAST | TWO | O'CLOCK |
| 40 | QUARTER PAST | THREE | IN THE EVENING |
| 41 | TWENTY PAST | FOUR | O'CLOCK |
| 42 | TWENTY-FIVE PAST | FIVE | IN THE EVENING |
| 43 | HALF PAST | SIX | O'CLOCK |
| 44 | TWENTY-FIVE TO | SEVEN | IN THE EVENING |
| 45 | TWENTY TO | EIGHT | O'CLOCK |
| 46 | QUARTER TO | NINE | IN THE EVENING |
| 47 | TEN TO | TEN | O'CLOCK |
| 48 | FIVE TO | ELEVEN | IN THE EVENING |
| 49 | open | open | open |
| 50 | open | open | open |
| 51 | open | open | open |
