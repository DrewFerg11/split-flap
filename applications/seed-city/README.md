# Seed City

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/seed-city/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

A one-module sculpture: a single 200 mm module with an illustrated drum and a GROW button. Each press
turns to the next scene: a seed sprouts, grows roots and a stem with stairs, becomes a tree with windows,
a tree house, a roof garden, towers on the branches and a whole tree city; then the city sheds its
leaves and a new seed falls. The drum only turns forward, and so does the story.

- **Twelve scenes**, printed four times round the drum, so the next scene is one flap away; every 48th
  press turns 5 flaps instead, past the three open slots and the blank, back to the first cycle.
- **Slow mode:** left alone, it could grow one scene a day, so the city rises and falls over twelve days.
- **Packs:** an underwater city or a migrating island would be new drums for the same module.

## Flap set

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). The demo's line drawings stand
in for the final artwork, which is drawn at flap size and split on the hinge line: each flap carries the
top half of its scene and the bottom half of the next.

## Build

One module, one button, no network. The artwork, and how it reads across the hinge split, is the main
work; a paper test of the twelve scenes comes before printing flaps.
