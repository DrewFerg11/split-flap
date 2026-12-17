# Home Assistant board

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/home-assistant/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

A home status board that reads its states from [Home Assistant](https://www.home-assistant.io/). Four
rows, each a 33 mm icon module, a 200 mm phrase module and two 33 mm digit modules:

| Row | Shows |
|---|---|
| Locks and doors | `ALL LOCKED`, `FRONT UNLOCKED`, `BACK DOOR OPEN`, `GARAGE OPEN`, `WINDOW OPEN` |
| Chores | `WASHER DONE`, `DRYER RUNNING`, `DISHES DONE`, `BINS OUT TONIGHT` |
| Energy | `SOLAR TODAY` with kWh, `BATTERY` with percent |
| Climate | `INSIDE`, `OUTSIDE`, `UPSTAIRS` with °F, `HUMIDITY` with percent |

Alerts (`LEAK DETECTED`, `DOORBELL`, `PARCEL ARRIVED`) and modes (`AWAY MODE`, `GOOD NIGHT`, `ALL GOOD`)
can take any row. All four rows share the same three drums, so any row can show any state.

## What the demo shows

- **Alerts:** a row turns orange for a door left open; the whole board turns red for a leak, then says
  why.
- **Numbers going up and down.** Digits are printed `0`–`9` four times round, so a reading going up turns
  the units module one flap per step, and one going down turns it most of the way round (a drop of one
  turns it nine flaps). The demo counts both for an evening's falling temperature.
- **Quiet modes:** a board that shows only what needs attention, and a night mode where the board holds
  still.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). Icons are plain drawings.

## Data

Home Assistant exposes every entity's state over its REST and WebSocket APIs. The controller would
subscribe to the chosen entities and map each state to a row's icon, phrase and number. Which entities go
on which row is configuration, not firmware.

## Notes

- **Smoothing.** A temperature that jitters between two values would turn the units module back and
  forth the long way round; update on a whole-degree change held for a few minutes.
- **Range:** temperatures from -9 to 99 fit the two digit modules.
