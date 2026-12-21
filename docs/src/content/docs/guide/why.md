---
title: Why this project
description: How this split-flap project started, what it does well, and where it asks more of you.
---

## How it started

I set out to build a Premier League table out of split-flaps. A slightly odd goal, maybe, but I love
football and I love building things, and I couldn't shake the picture of a board on the wall, flapping
into a new order as the weekend's games finished.

I started by building an existing open-source display, one that looked beginner-friendly enough for
me. I learned a lot from it, but a full league table asked for more than it was built to do: 20-odd
rows, names and numbers in different sizes, and every flap landing in the right place, every time.
So I designed my own, from the modules and circuit boards to the firmware.

Along the way it grew past the table. I made the design flexible enough for other kinds of displays,
and opened it up so anyone can build one. It's an imperfect passion project, and I've enjoyed every
bit of it.

Every split-flap display works the same way: a drum of flaps, a motor that turns it, and a way to
find the starting point. What sets one design apart is everything around that. Here's what this one
does well, and where it asks more of you.

## What you get

### Modules in different widths

Modules come in more than one width. A **33 mm** module shows a single digit or letter. A **200 mm**
module shows a whole word, a name or an icon on one drum. More widths are on the way. Every width uses
the same motor, board and wiring.

### Layouts that fit your information

Because widths can be mixed, a display can follow the shape of what it shows: narrow modules for
times and numbers, wide ones for names, words or symbols. A departures board, a scoreboard or a
family calendar can each look the way it should, rather than as a grid of identical characters.

### A motor that knows where it is

Each module uses a small gear motor with a built-in encoder, which counts the drum's movement as it
turns. A magnet marks the starting point once per turn. In testing so far, modules land on the right
flap about 99.9% of the time. If a drum gets stuck, the module stops and reports it.

Plenty of displays run well on small stepper motors. Getting them to land on the right flap reliably
was the reason this design moved to an encoder motor.

### A controller for each size of project

The same modules and firmware work with three controller boards:

- **Mini:** the smallest and cheapest, for a clock or a desk display of one or two rows.
- **Direct:** fits in the display's end cap and runs up to 48 modules from one 12 V adapter.
- **Rail:** for wall-sized displays with many rows and a separate power supply.

### Modules set themselves up

There's nothing to configure on each module: no switches to set and no buttons to press in
order. Plug the modules together, and the controller finds each one and knows where it sits in the row.

### Updates, apps and smart-home control

The controller has its own web page and connects to your Wi-Fi. It can check for new firmware and
install it over the air, and pass updates on to the modules. It works with Home Assistant, and runs
apps that keep the display up to date on their own, starting with a live Premier League table. You can try a layout in the
[browser demo](../../demo/) and plan the parts and power supply with the
[board planner](../planner/) before you build anything.

## What it asks of you

### Some motor noise

The gear motors make a soft whir while they turn, which can blend with the flap sound. It comes mostly
from the motor's gearbox, and quieting it is on the list.

### A higher cost per module

An encoder gear motor costs more than a small stepper, and each module has its own circuit board.
Bulk orders bring the board price down, and the motors often go on sale if you can wait for a good deal.

### Circuit boards made by a fab

The boards use small surface-mount parts, so they're designed to be made and assembled by a PCB
service such as JLCPCB, straight from the files here. Ordering them is easy; soldering them by hand
isn't. Each module board needs a one-time flash with an inexpensive programmer before it goes in.

### Still in progress

The boards are early versions, and **the module print files aren't published yet**, so you can't
build a module from this repository today. Follow along on
[GitHub](https://github.com/DrewFerg11/split-flap) or [Discord](https://discord.gg/Bp3BUVTgJx).

### Free to build, not to sell

You can build it, change it and share it for free, and pay a fab or print service to make the parts
for your own display ([CC BY-NC-SA 4.0 with extra
permissions](https://github.com/DrewFerg11/split-flap/blob/main/LICENSE.md)). Selling kits, parts or
finished displays, or using one in a business, needs permission first.
