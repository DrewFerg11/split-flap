# Golf flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the golf leaderboard. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/golf/); nothing is printed yet.

The board is a header row plus 10 rows. Each row is 16 modules of 33 mm: two for the position, ten
characters for the surname, two for the score to par and two for the hole (thru). Every module carries
one of two drums.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project.
- **Why characters, not a name drum.** A 200 mm name module holds 44 names, and a tournament field is
  about 150 players, different every week. Spelling surnames on ten character modules shows anyone,
  at the cost of 10 modules per row instead of one, and longer turns: a new name changes most of its ten
  characters. Surnames longer than ten characters are cut; the controller would abbreviate them.
- **Character (39 text flaps):** `A`–`Z`, `0`–`9` and `' - .`, for surnames and the header words
  (`ROUND 3`, `PLAYOFF`). Colours at 46–51.
- **Digit:** `−` `+` `E` (even par) `T` (tied) `F` (finished), `0`–`9`, squeezed `10`–`19`, and squeezed
  `−1` `−2` `−3` `+1` `T1` for the left module: a score to par runs from `−3` `9` (−39) to `+1` `9`
  (+19), a position from `1` to `T1` `9` (T19). Then `↑` `↓`, a flag and a trophy. Colours at 46–51.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Character | Digit |
|---|---|---|
| 0 | blank (home) | blank (home) |
| 1 | A | − |
| 2 | B | + |
| 3 | C | E |
| 4 | D | T |
| 5 | E | F |
| 6 | F | 0 |
| 7 | G | 1 |
| 8 | H | 2 |
| 9 | I | 3 |
| 10 | J | 4 |
| 11 | K | 5 |
| 12 | L | 6 |
| 13 | M | 7 |
| 14 | N | 8 |
| 15 | O | 9 |
| 16 | P | 10 |
| 17 | Q | 11 |
| 18 | R | 12 |
| 19 | S | 13 |
| 20 | T | 14 |
| 21 | U | 15 |
| 22 | V | 16 |
| 23 | W | 17 |
| 24 | X | 18 |
| 25 | Y | 19 |
| 26 | Z | −1 |
| 27 | 0 | −2 |
| 28 | 1 | −3 |
| 29 | 2 | +1 |
| 30 | 3 | T1 |
| 31 | 4 | ↑ |
| 32 | 5 | ↓ |
| 33 | 6 | flag |
| 34 | 7 | trophy |
| 35 | 8 | open |
| 36 | 9 | open |
| 37 | ' | open |
| 38 | - | open |
| 39 | . | open |
| 40 | open | open |
| 41 | open | open |
| 42 | open | open |
| 43 | open | open |
| 44 | open | open |
| 45 | open | open |
| 46 | yellow | yellow |
| 47 | blue | blue |
| 48 | orange | orange |
| 49 | green | green |
| 50 | red | red |
| 51 | white | white |

## Notes

- **10 rows**, the leaders and the first ties below them; a longer leaderboard pages.
- **Score to par, not strokes.** Rounds of 60–80 would fit, but the leaderboard reads in relation to par.
- **No red numbers.** Under-par scores are often shown in red; these flaps print one colour. A builder
  could print red `−` and digit flaps in the open slots.
