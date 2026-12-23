---
title: The project
description: How the parts of the split-flap ecosystem fit together.
---

A split-flap display turns information into physical motion. Each module moves
a drum of printed flaps to show a name, number, or colour. Modules combine into
rows; rows combine into a display.

## Four pieces of one build

| Part | What it contains | Source |
|---|---|---|
| [Hardware](../module/) | Printed modules and physical assemblies | [hardware/](https://github.com/DrewFerg11/split-flap/tree/main/hardware) |
| [Boards](../boards/) | Module and controller boards, with fabrication packages | [pcb/](https://github.com/DrewFerg11/split-flap/tree/main/pcb) |
| [Firmware](../firmware/) | Module and controller software, and the bus protocol they share | [firmware/](https://github.com/DrewFerg11/split-flap/tree/main/firmware) |
| [Apps](../../demo/) | Flap sets, layouts, and display modes for each display | [applications/](https://github.com/DrewFerg11/split-flap/tree/main/applications) |

The boards and firmware coordinate modules over an RS-485 bus. Apps
decide what the display shows, using the flaps actually installed on each drum.

## Pick a place to start

- **See how it works:** [look inside a module](../module/), then
  [watch one go together](../assemble/).
- **Try a layout:** the [demos](../../demo/) run in your browser with sample data.
- **Work out your own:** [plan a board](../planner/) counts the modules, power and flaps.
- **Set up a controller:** [install the firmware](../firmware/) from Chrome or Edge.

## Releases and contributions

[GitHub releases](https://github.com/DrewFerg11/split-flap/releases) group files
by component: boards, physical parts, firmware targets, and applications can
each be released independently.

Fixes, new flap sets, enclosure variants, and documentation improvements are
welcome. Read the
[contribution guidelines](https://github.com/DrewFerg11/split-flap/blob/main/.github/CONTRIBUTING.md)
and [project license](https://github.com/DrewFerg11/split-flap/blob/main/LICENSE.md)
before sharing a change.
