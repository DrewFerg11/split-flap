# Calendar clock flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the calendar clock. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/calendar-clock/); nothing is printed yet.

Two rows. The top row is three **66 mm** modules: weekday, month and date. The bottom row is the time:
the hour on a **66 mm** module, then the minutes on two 33 mm modules (tens and units), with a fixed colon
insert between hour and minutes. **66 mm is a proposed module width**, not yet built; the 33 mm modules
exist.

## How the sets work

- **52 positions per drum, flap 0 = blank = home.**
- **Time only moves forward, and so do the drums.** Every drum repeats its cycle from flap 1 so the next
  value is one flap ahead: minute units `0`–`9` five times, minute tens `0`–`5` eight times, hours
  `00`–`23` twice, weekdays seven times, months four times.
- **The seams.** After its last repeat each drum turns past its open slots and the blank to the first
  repeat, so one step in each round is longer:

  | Drum | Seam turn | How often |
  |---|---|---|
  | Minute units | 3 flaps | every 50 minutes |
  | Minute tens | 5 flaps | every 8 hours |
  | Hour | 5 flaps | every 2 days |
  | Weekday | 4 flaps | every 49 days |
  | Month | 5 flaps | every 4 years |

- **The date** prints `1`–`31` once, so its wrap to `1` turns 22–25 flaps (from `31` … `28`), at
  midnight once a month.
- **24-hour clock.** A 12-hour build would print `1`–`12` four times on the hour drum and add an AM/PM
  module.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Day | Month | Date | Hour | Minute tens | Minute units |
|---|---|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | MON | JAN | 1 | 00 | 0 | 0 |
| 2 | TUE | FEB | 2 | 01 | 1 | 1 |
| 3 | WED | MAR | 3 | 02 | 2 | 2 |
| 4 | THU | APR | 4 | 03 | 3 | 3 |
| 5 | FRI | MAY | 5 | 04 | 4 | 4 |
| 6 | SAT | JUN | 6 | 05 | 5 | 5 |
| 7 | SUN | JUL | 7 | 06 | 0 | 6 |
| 8 | MON | AUG | 8 | 07 | 1 | 7 |
| 9 | TUE | SEP | 9 | 08 | 2 | 8 |
| 10 | WED | OCT | 10 | 09 | 3 | 9 |
| 11 | THU | NOV | 11 | 10 | 4 | 0 |
| 12 | FRI | DEC | 12 | 11 | 5 | 1 |
| 13 | SAT | JAN | 13 | 12 | 0 | 2 |
| 14 | SUN | FEB | 14 | 13 | 1 | 3 |
| 15 | MON | MAR | 15 | 14 | 2 | 4 |
| 16 | TUE | APR | 16 | 15 | 3 | 5 |
| 17 | WED | MAY | 17 | 16 | 4 | 6 |
| 18 | THU | JUN | 18 | 17 | 5 | 7 |
| 19 | FRI | JUL | 19 | 18 | 0 | 8 |
| 20 | SAT | AUG | 20 | 19 | 1 | 9 |
| 21 | SUN | SEP | 21 | 20 | 2 | 0 |
| 22 | MON | OCT | 22 | 21 | 3 | 1 |
| 23 | TUE | NOV | 23 | 22 | 4 | 2 |
| 24 | WED | DEC | 24 | 23 | 5 | 3 |
| 25 | THU | JAN | 25 | 00 | 0 | 4 |
| 26 | FRI | FEB | 26 | 01 | 1 | 5 |
| 27 | SAT | MAR | 27 | 02 | 2 | 6 |
| 28 | SUN | APR | 28 | 03 | 3 | 7 |
| 29 | MON | MAY | 29 | 04 | 4 | 8 |
| 30 | TUE | JUN | 30 | 05 | 5 | 9 |
| 31 | WED | JUL | 31 | 06 | 0 | 0 |
| 32 | THU | AUG | open | 07 | 1 | 1 |
| 33 | FRI | SEP | open | 08 | 2 | 2 |
| 34 | SAT | OCT | open | 09 | 3 | 3 |
| 35 | SUN | NOV | open | 10 | 4 | 4 |
| 36 | MON | DEC | open | 11 | 5 | 5 |
| 37 | TUE | JAN | open | 12 | 0 | 6 |
| 38 | WED | FEB | open | 13 | 1 | 7 |
| 39 | THU | MAR | open | 14 | 2 | 8 |
| 40 | FRI | APR | open | 15 | 3 | 9 |
| 41 | SAT | MAY | open | 16 | 4 | 0 |
| 42 | SUN | JUN | open | 17 | 5 | 1 |
| 43 | MON | JUL | open | 18 | 0 | 2 |
| 44 | TUE | AUG | open | 19 | 1 | 3 |
| 45 | WED | SEP | open | 20 | 2 | 4 |
| 46 | THU | OCT | open | 21 | 3 | 5 |
| 47 | FRI | NOV | open | 22 | 4 | 6 |
| 48 | SAT | DEC | open | 23 | 5 | 7 |
| 49 | SUN | open | open | open | open | 8 |
| 50 | open | open | open | open | open | 9 |
| 51 | open | open | open | open | open | open |
