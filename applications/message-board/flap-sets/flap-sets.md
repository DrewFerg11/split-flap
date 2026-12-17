# Message board flap set (52-flap modules)

**This file is the one place for what goes on each flap** of the message board. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/message-board/); nothing is printed yet.

Three rows of fifteen 33 mm modules, 45 in all, each showing one character. Every module carries the
same drum.

## How the set works

- **52 positions, flap 0 = blank = home**, as on every drum in this project.
- **Characters:** `A`–`Z`, `0`–`9`, and nine marks: `. , ! ? ' - : / &`. Lower-case input is shown in
  capitals; anything else isn't on the drum.
- **Colours** at 46–51, as on the other sets, so the board can make simple pixel pictures and colour
  patterns, three rows by fifteen.
- **Order:** alphabetical, then digits, then marks. A message's settling time depends on this order:
  a module turns forward from its current letter to the next, so letters far apart on the drum take
  longest. The demo compares this order with one sorted by how often letters appear in English.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Character |
|---|---|
| 0 | blank (home) |
| 1 | A |
| 2 | B |
| 3 | C |
| 4 | D |
| 5 | E |
| 6 | F |
| 7 | G |
| 8 | H |
| 9 | I |
| 10 | J |
| 11 | K |
| 12 | L |
| 13 | M |
| 14 | N |
| 15 | O |
| 16 | P |
| 17 | Q |
| 18 | R |
| 19 | S |
| 20 | T |
| 21 | U |
| 22 | V |
| 23 | W |
| 24 | X |
| 25 | Y |
| 26 | Z |
| 27 | 0 |
| 28 | 1 |
| 29 | 2 |
| 30 | 3 |
| 31 | 4 |
| 32 | 5 |
| 33 | 6 |
| 34 | 7 |
| 35 | 8 |
| 36 | 9 |
| 37 | . |
| 38 | , |
| 39 | ! |
| 40 | ? |
| 41 | ' |
| 42 | - |
| 43 | : |
| 44 | / |
| 45 | & |
| 46 | yellow |
| 47 | blue |
| 48 | orange |
| 49 | green |
| 50 | red |
| 51 | white |
