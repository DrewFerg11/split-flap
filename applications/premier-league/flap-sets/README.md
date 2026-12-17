# Flap sets

What's printed on every flap of every drum for the Premier League display.

| File | What |
|---|---|
| [`flap-sets.md`](flap-sets.md) | **the one place to edit**: the rules, the per-drum lists, and the "All sets side by side" table |
| [`flap-sets.json`](flap-sets.json) | generated from that table: 4 drums × 52 entries, index = firmware flap number (0 = blank = home) |
| [`legend.json`](legend.json) | the colour and symbol words the table uses (`CL blue`, `PL lion`, ...) |

Change `flap-sets.md`, then run [`python tools/flap-sets/build_json.py`](../../../tools/flap-sets/build_json.py)
from the repo root and commit both; `--check` fails if the JSON is out of date. The app firmware (#15) and the
site's [Premier League demo](https://drewferg11.github.io/split-flap/demo/premier-league/) should read
their drum lists from `flap-sets.json`, so the printed flaps, the firmware and the demo can't drift apart.
