# Weather

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/weather/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

Four rows. The top row is now: a 33 mm icon, the condition on a 200 mm module (`PARTLY CLOUDY`,
`THUNDERSTORMS`, `STORM WARNING`) and the temperature on two 33 mm modules. Below it, three forecast
rows, today and the next two days: the day on a **66 mm** module, a 33 mm icon, and the high and low on
two 33 mm modules each. 22 modules in all.

**66 mm is a proposed module width**, not yet built; the demo uses the 200 mm module's proportions
scaled to 66 mm. The 33 mm and 200 mm modules exist. Temperatures are in °F, from -29 to 109; a fixed
degree mark can sit after each units module.

## What the demo shows

- **Rising and falling temperatures.** The units drum prints `0`–`9` five times round, so a rising
  temperature turns it one flap a degree, but a falling one turns it forward most of the way round. Over
  a day the demo counts both: the evening's fall of 17 degrees turns the units module more than twice
  as far as the morning's rise of 24. A drop of d degrees is a turn of 10 − d flaps.
- **Midnight:** the forecast moves up a row. The day drum prints `TODAY` and then the weekdays seven
  times round, so each day module steps one flap.
- **Warnings:** the icon and condition turn orange, then name the warning.
- **Below zero and above 100:** the tens module shows `-`, `-1`, `-2`, or a squeezed `10`.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). Icons are plain drawings.

## Notes

- **Data:** any weather service with current conditions and a daily forecast; each condition code maps to
  one icon and one phrase.
- **Celsius:** the same drums work; only the range changes.
