# Countdown flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the countdown board. Status:
**planned**, for the [demo](https://drewferg11.github.io/split-flap/demo/countdown/); nothing is printed
yet.

Two rows: a 33 mm icon and the event on a 200 mm module, then the count on three 33 mm digit modules
and what it counts on a proposed 132 mm module (`DAYS TO GO`, `MIN LEFT`, `SEC LEFT`). It counts down
the days to an event, runs a focus timer, or counts the days since something.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project.
- **Digit** printed counting down: `9`–`0` four times round, open slots, then the six colours. Each
  tick of a countdown turns the units module one flap, and `0` → `9` is one flap too. Counting up on
  this drum costs nine flaps a step.
- **Event:** the focus timer's four phrases (`FOCUS`, `TIME'S UP`, `SHORT BREAK`, `BREAK OVER`) three
  times round, so the timer's cycle only turns forward a flap at a time; then ten events and the six
  colours.
- **Icon:** plain drawings: headphones, bell, coffee, plane, cake, star, ball, heart, house, rocket,
  gift, calendar, then the six colours.
- **Unit** (proposed 132 mm): `DAYS TO GO`, `HOURS TO GO`, `MIN LEFT`, `SEC LEFT`, `DAYS AGO`,
  `TODAY`, then the six colours.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Icon | Event | Digit | Unit |
|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | headphones icon | FOCUS | 9 | DAYS TO GO |
| 2 | bell icon | TIME'S UP | 8 | HOURS TO GO |
| 3 | coffee icon | SHORT BREAK | 7 | MIN LEFT |
| 4 | plane icon | BREAK OVER | 6 | SEC LEFT |
| 5 | cake icon | FOCUS | 5 | DAYS AGO |
| 6 | star icon | TIME'S UP | 4 | TODAY |
| 7 | ball icon | SHORT BREAK | 3 | open |
| 8 | heart icon | BREAK OVER | 2 | open |
| 9 | house icon | FOCUS | 1 | open |
| 10 | rocket icon | TIME'S UP | 0 | open |
| 11 | gift icon | SHORT BREAK | 9 | open |
| 12 | calendar icon | BREAK OVER | 8 | open |
| 13 | open | SUMMER TRIP | 7 | open |
| 14 | open | BIRTHDAY | 6 | open |
| 15 | open | NEW YEAR | 5 | open |
| 16 | open | HAPPY NEW YEAR | 4 | open |
| 17 | open | GAME DAY | 3 | open |
| 18 | open | WEDDING | 2 | open |
| 19 | open | MOVING DAY | 1 | open |
| 20 | open | LAUNCH DAY | 0 | open |
| 21 | open | HOLIDAYS | 9 | open |
| 22 | open | WE MOVED IN | 8 | open |
| 23 | open | open | 7 | open |
| 24 | open | open | 6 | open |
| 25 | open | open | 5 | open |
| 26 | open | open | 4 | open |
| 27 | open | open | 3 | open |
| 28 | open | open | 2 | open |
| 29 | open | open | 1 | open |
| 30 | open | open | 0 | open |
| 31 | open | open | 9 | open |
| 32 | open | open | 8 | open |
| 33 | open | open | 7 | open |
| 34 | open | open | 6 | open |
| 35 | open | open | 5 | open |
| 36 | open | open | 4 | open |
| 37 | open | open | 3 | open |
| 38 | open | open | 2 | open |
| 39 | open | open | 1 | open |
| 40 | open | open | 0 | open |
| 41 | open | open | open | open |
| 42 | open | open | open | open |
| 43 | open | open | open | open |
| 44 | open | open | open | open |
| 45 | open | open | open | open |
| 46 | yellow | yellow | yellow | yellow |
| 47 | blue | blue | blue | blue |
| 48 | orange | orange | orange | orange |
| 49 | green | green | green | green |
| 50 | red | red | red | red |
| 51 | white | white | white | white |
