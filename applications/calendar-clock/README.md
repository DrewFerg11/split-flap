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
months four times. Most minutes turn one drum one flap, and the top of the hour turns three. Once per
round each drum turns further, past its open slots and the blank: the minute units 3 flaps every 50
minutes, the tens 5 flaps every 8 hours, the hour 5 flaps every 2 days, the weekday 4 flaps every 49
days, the month 5 flaps every 4 years. The date drum prints `1`–`31` once, so the end of a month turns
it 22–25 flaps, at midnight. The flap plan has the table.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py).

## Notes

- **24-hour clock.** A 12-hour build would print `1`–`12` four times on the hour drum and add an AM/PM
  module.
- **Time source:** network time, or a clock module for an offline build.
- **Sound:** a step every minute; the minute units drum is the one you hear.
