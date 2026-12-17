# Room status sign

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/room-sign/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

One row by a door: a 33 mm icon module, a 200 mm phrase module and two 33 mm digit modules. A state
turns the icon and the phrase together, `KNOCK FIRST` with a raised hand or `ON A CALL` with a phone;
the digits add a time when the phrase needs one (`BACK AT 2:30`). The whole row can turn green or red
to read as free or busy from down a corridor.

| Group | States |
|---|---|
| Working | `COME IN`, `KNOCK FIRST`, `ON A CALL`, `RECORDING`, `IN A MEETING`, `FOCUS TIME`, `DO NOT DISTURB` |
| Away | `BACK AT` + time, `BACK SOON`, `ON A BREAK`, `AT LUNCH`, `OUT TODAY`, `WORKING FROM HOME` |
| At home | `ASLEEP`, `QUIET PLEASE`, `DEEP IN GLUE`, `WELCOME` |

28 phrase slots are open for a builder's own states.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py).

## Control

Not built. A state needs no data feed: buttons, a rotary selector, or a calendar's busy status can
choose it. It is a sign, not a lock: it tells visitors what to do, nothing more.

## Notes

- **Sound.** A change makes a few seconds of flap noise; set `ON A CALL` or `RECORDING` before the call
  starts.
- **Forward only.** The drums turn one way, so going back to an earlier state turns most of the way round.
