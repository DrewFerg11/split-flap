# Word clock flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the word clock. Status: **planned**, for the
[demo](https://drewferg11.github.io/split-flap/demo/word-clock/); nothing is printed yet.

The clock has two layouts, each with its own three drums:

- **Five minutes:** three 5U modules, one above the other, read as a sentence: `TWENTY-FIVE TO` / `SIX` /
  `IN THE EVENING`, or `IT IS` / `NINE` / `O'CLOCK`. The time is shown to the five minutes below it.
- **To the minute:** one row of two 4U modules and a 3U, read as a line: `IT'S FOUR` `TWENTY` `SIX`.

## How the five-minute sets work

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

## How the to-the-minute sets work

Sixty minutes don't fit on a 52-flap drum, so the minutes are split over two modules, the way they are said.

- **Row hour** (4U): `IT'S TWELVE`, `IT'S ONE` … `IT'S ELEVEN`, four times round, flaps 49–51 open. One flap
  an hour, and 5 flaps once every 48 hours.
- **Row tens** (4U): `O'CLOCK` on the hour, `OH` for minutes 1 to 9, `TEN` to `NINETEEN` whole, then `TWENTY`,
  `THIRTY`, `FORTY`, `FIFTY`. Three times round, flaps 49–51 open. 16 changes an hour, one flap each, except
  5 flaps from `FIFTY` to `O'CLOCK` once every three hours.
- **Row ones** (3U): blank, then `ONE` to `NINE`, five times round, flaps 50 and 51 open. It stays blank from
  :10 to :20. It goes round once an hour: one flap for each change, and 3 flaps once an hour, from a `NINE` past the
  open slots to the blank.
- **Widths** at 38 mm letters: `IT'S TWELVE` is 164 mm and `SEVENTEEN` 155, and a 4U takes 144, so they are
  squeezed to 88 % and 92 %. `SEVEN`, the widest of the ones, is 86 mm and fits a 3U (103). A 2U (62) would
  squeeze it to 72 %.
- **Lettering side:** the hour is set against the right margin, the tens in the middle and the ones against the
  left margin, so the gaps between the words are even and the row reads as one line.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Minutes | Hour | Time of day | Row hour | Row tens | Row ones |
|---|---|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | IT IS | TWELVE | O'CLOCK | IT'S TWELVE | O'CLOCK | ONE |
| 2 | FIVE PAST | ONE | AT NIGHT | IT'S ONE | OH | TWO |
| 3 | TEN PAST | TWO | O'CLOCK | IT'S TWO | TEN | THREE |
| 4 | QUARTER PAST | THREE | AT NIGHT | IT'S THREE | ELEVEN | FOUR |
| 5 | TWENTY PAST | FOUR | O'CLOCK | IT'S FOUR | TWELVE | FIVE |
| 6 | TWENTY-FIVE PAST | FIVE | AT NIGHT | IT'S FIVE | THIRTEEN | SIX |
| 7 | HALF PAST | SIX | O'CLOCK | IT'S SIX | FOURTEEN | SEVEN |
| 8 | TWENTY-FIVE TO | SEVEN | AT NIGHT | IT'S SEVEN | FIFTEEN | EIGHT |
| 9 | TWENTY TO | EIGHT | O'CLOCK | IT'S EIGHT | SIXTEEN | NINE |
| 10 | QUARTER TO | NINE | AT NIGHT | IT'S NINE | SEVENTEEN | blank |
| 11 | TEN TO | TEN | O'CLOCK | IT'S TEN | EIGHTEEN | ONE |
| 12 | FIVE TO | ELEVEN | IN THE MORNING | IT'S ELEVEN | NINETEEN | TWO |
| 13 | IT IS | TWELVE | O'CLOCK | IT'S TWELVE | TWENTY | THREE |
| 14 | FIVE PAST | ONE | IN THE MORNING | IT'S ONE | THIRTY | FOUR |
| 15 | TEN PAST | TWO | O'CLOCK | IT'S TWO | FORTY | FIVE |
| 16 | QUARTER PAST | THREE | IN THE MORNING | IT'S THREE | FIFTY | SIX |
| 17 | TWENTY PAST | FOUR | O'CLOCK | IT'S FOUR | O'CLOCK | SEVEN |
| 18 | TWENTY-FIVE PAST | FIVE | IN THE MORNING | IT'S FIVE | OH | EIGHT |
| 19 | HALF PAST | SIX | O'CLOCK | IT'S SIX | TEN | NINE |
| 20 | TWENTY-FIVE TO | SEVEN | IN THE MORNING | IT'S SEVEN | ELEVEN | blank |
| 21 | TWENTY TO | EIGHT | O'CLOCK | IT'S EIGHT | TWELVE | ONE |
| 22 | QUARTER TO | NINE | IN THE MORNING | IT'S NINE | THIRTEEN | TWO |
| 23 | TEN TO | TEN | O'CLOCK | IT'S TEN | FOURTEEN | THREE |
| 24 | FIVE TO | ELEVEN | IN THE MORNING | IT'S ELEVEN | FIFTEEN | FOUR |
| 25 | IT IS | TWELVE | O'CLOCK | IT'S TWELVE | SIXTEEN | FIVE |
| 26 | FIVE PAST | ONE | IN THE AFTERNOON | IT'S ONE | SEVENTEEN | SIX |
| 27 | TEN PAST | TWO | O'CLOCK | IT'S TWO | EIGHTEEN | SEVEN |
| 28 | QUARTER PAST | THREE | IN THE AFTERNOON | IT'S THREE | NINETEEN | EIGHT |
| 29 | TWENTY PAST | FOUR | O'CLOCK | IT'S FOUR | TWENTY | NINE |
| 30 | TWENTY-FIVE PAST | FIVE | IN THE AFTERNOON | IT'S FIVE | THIRTY | blank |
| 31 | HALF PAST | SIX | O'CLOCK | IT'S SIX | FORTY | ONE |
| 32 | TWENTY-FIVE TO | SEVEN | IN THE AFTERNOON | IT'S SEVEN | FIFTY | TWO |
| 33 | TWENTY TO | EIGHT | O'CLOCK | IT'S EIGHT | O'CLOCK | THREE |
| 34 | QUARTER TO | NINE | IN THE AFTERNOON | IT'S NINE | OH | FOUR |
| 35 | TEN TO | TEN | O'CLOCK | IT'S TEN | TEN | FIVE |
| 36 | FIVE TO | ELEVEN | IN THE AFTERNOON | IT'S ELEVEN | ELEVEN | SIX |
| 37 | IT IS | TWELVE | O'CLOCK | IT'S TWELVE | TWELVE | SEVEN |
| 38 | FIVE PAST | ONE | IN THE EVENING | IT'S ONE | THIRTEEN | EIGHT |
| 39 | TEN PAST | TWO | O'CLOCK | IT'S TWO | FOURTEEN | NINE |
| 40 | QUARTER PAST | THREE | IN THE EVENING | IT'S THREE | FIFTEEN | blank |
| 41 | TWENTY PAST | FOUR | O'CLOCK | IT'S FOUR | SIXTEEN | ONE |
| 42 | TWENTY-FIVE PAST | FIVE | IN THE EVENING | IT'S FIVE | SEVENTEEN | TWO |
| 43 | HALF PAST | SIX | O'CLOCK | IT'S SIX | EIGHTEEN | THREE |
| 44 | TWENTY-FIVE TO | SEVEN | IN THE EVENING | IT'S SEVEN | NINETEEN | FOUR |
| 45 | TWENTY TO | EIGHT | O'CLOCK | IT'S EIGHT | TWENTY | FIVE |
| 46 | QUARTER TO | NINE | IN THE EVENING | IT'S NINE | THIRTY | SIX |
| 47 | TEN TO | TEN | O'CLOCK | IT'S TEN | FORTY | SEVEN |
| 48 | FIVE TO | ELEVEN | IN THE EVENING | IT'S ELEVEN | FIFTY | EIGHT |
| 49 | open | open | open | open | open | NINE |
| 50 | open | open | open | open | open | open |
| 51 | open | open | open | open | open | open |
