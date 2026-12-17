# Calendar clock

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/calendar-clock/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

Two rows. The top row is the weekday, month and date, each on a **66 mm** module (`MON NOV 9`). The
bottom row is the time: the hour on a 66 mm module, a fixed colon insert, then the minutes on two 33 mm
modules (`19:42`). Six modules in all.

**66 mm is a proposed module width**, not yet built; the demo uses the 200 mm module's proportions
scaled to 66 mm. The 33 mm modules exist.

**Time only moves forward, and so do the drums.** Every drum repeats its cycle so the next value is one
flap ahead: minute units five times round, minute tens eight times, hours twice, weekdays seven times,
months four times. Each minute turns one drum one flap (three at the top of the hour). The date drum
prints `1`–`31` once, so the end of a shorter month is its one long move, at midnight.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py).

## Notes

- **24-hour clock.** A 12-hour build would print `1`–`12` four times on the hour drum and add an AM/PM
  module.
- **Time source:** network time, or a clock module for an offline build.
- **Sound:** a step every minute; the minute units drum is the one you hear.
