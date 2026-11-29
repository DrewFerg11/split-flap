# Split-flap module board v0.2

**Status (2026-11-29): v0.2 designed, not yet built.** Silkscreen-only changes from v0.1 (board name, JP1 label, J3/J5 bottom pin names); the copper is the ten v0.1 boards' copper, now fully brought up (ENUM, ISEN, current measured: [`design/current-measurements.md`](design/current-measurements.md)). v0.1's ordered files are on its release, `pcb/module-board/v0.1`.

**Revisions:** every board version, what changed and where its files are: [Revisions](#revisions) below.

![top](fab/images/split-flap-module-board-v0.2-top.png)
Start with [`design/DESIGN-1.md`](design/DESIGN-1.md).

One small board per split-flap module (digit and name) of the [Premier League display](../../applications/premier-league/README.md): STM32G031 + DRV8870 driving one 12 V
N20 encoder motor, A3144 homing, RS-485 to a single ESP32 host, chained module-to-module through
right-angle headers on the board edges.

The hall sensor connector and pinout are the same as on the SplitFlap v5.1 board, so existing
sensor leads plug in.

## Revisions

The record of every module-board version: what changed from the one before, its status, and where
its files and notes are. Each release page has the full details for that version, and links to the source at
that version's tag; the design documents explain the decisions. This folder always holds the newest
version.

| Version | Date | Status | Change from the previous version | Copper | Files |
|---|---|---|---|---|---|
| **v0.1** | ordered 2026-10-19 | 10 built (JLCPCB), all working | first board | new | [release](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.1) |
| **v0.2** | released 2026-11-29 | released, not yet built | silkscreen only: board name on the front, JP1 label, J3/J5 back pin names | same as v0.1 | [release](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.2) |

In development: **v0.3**, the same board with a PY32F003 MCU, in
[PR #37](https://github.com/DrewFerg11/split-flap/pull/37). It gets a row here when it is released.

### v0.1 — first board (ordered 2026-10-19)

- **What it is:** STM32G031F8P6 MCU; DRV8870 motor driver with 0.33 Ω current sense (1 A limit,
  read on PA4); A3144 hall input; GM3085E RS-485 transceiver with hardware DE; HT7533 3.3 V
  regulator; Q1 reverse-polarity FET, F1 polyfuse and D1 TVS on the local 12 V; C1 100 µF
  hand-soldered. Connectors: J1/J2 5-pin chain (12 V, GND, A, B, ENUM), J3 motor (JST ZH 6) with
  J4 solder pads, J5 hall (JST PH 3), J6 SWD + debug UART pads. 32 × 54 mm, 2 layers.
  Design: [`design/DESIGN-1.md`](design/DESIGN-1.md).
- **Built:** 10 boards, JLCPCB Economic PCBA, top side. All ten powered and working; bus,
  enumeration and current sense proven on up to six modules together (DESIGN-1 §14,
  [`design/current-measurements.md`](design/current-measurements.md)).
- **Silkscreen (as ordered):** board name on the back only (`LEAGUE-TABLE MODULE`, `v0.1 2026-10`);
  JP1 labelled `120R TERM, BENCH ONLY`. The project was renamed after the order, so the scripts at the
  `pcb/module-board/v0.1` tag print `SPLIT-FLAP MODULE` there; the ordered boards and the fab files at
  that tag carry the old name.
- **Known issues:** the back-side pin names on J3 and J5 are mirrored (count from the square pin-1
  pad; the copper is correct). One board had U2 pin 20 unsoldered (an assembly defect; reflowed).
- **Files:** on the [v0.1 release](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.1)
  as `split-flap-module-board-v0.1-*`; the same files at the `pcb/module-board/v0.1` tag keep the names
  they were ordered under, `league-table-module-v0.1-*`.

### v0.2 — silkscreen fixes (released 2026-11-29)

- **Changed (silkscreen only):**
  - Board name moved to the front: `SPLIT-FLAP MODULE v0.2` / `by DrewFerg11` / `2026-11`, between
    the chain headers (replaces the back-side `LEAGUE-TABLE MODULE v0.1 2026-10`).
  - JP1 label `JP1 = 120R TERM, BUS END ONLY` (was `BENCH ONLY`): one JP1 per display is bridged,
    on the module at the far end of the trunk.
  - Back-side pin names fixed to read correctly from the back: J3 `M2 3V3 B A GND M1`, J5
    `12V GND OUT`.
  - Fab files carry the board name and revision: `split-flap-module-board-v0.2-*`.
- **Unchanged:** copper (tracks, pours, footprints), parts, BOM (24 lines) and placement (41 parts
  placed by JLC, C1 hand-soldered). Same firmware as v0.1.
- **Status:** released, not yet built.
- **Files:** the [v0.2 release](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.2)
  (`split-flap-module-board-v0.2-*`) and the `pcb/module-board/v0.2` tag.

### Firmware

v0.1 and v0.2 run the same `firmware/module` image. Motor current (ISEN) needs firmware from
2026-11-29 or later ([PR #36](https://github.com/DrewFerg11/split-flap/pull/36)); older builds report
0 mA.

```
design/
  DESIGN-1.md          requirements, decisions, parts, pin map, outline, open questions  <- read this
(project root)
  split-flap-module-board.kicad_pro/_sch    KiCad 10 project (generated by scripts/)
  split-flap-module-board-schematic.pdf
  split-flap-module-board.kicad_pcb         32 x 54 mm, 2 layers (generated by scripts/)
  split-flap-module-board.kicad_sym  project symbols (library sfmb:) (+12V_CHAIN/FUSED/LOCAL, GM3085E)
  fab/                 JLC package: gerbers/ + zip, BOM, CPL, STEP, layers PDF, check reports
    images/            top / bottom / 3D renders and screenshots
  scripts/             build.py: schematic + ERC + PDF + netlist
                       route_all.py: placement -> GND fan-out -> Freerouting -> stitch/fill -> silk ->
                       width audit -> DRC -> fab outputs (gen_board, stitch, autoroute, silk, widths,
                       outputs, jlc_cpl, snap, check_place)
```

```
python scripts/build.py        # schematic (seconds)
python scripts/route_all.py    # board + fab package (~10 min, Freerouting)
```
