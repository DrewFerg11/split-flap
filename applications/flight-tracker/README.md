# Overhead flight tracker

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/flight-tracker/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

A small field guide to the sky. Two rows: an aircraft card on a 200 mm module (a plan-view silhouette
of its shape and its type code, `B738`), then the operator on a **132 mm** module (`DELTA`) and where to
look on a **66 mm** module (`NE`). When something passes over, the card changes; as it crosses the sky,
only the direction turns, usually one flap per step.

**132 mm and 66 mm are proposed module widths**, not yet built; the demo uses the 200 mm module's
proportions scaled down. The 200 mm module exists.

- **25 aircraft cards:** 23 types grouped by shape (narrowbody, widebody, four-engine, regional jet,
  turboprop, business jet, light aircraft and helicopter), plus `UNKNOWN` and `CLEAR SKY`. The
  silhouettes are generic shapes drawn for this project.
- **28 operators:** 21 airlines and cargo carriers as plain text, plus `PRIVATE`, `MILITARY`, `MEDICAL`,
  `POLICE`, `NEWS`, `FLIGHT SCHOOL` and `UNKNOWN`. No logos; a regional pack swaps the list.
- **Eight compass points**, six times round, so a passing aircraft steps one flap at a time; every 48th
  step turns 5 flaps, past the open slots and the blank.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py).

## Data

Not chosen. Aircraft positions come from a local ADS-B receiver or an online flight-data service; the
controller picks the aircraft nearest overhead within a set view, maps its type to a card and its
operator to a name, and works out the direction from the builder's location. Types or operators not on
the drums show as `UNKNOWN`. Sightings would be held for a minimum time so the board isn't turning
constantly.
