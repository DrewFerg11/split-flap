# IndyCar

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/indycar/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it shows

A header row plus 11 position rows, each a 200 mm name module and two 33 mm digit modules. It's the same
hardware as the project's league displays; only the flaps differ. The row number is the position, then
the driver's surname and the car number.

| Mode | Layout |
|---|---|
| Running order | The top 11 with car numbers, laps to go in the header (to 199 on the two digits). |
| Passing | Four laps of passes, with the flaps each lap turns. |
| Pit stops | Cars in the pits show the pit symbol and their stop count, then rejoin further back. |
| Movers | Places gained or lost since the start (`↑ 3`, `↓ 1`, `−`) in place of the car numbers. |
| Indy 500 field | The starting grid and the full running order, three pages of 11. |
| Flags | Green, caution (a yellow header), red (the whole board), and the finish: white flag, a checker of white flaps, the winner with the trophy. |

**11 rows** because the Indianapolis 500 starts 33 cars in eleven rows of three, so the grid or the
running order is exactly three pages. A regular race has fewer cars and pages the same way.

**Passes are expensive.** When one car passes another, both rows change. The drums only turn forward,
so the two name modules turn once round the drum between them, 52 flaps, whichever name is ahead on the
drum. The car-number digits are printed twice round their drum to halve their turns.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). Three drums: 44 driver surnames,
digits (shared by the header and body), and the header words. The driver names in the plan and the demo
are invented placeholders, to be replaced with a season's entry list before printing.
