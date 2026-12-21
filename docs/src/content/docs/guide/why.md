---
title: Why this design
description: What this split-flap design is good at, what it costs you, and who it suits.
---

Every split-flap display uses the same mechanism: a drum of flaps, a motor, and a way to find the
start. What makes one design different is everything around that. Here is what this one chose, what
you get for it, and what it costs.

## What you get

### Modules in different widths

Modules aren't all one size. A **33 mm** module shows a digit or a letter; a **200 mm** module shows a
whole name, a word or a crest across a single drum, with sizes in between on the way. They share the
same motor, board and bus, so you can mix them in one display: a column of positions, a column of
team names, a column of scores. Lay out a board the way your information looks, not the way a grid of
identical characters forces it.

### Accurate, every time

Each module turns its drum with a small **gear motor that has an encoder**: it counts the drum's
movement as it turns, so the module always knows exactly where it is. A magnet marks the start once
per turn. Cheap geared steppers are the usual choice for split-flap displays, and they can slip a step
without knowing it; over time a character drifts or lands on the wrong flap. Fixing that is the
reason this design exists. If a drum jams, the module stops and reports it instead of grinding.

### A controller that fits the project

Three controller boards drive the same modules with the same firmware. Pick by size:

- **Mini:** the smallest and cheapest, for a desk piece of one or two rows.
- **Direct:** fits in the display's end cap and runs up to 48 modules from one 12 V adapter.
- **Rail:** for wall-sized boards with a separate power supply and many rows.

### Set-up without the fiddly bits

Modules number themselves. You don't set switches, press buttons in order or flash a different file
onto each one: wire them up, and the controller finds every module and where it sits.

### Built to grow

The bus and wiring are designed for long rows and big boards, and the power is 12 V, so a large
display doesn't need heavy cable. Controllers protect against a reversed supply, surges and shorts.

### More than "show this text"

The controller has a web page and Wi-Fi setup, works with Home Assistant over MQTT, and runs
applications such as a live Premier League table. You can try every layout in a
[browser demo](../../demo/) and work out the parts, size and power supply with the
[board planner](../planner/) before you build anything.

## What it costs you

### The motors are louder than you might like

The gear motors make a whir while they move, loud enough to cover some of the flap clatter that makes
split-flap displays fun to listen to. The noise comes mostly from the motor's gearbox.

### Each module costs more

An encoder gear motor costs more than a geared stepper, and every module has its own small circuit
board. You pay for accuracy and self-setup per module.

### The circuit boards aren't a beginner's solder job

The boards use small surface-mount parts and are meant to be made and assembled by a PCB fab such as
JLCPCB from the files here. Ordering them is easy; hand-building them isn't. Each module board also
needs a one-time flash with an inexpensive programmer, until updates over the bus are finished.

### It needs 12 V and some wiring

There's no USB-powered option. Even a small display runs from a 12 V adapter, and each row has a
five-wire cable linking its modules.

### It's still being built

The boards are early versions, and **the module print files aren't published yet**, so you can't
build a module from this repository today. Follow along on
[GitHub](https://github.com/DrewFerg11/split-flap) or [Discord](https://discord.gg/Bp3BUVTgJx).

### Free to build, not to sell

You can build it, change it and share it for free, and pay a fab or print service to make the parts
for your own display ([CC BY-NC-SA 4.0 with extra
permissions](https://github.com/DrewFerg11/split-flap/blob/main/LICENSE.md)). Selling kits, parts or
finished displays, or using one in a business, needs permission first.

## Is it for you?

**A good fit** if you want a display that shows something real, like a league table, a schedule or a
scoreboard, with names and numbers in different sizes, and you want it to stay accurate without
looking after it.

**Probably more than you need** for a quiet four-character clock you want to finish this weekend from
parts in a drawer.
