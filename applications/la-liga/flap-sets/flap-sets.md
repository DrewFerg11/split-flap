# La Liga flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the La Liga display. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/la-liga/); nothing is printed yet.

The board is a header row plus 20 club rows, each a 200 mm name module and two 33 mm digit modules: the
same hardware and layout as the project's Premier League display, so only the flaps differ. Club names are
plain text for the 2025–26 season; promotion and relegation change them every summer, so check them before
printing. No club crests or league logos are printed.

## How the sets work

- **The same layout as the Premier League sets.** Flap 0 is the blank (home) and 46–51 the six colours on
  every drum, so the same colour patterns and zone flashes work; 45 is the divider on every drum except
  the header digit, where 45 is open (its open slots are 39–45).
- **Main name (43 of 44 text flaps):** the 20 clubs alphabetically, `OPPONENT` for clubs outside the league,
  the match states (`KICK OFF` … `RED CARD`), the days, and `EUROPA LEAGUE` / `CONFERENCE LEAGUE` rows. 1 open.
- **Header name:** `LA LIGA`, `MATCHDAY`, the stat labels, the Copa del Rey (with QF, SF and final), the
  `SUPERCOPA`, the three European competitions' rounds, `INTERNATIONAL BREAK` and `SEASON STARTS IN`.
  6 open.
- **Digits:** the Premier League digit set (numbers −59 … 199, kick-off hours `10`–`23` and minutes, arrows,
  `?`, boot, ball, goal net, trophy and star), with the league-logo slot left open.
- **Header digits:** the Premier League header digit set (three blocks of `0`–`9`, `R`, `L`).

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Name | Header name | Digit | Header digit |
|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | ALAVÉS | LA LIGA | −5 | 0 |
| 2 | ATHLETIC CLUB | MATCHDAY | −4 | 1 |
| 3 | ATLÉTICO MADRID | LIVE | −3 | 2 |
| 4 | BARCELONA | RESULTS | −2 | 3 |
| 5 | CELTA VIGO | FIXTURES | −1 | 4 |
| 6 | ELCHE | POINTS | − | 5 |
| 7 | ESPANYOL | GOAL DIFFERENCE | 0 | 6 |
| 8 | GETAFE | GOALS FOR | 1 | 7 |
| 9 | GIRONA | GOALS AGAINST | 2 | 8 |
| 10 | LEVANTE | PLAYED | 3 | 9 |
| 11 | MALLORCA | POSITION | 4 | R |
| 12 | OSASUNA | COPA DEL REY | 5 | L |
| 13 | RAYO VALLECANO | COPA DEL REY QF | 6 | blank (home) |
| 14 | REAL BETIS | COPA DEL REY SF | 7 | 0 |
| 15 | REAL MADRID | COPA DEL REY FINAL | 8 | 1 |
| 16 | REAL OVIEDO | SUPERCOPA | 9 | 2 |
| 17 | REAL SOCIEDAD | UCL MATCHDAY | 10 | 3 |
| 18 | SEVILLA | UCL PLAY-OFF | 11 | 4 |
| 19 | VALENCIA | UCL LAST 16 | 12 | 5 |
| 20 | VILLARREAL | UCL QF | 13 | 6 |
| 21 | OPPONENT | UCL SF | 14 | 7 |
| 22 | KICK OFF | UCL FINAL | 15 | 8 |
| 23 | 1ST HALF | UEL MATCHDAY | 16 | 9 |
| 24 | HALF TIME | UEL PLAY-OFF | 17 | R |
| 25 | 2ND HALF | UEL LAST 16 | 18 | L |
| 26 | EXTRA TIME | UEL QF | 19 | blank (home) |
| 27 | PENALTIES | UEL SF | 20 | 0 |
| 28 | FULL TIME | UEL FINAL | 21 | 1 |
| 29 | AGGREGATE | UECL MATCHDAY | 22 | 2 |
| 30 | POSTPONED | UECL PLAY-OFF | 23 | 3 |
| 31 | GOAL! | UECL LAST 16 | :00 | 4 |
| 32 | VAR CHECK | UECL QF | :15 | 5 |
| 33 | NO GOAL | UECL SF | :30 | 6 |
| 34 | RED CARD | UECL FINAL | :45 | 7 |
| 35 | MONDAY | CLUB WORLD CUP | ↑ | 8 |
| 36 | TUESDAY | FRIENDLY | ↓ | 9 |
| 37 | WEDNESDAY | INTERNATIONAL BREAK | = | R |
| 38 | THURSDAY | SEASON STARTS IN | ? | L |
| 39 | FRIDAY | open | open | open |
| 40 | SATURDAY | open | trophy | open |
| 41 | SUNDAY | open | boot | open |
| 42 | EUROPA LEAGUE | open | ball | open |
| 43 | CONFERENCE LEAGUE | open | goal net | open |
| 44 | open | open | star | open |
| 45 | divider | divider | divider | open |
| 46 | yellow | yellow | yellow | yellow |
| 47 | CL blue | CL blue | CL blue | CL blue |
| 48 | Europa orange | Europa orange | Europa orange | Europa orange |
| 49 | Conference green | Conference green | Conference green | Conference green |
| 50 | red | red | red | red |
| 51 | white | white | white | white |
