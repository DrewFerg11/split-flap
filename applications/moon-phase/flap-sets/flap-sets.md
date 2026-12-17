# Moon phase flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the moon phase board. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/moon-phase/); nothing is printed yet.

Two rows of four modules. The top row is a 33 mm moon picture, the phase name on a 200 mm module and the
percentage lit on two 33 mm digits. The bottom row is an arrow, `RISES` or `SETS`, and the time.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project.
- **The moon only moves forward**, and so do the drums: the eight phase pictures repeat six times round
  the moon drum and the eight phase names four times round the phrase drum, so each new phase is the
  next flap on both. A whole lunar month is eight single steps.
- **Phrase:** after the phase names, `RISES`, `SETS`, `UP ALL NIGHT`, `NOT UP TONIGHT`, `SUPERMOON` and
  `ECLIPSE TONIGHT`, then the colour flaps.
- **Digits:** `0`–`9`, `10`, `11`, `12`: the percentage lit on the pair (`10` + `0` for 100), and the
  hour on the left with `:00 :15 :30 :45` on the right. `↑` and `↓` start the bottom row.
- **Pictures** are drawn for the northern hemisphere (the waxing moon lit on the right); a
  southern-hemisphere build mirrors them.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Moon | Phrase | Digit |
|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) |
| 1 | moon new | NEW MOON | 0 |
| 2 | moon waxing crescent | WAXING CRESCENT | 1 |
| 3 | moon first quarter | FIRST QUARTER | 2 |
| 4 | moon waxing gibbous | WAXING GIBBOUS | 3 |
| 5 | moon full | FULL MOON | 4 |
| 6 | moon waning gibbous | WANING GIBBOUS | 5 |
| 7 | moon last quarter | LAST QUARTER | 6 |
| 8 | moon waning crescent | WANING CRESCENT | 7 |
| 9 | moon new | NEW MOON | 8 |
| 10 | moon waxing crescent | WAXING CRESCENT | 9 |
| 11 | moon first quarter | FIRST QUARTER | 10 |
| 12 | moon waxing gibbous | WAXING GIBBOUS | 11 |
| 13 | moon full | FULL MOON | 12 |
| 14 | moon waning gibbous | WANING GIBBOUS | :00 |
| 15 | moon last quarter | LAST QUARTER | :15 |
| 16 | moon waning crescent | WANING CRESCENT | :30 |
| 17 | moon new | NEW MOON | :45 |
| 18 | moon waxing crescent | WAXING CRESCENT | ↑ |
| 19 | moon first quarter | FIRST QUARTER | ↓ |
| 20 | moon waxing gibbous | WAXING GIBBOUS | open |
| 21 | moon full | FULL MOON | open |
| 22 | moon waning gibbous | WANING GIBBOUS | open |
| 23 | moon last quarter | LAST QUARTER | open |
| 24 | moon waning crescent | WANING CRESCENT | open |
| 25 | moon new | NEW MOON | open |
| 26 | moon waxing crescent | WAXING CRESCENT | open |
| 27 | moon first quarter | FIRST QUARTER | open |
| 28 | moon waxing gibbous | WAXING GIBBOUS | open |
| 29 | moon full | FULL MOON | open |
| 30 | moon waning gibbous | WANING GIBBOUS | open |
| 31 | moon last quarter | LAST QUARTER | open |
| 32 | moon waning crescent | WANING CRESCENT | open |
| 33 | moon new | RISES | open |
| 34 | moon waxing crescent | SETS | open |
| 35 | moon first quarter | UP ALL NIGHT | open |
| 36 | moon waxing gibbous | NOT UP TONIGHT | open |
| 37 | moon full | SUPERMOON | open |
| 38 | moon waning gibbous | ECLIPSE TONIGHT | open |
| 39 | moon last quarter | open | open |
| 40 | moon waning crescent | open | open |
| 41 | moon new | open | open |
| 42 | moon waxing crescent | open | open |
| 43 | moon first quarter | open | open |
| 44 | moon waxing gibbous | open | open |
| 45 | moon full | open | open |
| 46 | moon waning gibbous | yellow | open |
| 47 | moon last quarter | blue | open |
| 48 | moon waning crescent | orange | open |
| 49 | open | green | open |
| 50 | open | red | open |
| 51 | open | white | open |
