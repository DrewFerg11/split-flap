# Split-flap module board v0.3

**Status (2026-12-10): v0.3 ordered 2026-11-30 (10 boards) and built; all ten pass the SWD smoke test and three are bench-tested on controller v0.1 #1: power, RS-485, ENUM chain, motor, hall, encoder and bus updates pass; reverse polarity is pending. Since then v0.3 boards have run in the bench display for a week without problems (2026-12-23). Current sense works with firmware built after [PR #210](https://github.com/DrewFerg11/split-flap/pull/210) (2026-12-27; not in a firmware release yet); older firmware reports 0 mA.** First bench results: [`RELEASE-NOTES.md`](RELEASE-NOTES.md). This folder holds the newest version; v0.1 and v0.2 are at their release tags (`pcb/module-board/v0.1`, `v0.2`).

**Revisions:** every board version, what changed and where its files are: [Revisions](#revisions) below.

![top](fab/images/split-flap-module-board-v0.3-top.png)

Start with [`design/DESIGN-v0.3.md`](design/DESIGN-v0.3.md) (what v0.3 changed, pin map, programming); everything it doesn't list is as v0.2's [`design/DESIGN-1.md`](design/DESIGN-1.md).

One small board per split-flap module (digit and name) of the [Premier League display](../../applications/premier-league/README.md): a PY32F003 (v0.1 and v0.2: STM32G031) + DRV8870 driving one 12 V
N20 encoder motor, A3144 homing, RS-485 to a single ESP32 host, chained module-to-module through
right-angle headers on the board edges.

The hall sensor connector and pinout are the same as on the SplitFlap v5.1 board, so existing
sensor leads plug in.

## Revisions

The record of every module-board version: what changed from the one before, its status, and where
its files and notes are. Each release page has the full details for that version, and links to the source at
that version's tag; the design documents explain the decisions. This folder holds the newest version;
older ones are at their tags. All PCBs: [`../README.md`](../README.md).

| Version | Date | Status | Change from the previous version | Copper | Files |
|---|---|---|---|---|---|
| **v0.1** | ordered 2026-10-19 | 10 built (JLCPCB), all working | first board | new | [release](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.1) |
| **v0.2** | released 2026-11-29 | released, not yet built | silkscreen only: board name on the front, JP1 label, J3/J5 back pin names | same as v0.1 | [release](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.2) |
| **v0.3** | ordered 2026-11-30 | 10 built (JLCPCB), some in use in the bench display; reverse polarity pending | PY32F003 MCU in place of the STM32G031, new pin map, R16/R17, Preferred D1/DZ1, R5 100 k, shunt moved beside the driver | new | [release](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.3) |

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

### v0.3 — PY32F003 (ordered 2026-11-30)

The same board with a cheaper MCU (about $0.80 less per board), kept as close to v0.2 as the MCU
allows. Full reasoning, pin map and rejected options: [`design/DESIGN-v0.3.md`](design/DESIGN-v0.3.md).

- **Changed:**
  - **U2:** STM32G031F8P6 → **PY32F003F18P6TU** (`C5379864`). TSSOP-20 pinout 1 of the F003 (the
    digit after `F` selects the pinout, so the exact order code matters). Runs at its 24 MHz internal
    clock; its timers are 16-bit.
  - **Pin map:** each signal leaves U2 on the side facing its part. RS-485 on USART2 (PA2/PA3) with
    DE on PA4 as a GPIO (no hardware DE); ISEN on PA5; hall on PA12; encoder on TIM3 (PA6/PA7);
    motor PWM on TIM1_CH3 (PB6) and TIM14_CH1 (PF0); ENUM on PA0/PA1; LED on PB5; debug UART on
    USART1 (PF1 TX, PB7 RX); SWD on PA13/PA14; reset on PF2.
  - **New parts:** R16, 10 k BOOT0 pull-down (the chip always starts its own firmware); R17, 10 k
    pull-up on the transceiver's RO. Both on the existing 10 k BOM line.
  - **D1, DZ1:** JLC Preferred listings: SMAJ18A `C908771` → `C19077538`; MM1Z10 `C107591` →
    BZT52C10 `C19077408` (same types and packages).
  - **Layout:** re-routed for the new pin map; C5/C6 moved beside the PY32's supply pins, C7 beside
    its reset pin, R2 and R17 left of U3. Silkscreen reads `v0.3`.
  - **ENUM input (2026-11-30):** R5, the ENUM_IN pull-down, 10 k → 100 k (value only), for input-high
    margin when many rows share the ENUM wire.
  - **Silkscreen (2026-11-30):** references re-placed: centred above each part (below when above
    is taken, beside upright parts), none hidden; C1's label moved outside its outline.
  - **Motor driver (2026-11-30):** R7, the current-sense shunt, moved beside U4 pin 7 (sense path
    about 3 mm instead of 21 mm); C10, a VM bypass, moved beside U4 pin 5 with no vias in its
    connection.
- **Unchanged:** outline, J1–J6 and their pinouts (J6 still SWD + debug UART), power and protection,
  DRV8870, GM3085E, HT7533, hall and encoder inputs. BOM still 24 lines; 43 parts placed by JLC, C1
  hand-soldered.
- **Programming:** SWD on J6 as before, but with a CMSIS-DAP probe (WCH-LinkE in ARM mode, or a
  DAPLink); the ST-Link clone used for v0.1/v0.2 isn't supported by Puya's tools.
- **Status:** ERC/DRC clean (two J1/J2 library warnings, as v0.2); 10 boards built. Bench results on 3 boards are in [`RELEASE-NOTES.md`](RELEASE-NOTES.md); ISEN reads 0 mA there because of a firmware fault, fixed on 2026-12-27 ([PR #210](https://github.com/DrewFerg11/split-flap/pull/210)). Reverse polarity is untested.
- **Files:** the [v0.3 release](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.3) and [`fab/`](fab/) (single boards; the 2 × 2 panel is generated when ordering in bulk, see `fab/README.md`).

### Firmware

One firmware project, [`firmware/module`](../../firmware/module/), builds both boards: the STM32G031
image (v0.1, v0.2) and the PY32F003 image (v0.3), with `firmware/module/src/py32/` holding the
register-level PY32 port. Images are not interchangeable between the two MCUs, but both speak the same
bus protocol and update over the bus (a mixed STM32 + PY32 broadcast works). Motor current (ISEN)
needs firmware from 2026-11-29 or later ([PR #36](https://github.com/DrewFerg11/split-flap/pull/36));
older builds report 0 mA. On v0.3 it needs firmware from 2026-12-27 or later ([PR #210](https://github.com/DrewFerg11/split-flap/pull/210)).

```
design/
  DESIGN-v0.3.md       what v0.3 changed: PY32 pin map, programming  <- read this first
  DESIGN-1.md          requirements, decisions, parts, outline, open questions (v0.1/v0.2, still the base)
(project root)
  split-flap-module-board.kicad_pro/_sch    KiCad 10 project (generated by scripts/)
  split-flap-module-board-schematic.pdf
  split-flap-module-board.kicad_pcb         32 x 54 mm, 2 layers (generated by scripts/)
  split-flap-module-board.kicad_sym  project symbols (library sfmb:) (+12V_CHAIN/FUSED/LOCAL, GM3085E, PY32F003F18P6)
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
"C:/Program Files/KiCad/10.0/bin/python.exe" scripts/panel.py   # 2 x 2 panel (seconds)
```
