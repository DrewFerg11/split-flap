# Flight tracker flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the flight tracker. Status: **planned**,
for the [demo](https://drewferg11.github.io/split-flap/demo/flight-tracker/); nothing is printed yet.

Two rows: a 200 mm aircraft card on top (a silhouette of the aircraft's shape with its type code, such
as `B738`), then the operator on a **132 mm** module and where to look on a **66 mm** module. **132 mm
and 66 mm are proposed module widths**, not yet built; the 200 mm module exists.

## How the sets work

- **52 positions per drum, flap 0 = blank = home.**
- **Aircraft:** 25 cards: 23 aircraft types grouped by shape so neighbouring types share a silhouette
  (narrowbody, widebody, four-engine, regional jet, turboprop, business jet, light aircraft,
  helicopter), plus `UNKNOWN` and `CLEAR SKY`. Each entry is a drawing named by shape and type; the
  silhouettes are drawn for this project. 26 slots open.
- **Operator:** 28 entries: 21 airlines and cargo carriers common overhead, as plain text, plus
  `PRIVATE`, `MILITARY`, `MEDICAL`, `POLICE`, `NEWS`, `FLIGHT SCHOOL` and `UNKNOWN`. No logos. A regional
  pack swaps the list; 23 slots open.
- **Direction:** the eight compass points, six times round (flaps 1–48), so a passing aircraft steps one
  flap at a time (`NE` → `E` → `SE`). The step from the last repeat back to the first turns 5 flaps, past
  the three open slots and the blank, once every 48 steps.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Aircraft | Operator | Direction |
|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) |
| 1 | narrowbody A320 | DELTA | N |
| 2 | narrowbody A321 | UNITED | NE |
| 3 | narrowbody B737 | AMERICAN | E |
| 4 | narrowbody B738 | SOUTHWEST | SE |
| 5 | narrowbody B739 | ALASKA | S |
| 6 | widebody B77W | JETBLUE | SW |
| 7 | widebody B789 | SPIRIT | W |
| 8 | widebody A350 | FRONTIER | NW |
| 9 | widebody A330 | SKYWEST | N |
| 10 | widebody B763 | REPUBLIC | NE |
| 11 | four-engine B744 | ENVOY | E |
| 12 | four-engine B748 | FEDEX | SE |
| 13 | regional jet E175 | UPS | S |
| 14 | regional jet CRJ9 | ATLAS AIR | SW |
| 15 | regional jet CRJ7 | AIR CANADA | W |
| 16 | turboprop DH8D | BRITISH AIRWAYS | NW |
| 17 | turboprop AT76 | LUFTHANSA | N |
| 18 | business jet C680 | AIR FRANCE | NE |
| 19 | business jet GLF5 | KLM | E |
| 20 | light aircraft C172 | EMIRATES | SE |
| 21 | light aircraft PA28 | QATAR | S |
| 22 | helicopter H60 | PRIVATE | SW |
| 23 | helicopter EC35 | MILITARY | W |
| 24 | unknown UNKNOWN | MEDICAL | NW |
| 25 | clear sky CLEAR SKY | POLICE | N |
| 26 | open | NEWS | NE |
| 27 | open | FLIGHT SCHOOL | E |
| 28 | open | UNKNOWN | SE |
| 29 | open | open | S |
| 30 | open | open | SW |
| 31 | open | open | W |
| 32 | open | open | NW |
| 33 | open | open | N |
| 34 | open | open | NE |
| 35 | open | open | E |
| 36 | open | open | SE |
| 37 | open | open | S |
| 38 | open | open | SW |
| 39 | open | open | W |
| 40 | open | open | NW |
| 41 | open | open | N |
| 42 | open | open | NE |
| 43 | open | open | E |
| 44 | open | open | SE |
| 45 | open | open | S |
| 46 | open | open | SW |
| 47 | open | open | W |
| 48 | open | open | NW |
| 49 | open | open | open |
| 50 | open | open | open |
| 51 | open | open | open |
