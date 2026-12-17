# Departures board

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/departures/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

Six rows, one departure each: the time on three 33 mm modules (hour, minute tens, minute units), the
destination on a 200 mm module, the platform on a 33 mm module and the status on a **132 mm** module
(`ON TIME`, `10 MIN LATE`, `BOARDING`, `DEPARTED`, `CANCELLED`). A fixed label strip over the board
names the columns, and a fixed colon sits between hour and minutes. 42 modules in all.

**132 mm is a proposed module width**, not yet built; the demo uses the 200 mm module's proportions
scaled to 132 mm. The 33 mm and 200 mm modules exist. Every station name in the demo is invented.

## What the demo shows

- **Rolling up.** When the top train leaves, every row moves up one and a new departure fills the
  bottom, so the whole board turns at once. The demo counts the flaps for two departures and compares
  them with **fixed rows**, where each train keeps its row: far fewer flaps, but the board is no longer
  in time order.
- **Status in drum order.** The status drum is printed in the order a train goes through it, with the
  delays increasing (`5 MIN LATE` to `60 MIN LATE`), so a growing delay or a departure never needs to
  turn past the blank: each step of a growing delay is one flap.
- **Platform changes:** the platform drum prints `1`–`12` four times round, so a change is a short turn.
- **Last trains:** rows with nothing left to show turn home to blank, and the top row ends on
  `NO MORE TRAINS`.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). The destination drum has 24
invented stations and open slots for a real line's stops.

## Notes

- **Data:** a transit agency's departure feed for one station or stop. Most publish scheduled times and
  real-time delays.
- **Bus stops:** the same layout works with the platform module showing a stop or bay.
- **24-hour clock**, as on most departure boards.
