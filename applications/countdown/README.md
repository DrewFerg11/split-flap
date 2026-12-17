# Countdown

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/countdown/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

Two rows: a 33 mm icon and the event on a 200 mm module (`SUMMER TRIP`, `BIRTHDAY`, `FOCUS`), then the
count on three 33 mm digit modules and what it counts on a **132 mm** module (`DAYS TO GO`, `MIN LEFT`,
`SEC LEFT`, `DAYS AGO`). Six modules in all. It counts down the days to an event, runs a focus timer, or
counts the days since something.

**132 mm is a proposed module width**, not yet built; the demo uses the 200 mm module's proportions
scaled to 132 mm. The 33 mm and 200 mm modules exist.

## What the demo shows

- **Digits printed counting down.** The digit drum runs `9`–`0`, four times round, so every tick of a
  countdown turns the units module one flap, and `0` → `9` is one flap too.
- **Blank or leading zero.** When a count drops below 10 or 100, a blank leading digit sends that module
  home, most of a turn; a leading zero (`09`) keeps every tick to one flap. The demo shows both for a
  seconds countdown.
- **Counting up costs more:** on this drum each step up turns the units module nine flaps. A count-up
  board would print its digits the other way.
- **The timer's cycle in drum order:** the event drum repeats `FOCUS`, `TIME'S UP`, `SHORT BREAK` and
  `BREAK OVER` three times round, and the icons follow the same order, so a timer only turns forward a
  flap at a time.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). Icons are plain drawings.

## Notes

- **Speed:** a seconds countdown needs each tick to finish well inside a second; one flap a tick is the
  design that allows it.
- **Setting the event:** from a phone or a web page on the controller; the board only needs the event,
  the target time and which unit to count in.
