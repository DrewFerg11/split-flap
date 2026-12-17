# Drawing prompts

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/drawing-prompts/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

Two 200 mm modules stacked: a subject on top (`A HOUSE THAT WALKS`) and a constraint below
(`ONLY THREE SHAPES`). Each has its own button, so a person can keep the subject and change the rule, or
keep the rule and change the subject, then draw for ten minutes. It sits beside the drawing it caused.

- 24 subjects and 24 constraints, written for this project: things to draw and ways to draw them, so
  all 576 pairs are usable prompts.
- 21 open slots on each drum for a builder's own: a class's topics, a sketch club's themes.
- A warm-up can keep one subject through several constraints (two minutes, then stamp sized, then from
  memory).

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py).

## Control

Two buttons (NEW SUBJECT, NEW RULE) and a controller that picks the next prompt. No data feed. The drums
only turn forward, so a random pick further back turns most of the way round, which makes a good reveal.
