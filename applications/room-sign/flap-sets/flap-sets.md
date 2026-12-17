# Room status sign flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the room status sign. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/room-sign/); nothing is printed yet.

One row of four modules: a 33 mm icon, a 200 mm phrase and two 33 mm digits (hour and minute for
`BACK AT`). A state turns the icon and the phrase together; the digits stay blank unless the phrase
needs a time.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project.
- **Icon and phrase** list their states in the same order, so most changes are a few flaps forward on
  both. The colour flaps (46–51) on both drums let the whole row turn green for free or red for busy.
- **Digits:** three blocks of the hours `1`–`12` and minutes `:00 :15 :30 :45`, so a time is never more
  than about a third of a turn away. The hour goes on the left module, the minutes on the right.
- **Open slots** are for a builder's own states; the phrase drum has 28.
- **Icons** are plain drawings: check, hand, phone, microphone, people, headphones, clock, coffee cup,
  sun, house, moon and star.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Icon | Phrase | Digit |
|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) |
| 1 | check | COME IN | 1 |
| 2 | hand | KNOCK FIRST | 2 |
| 3 | phone | ON A CALL | 3 |
| 4 | mic | RECORDING | 4 |
| 5 | people | IN A MEETING | 5 |
| 6 | headphones | FOCUS TIME | 6 |
| 7 | clock | DO NOT DISTURB | 7 |
| 8 | coffee | BACK AT | 8 |
| 9 | sun | BACK SOON | 9 |
| 10 | house | ON A BREAK | 10 |
| 11 | moon | AT LUNCH | 11 |
| 12 | star | OUT TODAY | 12 |
| 13 | open | WORKING FROM HOME | :00 |
| 14 | open | ASLEEP | :15 |
| 15 | open | QUIET PLEASE | :30 |
| 16 | open | DEEP IN GLUE | :45 |
| 17 | open | WELCOME | 1 |
| 18 | open | open | 2 |
| 19 | open | open | 3 |
| 20 | open | open | 4 |
| 21 | open | open | 5 |
| 22 | open | open | 6 |
| 23 | open | open | 7 |
| 24 | open | open | 8 |
| 25 | open | open | 9 |
| 26 | open | open | 10 |
| 27 | open | open | 11 |
| 28 | open | open | 12 |
| 29 | open | open | :00 |
| 30 | open | open | :15 |
| 31 | open | open | :30 |
| 32 | open | open | :45 |
| 33 | open | open | 1 |
| 34 | open | open | 2 |
| 35 | open | open | 3 |
| 36 | open | open | 4 |
| 37 | open | open | 5 |
| 38 | open | open | 6 |
| 39 | open | open | 7 |
| 40 | open | open | 8 |
| 41 | open | open | 9 |
| 42 | open | open | 10 |
| 43 | open | open | 11 |
| 44 | open | open | 12 |
| 45 | open | open | :00 |
| 46 | yellow | yellow | :15 |
| 47 | blue | blue | :30 |
| 48 | orange | orange | :45 |
| 49 | green | green | open |
| 50 | red | red | open |
| 51 | white | white | open |
