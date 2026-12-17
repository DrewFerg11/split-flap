# NASCAR

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/nascar/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it shows

A header row plus 10 position rows, each a 200 mm name module and two 33 mm digit modules. It's the same
hardware as the project's league displays; only the flaps differ. The row number is the position, then
the driver's surname and the car number.

| Mode | Layout |
|---|---|
| Running order | The top ten with car numbers, laps to go in the header (to 199 on the two digits). |
| Passing | Four laps of passes, with the flaps each lap turns. |
| End of stage | The top ten with their stage points, 10 down to 1, in place of the car numbers. |
| Pit road | Cars on pit road show the pit symbol and their stop count, then rejoin further back. |
| Movers | Places gained or lost since the start in place of the car numbers. |
| Field | The whole field, four pages of 10, and a one-off entry who isn't on the drum. |
| Flags | Green, caution, red, the finish, and an overtime finish. |

**10 rows** because stage points go to the top ten, so the board is exactly the scoring places. A field
of about 40 cars is four pages.

**44 names.** The driver drum holds the regular field and a few part-time entries. An entry who isn't
printed shows a blank name module with their car number.

**Passes are expensive.** When one car passes another, both rows change, and the two name modules turn
once round the drum between them (52 flaps). The car-number digits are printed twice round their drum to
halve their turns. Season points pass 199 and don't fit the two digit modules; stage points do.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). Three drums: 44 driver surnames,
digits (shared by the header and body), and the header words. The driver names in the plan and the demo
are invented placeholders, to be replaced with a season's entry list before printing.
