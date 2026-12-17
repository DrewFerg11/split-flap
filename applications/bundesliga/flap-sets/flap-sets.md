# Bundesliga flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the Bundesliga display. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/bundesliga/); nothing is printed yet.

The board is a header row plus 18 club rows, each a 200 mm name module and two 33 mm digit modules: the
same hardware and layout as the project's Premier League display, so only the flaps differ. Club names are
plain text for the 2025–26 season; promotion and relegation change them every summer, so check them before
printing. No club crests or league logos are printed.

## How the sets work

- **The same layout as the Premier League sets.** Flap 0 is the blank (home) and 46–51 the six colours on
  every drum, so the same colour patterns and zone flashes work; 45 is the divider on every drum except
  the header digit, where 45 is open (its open slots are 39–45).
- **Main name (41 of 44 text flaps):** the 18 clubs alphabetically, `OPPONENT` for clubs outside the league,
  the match states (`KICK OFF` … `RED CARD`), the days, and `EUROPA LEAGUE` / `CONFERENCE LEAGUE` rows. 3 open.
- **Header name:** `BUNDESLIGA`, `MATCHDAY`, the stat labels, the DFB-Pokal (with QF, SF and final), the
  `SUPERCUP`, the three European competitions' rounds, `INTERNATIONAL BREAK` and `SEASON STARTS IN`, and `RELEGATION PLAY-OFF`.
  5 open.
- **Digits:** the Premier League digit set (numbers −59 … 199, kick-off hours `10`–`23` and minutes, arrows,
  `?`, boot, ball, goal net, trophy and star), with the league-logo slot left open.
- **Header digits:** the Premier League header digit set (three blocks of `0`–`9`, `R`, `L`).

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Name | Header name | Digit | Header digit |
|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | AUGSBURG | BUNDESLIGA | −5 | 0 |
| 2 | BAYERN MUNICH | MATCHDAY | −4 | 1 |
| 3 | DORTMUND | LIVE | −3 | 2 |
| 4 | FRANKFURT | RESULTS | −2 | 3 |
| 5 | FREIBURG | FIXTURES | −1 | 4 |
| 6 | HAMBURG | POINTS | − | 5 |
| 7 | HEIDENHEIM | GOAL DIFFERENCE | 0 | 6 |
| 8 | HOFFENHEIM | GOALS FOR | 1 | 7 |
| 9 | KÖLN | GOALS AGAINST | 2 | 8 |
| 10 | LEVERKUSEN | PLAYED | 3 | 9 |
| 11 | M'GLADBACH | POSITION | 4 | R |
| 12 | MAINZ | DFB-POKAL | 5 | L |
| 13 | RB LEIPZIG | DFB-POKAL QF | 6 | blank (home) |
| 14 | ST. PAULI | DFB-POKAL SF | 7 | 0 |
| 15 | STUTTGART | DFB-POKAL FINAL | 8 | 1 |
| 16 | UNION BERLIN | SUPERCUP | 9 | 2 |
| 17 | WERDER BREMEN | UCL MATCHDAY | 10 | 3 |
| 18 | WOLFSBURG | UCL PLAY-OFF | 11 | 4 |
| 19 | OPPONENT | UCL LAST 16 | 12 | 5 |
| 20 | KICK OFF | UCL QF | 13 | 6 |
| 21 | 1ST HALF | UCL SF | 14 | 7 |
| 22 | HALF TIME | UCL FINAL | 15 | 8 |
| 23 | 2ND HALF | UEL MATCHDAY | 16 | 9 |
| 24 | EXTRA TIME | UEL PLAY-OFF | 17 | R |
| 25 | PENALTIES | UEL LAST 16 | 18 | L |
| 26 | FULL TIME | UEL QF | 19 | blank (home) |
| 27 | AGGREGATE | UEL SF | 20 | 0 |
| 28 | POSTPONED | UEL FINAL | 21 | 1 |
| 29 | GOAL! | UECL MATCHDAY | 22 | 2 |
| 30 | VAR CHECK | UECL PLAY-OFF | 23 | 3 |
| 31 | NO GOAL | UECL LAST 16 | :00 | 4 |
| 32 | RED CARD | UECL QF | :15 | 5 |
| 33 | MONDAY | UECL SF | :30 | 6 |
| 34 | TUESDAY | UECL FINAL | :45 | 7 |
| 35 | WEDNESDAY | CLUB WORLD CUP | ↑ | 8 |
| 36 | THURSDAY | FRIENDLY | ↓ | 9 |
| 37 | FRIDAY | INTERNATIONAL BREAK | = | R |
| 38 | SATURDAY | SEASON STARTS IN | ? | L |
| 39 | SUNDAY | RELEGATION PLAY-OFF | open | open |
| 40 | EUROPA LEAGUE | open | trophy | open |
| 41 | CONFERENCE LEAGUE | open | boot | open |
| 42 | open | open | ball | open |
| 43 | open | open | goal net | open |
| 44 | open | open | star | open |
| 45 | divider | divider | divider | open |
| 46 | yellow | yellow | yellow | yellow |
| 47 | CL blue | CL blue | CL blue | CL blue |
| 48 | Europa orange | Europa orange | Europa orange | Europa orange |
| 49 | Conference green | Conference green | Conference green | Conference green |
| 50 | red | red | red | red |
| 51 | white | white | white | white |
