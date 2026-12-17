# Moon phase

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/moon-phase/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

Two rows, each four modules. The top row is a 33 mm moon picture, the phase name on a 200 mm module and
the percentage lit on two 33 mm digits (`FIRST QUARTER 50`). The bottom row is an arrow, `RISES` or
`SETS`, and the local time (`↑ RISES 9:15`). Special evenings get `SUPERMOON`, `ECLIPSE TONIGHT` or
`UP ALL NIGHT`.

**The moon only moves forward, and so do the drums.** The eight pictures and the eight names each repeat
six times round their drums, so each new phase is the next flap on both: a lunar month is eight single
steps, and the board changes about twice a week. Every 48th change (about every six months) the two
drums turn 5 flaps instead, past their three spare slots and the blank. The bottom row's drum repeats
`NOT UP TONIGHT`, `SETS`, `RISES` in the order a month brings them, with a 17-flap seam turn once a
year.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). The pictures are drawn for the
northern hemisphere; a southern-hemisphere build mirrors them.

## Data

No feed needed: phase, illumination and rise and set times are calculations from the date and the
builder's location. The controller needs the time (network time, or a clock module offline) and a
saved location.

## Notes

- **Geometry, not weather.** `RISES 9:15` doesn't promise a clear sky or an open view.
- **Times** are on a 12-hour clock in quarter hours.
