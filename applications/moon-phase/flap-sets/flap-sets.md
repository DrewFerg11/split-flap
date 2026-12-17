# Moon phase flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the moon phase board. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/moon-phase/); nothing is printed yet.

Two rows of four modules. The top row is a 33 mm moon picture, the phase name on a 200 mm module and the
percentage lit on two 33 mm digits. The bottom row is an arrow, the rise or set word on a 200 mm module,
and the time.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project.
- **The moon only moves forward**, and so do the drums: the eight phase pictures and the eight phase
  names each repeat six times round their drums (flaps 1–48), so each new phase is the next flap. The
  exception is the seam: after the sixth cycle the drum turns past the three spare slots and the blank to
  the first cycle, **5 flaps once every 48 phase changes** (about every six lunar months).
- **Event** (the bottom row's 200 mm module): `NOT UP TONIGHT`, `SETS`, `RISES` repeated twelve times, the
  order a month brings them (new moon; waxing evenings, when the moon sets; full and waning evenings,
  when it rises), so a month is three single steps. After twelve months the seam turn is **17 flaps**
  (past the specials, the six open slots, the colours and the blank). Then `UP ALL NIGHT`, `SUPERMOON` and
  `ECLIPSE TONIGHT`, six open slots (40–45), and the colour flaps; a special evening turns to its phrase and back.
- **Digits:** `0`–`9`, `10`, `11`, `12`: the percentage lit on the pair (`10` + `0` for 100), and the
  hour on the left with `:00 :15 :30 :45` on the right. `↑` and `↓` start the bottom row.
- **Pictures** are drawn for the northern hemisphere (the waxing moon lit on the right); a
  southern-hemisphere build mirrors them.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Moon | Phase | Event | Digit |
|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | moon new | NEW MOON | NOT UP TONIGHT | 0 |
| 2 | moon waxing crescent | WAXING CRESCENT | SETS | 1 |
| 3 | moon first quarter | FIRST QUARTER | RISES | 2 |
| 4 | moon waxing gibbous | WAXING GIBBOUS | NOT UP TONIGHT | 3 |
| 5 | moon full | FULL MOON | SETS | 4 |
| 6 | moon waning gibbous | WANING GIBBOUS | RISES | 5 |
| 7 | moon last quarter | LAST QUARTER | NOT UP TONIGHT | 6 |
| 8 | moon waning crescent | WANING CRESCENT | SETS | 7 |
| 9 | moon new | NEW MOON | RISES | 8 |
| 10 | moon waxing crescent | WAXING CRESCENT | NOT UP TONIGHT | 9 |
| 11 | moon first quarter | FIRST QUARTER | SETS | 10 |
| 12 | moon waxing gibbous | WAXING GIBBOUS | RISES | 11 |
| 13 | moon full | FULL MOON | NOT UP TONIGHT | 12 |
| 14 | moon waning gibbous | WANING GIBBOUS | SETS | :00 |
| 15 | moon last quarter | LAST QUARTER | RISES | :15 |
| 16 | moon waning crescent | WANING CRESCENT | NOT UP TONIGHT | :30 |
| 17 | moon new | NEW MOON | SETS | :45 |
| 18 | moon waxing crescent | WAXING CRESCENT | RISES | ↑ |
| 19 | moon first quarter | FIRST QUARTER | NOT UP TONIGHT | ↓ |
| 20 | moon waxing gibbous | WAXING GIBBOUS | SETS | open |
| 21 | moon full | FULL MOON | RISES | open |
| 22 | moon waning gibbous | WANING GIBBOUS | NOT UP TONIGHT | open |
| 23 | moon last quarter | LAST QUARTER | SETS | open |
| 24 | moon waning crescent | WANING CRESCENT | RISES | open |
| 25 | moon new | NEW MOON | NOT UP TONIGHT | open |
| 26 | moon waxing crescent | WAXING CRESCENT | SETS | open |
| 27 | moon first quarter | FIRST QUARTER | RISES | open |
| 28 | moon waxing gibbous | WAXING GIBBOUS | NOT UP TONIGHT | open |
| 29 | moon full | FULL MOON | SETS | open |
| 30 | moon waning gibbous | WANING GIBBOUS | RISES | open |
| 31 | moon last quarter | LAST QUARTER | NOT UP TONIGHT | open |
| 32 | moon waning crescent | WANING CRESCENT | SETS | open |
| 33 | moon new | NEW MOON | RISES | open |
| 34 | moon waxing crescent | WAXING CRESCENT | NOT UP TONIGHT | open |
| 35 | moon first quarter | FIRST QUARTER | SETS | open |
| 36 | moon waxing gibbous | WAXING GIBBOUS | RISES | open |
| 37 | moon full | FULL MOON | UP ALL NIGHT | open |
| 38 | moon waning gibbous | WANING GIBBOUS | SUPERMOON | open |
| 39 | moon last quarter | LAST QUARTER | ECLIPSE TONIGHT | open |
| 40 | moon waning crescent | WANING CRESCENT | open | open |
| 41 | moon new | NEW MOON | open | open |
| 42 | moon waxing crescent | WAXING CRESCENT | open | open |
| 43 | moon first quarter | FIRST QUARTER | open | open |
| 44 | moon waxing gibbous | WAXING GIBBOUS | open | open |
| 45 | moon full | FULL MOON | open | open |
| 46 | moon waning gibbous | WANING GIBBOUS | yellow | open |
| 47 | moon last quarter | LAST QUARTER | blue | open |
| 48 | moon waning crescent | WANING CRESCENT | orange | open |
| 49 | open | open | green | open |
| 50 | open | open | red | open |
| 51 | open | open | white | open |
