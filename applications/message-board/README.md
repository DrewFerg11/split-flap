# Message board

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/message-board/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

A general-purpose board: three rows of fifteen 33 mm modules, 45 in all, each showing one character.
A note on the fridge, a countdown, a quote, the weather, a meeting room: anything that fits three
rows of fifteen. Words wrap onto the next row and are kept whole, and each line is centred, so most
messages fill fewer than all 45 modules.

The demo lets you **type your own message** and watch it settle, flags characters the drum doesn't
have (those modules stay on their last flap), and shows:

- **a travel heat map**: each module turns to a colour for how far it went from home, so you can see
  which letters hold the board up;
- **reveal styles**: the same message turned to column by column, from the centre out, or scattered;
- **colour and pictures**: a colour wave, a sunrise, a fifteen-by-three heart, and scrolling text
  (and why a split-flap board scrolls slowly).

## Flap set

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). One drum for every module: blank,
`A`–`Z`, `0`–`9`, nine marks and the six colours.

**Drum order:** a module turns forward from its old character to its new one, which averages about half
a turn whatever order the letters are printed in, so changing messages costs about the same on any
drum. Order matters from home: a drum with the common letters just after the blank shows a fresh
message with about a fifth less turning. The demo's note has the numbers for its sample messages.

## Control

Not built. Messages could come from a web page on the controller, a phone, a calendar or a home
automation system; the board itself only needs the 45 characters.
