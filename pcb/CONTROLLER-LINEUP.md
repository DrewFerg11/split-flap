# Controller lineup: three boards

**Plan of record, 2026-12-16; updated 2026-12-27.** Written to be read on its own. All three boards are designed;
controller-mini and controller-direct were ordered together on 2026-12-23 (§7).

## 1. Why three boards

Every controller drives the same modules over the same bus with the same firmware image. What changes from display
to display is **how big it is** and **where module power comes from**, and those two set the board's cost, size,
protection and enclosure. One board can't be right for a 6-module desk clock and a 63-module wall display, and two
boards left a gap: the board designed as "controller-mini" grew to 48 modules with 5 A through it (60 × 56.5 mm,
nearly the full controller's 57.5 × 66.2 mm, the same ESP32-S3 dev board), so it is no longer mini.

Each board has a use case a builder can state in one sentence (§2, "Choose it when").

## 2. The lineup

Names are final: **controller-rail**, **controller-direct**, **controller-mini**.

| | **controller-mini** | **controller-direct** | **controller-rail** |
|---|---|---|---|
| Choose it when | you want the cheapest, most compact board for a 1–2 row desk piece | you want a self-contained display up to a 3 × 15 message board, powered by one adapter | you are building a large wall display with a rail and a mains PSU |
| Modules | up to **12**, 1–2 rows | up to **48** × 33 mm (> 48, or mostly 200 mm modules → rail) | 63 and up, 21+ rows |
| Module power | through the board, ~1 A; rated with a 12 V **3 A** adapter (§7) | through the board, 12 V 5 A adapter | **not through the board**: a mains PSU and the rail feed the rows directly |
| Wiring | inside one case | inside one case | **leaves the enclosure**: trunk up the rail to every row |
| Protection | TPS259474L eFuse as the firmware-switched module output (soft start, 3 A latch-off breaker, reverse blocking, 15.7 V overvoltage cut-off, current reading), SMAJ15CA, a 3 A polyfuse on the output, MOD_SENSE and VIN_SENSE | the full 5 A set: 7 A fuse, reverse polarity, TVS, soft-start switch with an INA226 over-current latch (4.9 A) and a fast turn-off, 3 A polyfuse per row | 2 A polyfuse on its own supply, reverse polarity, TVS, SM712 bus clamp, INA226 monitor; row power is the rail's job |
| ESP | **ESP32-S3-WROOM-1-N16R8** soldered to the board, JLC-placed, own USB-C, BOOT and RESET buttons | ESP32-S3 dev board (DevKitC-1 layout, N16R8, rows 25.4 mm), in sockets | the same dev board, in sockets |
| Outputs | 1: a 5-way screw terminal, all modules on one daisy chain | 4 rows, 5-pin screw terminals | one trunk to the rail (GND, A, B, ENUM) + a bench port |
| Size / home | 57 × 37 mm, 4 layers, no holes (rail grooves + one notch screw), JLC-assembled (v0.1: all but the ESP32 module and the terminal), the display's end cap | 60 × 56.5 mm, the display's end cap | 57.5 × 66.2 mm, utility enclosure under the bottom row |
| State | ordered 2026-12-23, not brought up yet: `pcb/controller-mini` v0.1 | ordered 2026-12-23, not brought up yet: `pcb/controller-direct` v0.1 (designed as controller-mini, §5) | ordered, board #1 brought up: `pcb/controller-rail` (v0.1 released as `pcb/controller`; v0.2 = the silk rename) |

### Shared by all three

* GM3085E transceiver at 250 kbps, the same bias / termination scheme (one termination at the controller), the same
  protocol.
* The shared ENUM wire and the module's 5-pin order: 1 +12V · 2 GND · 3 A · 4 B · 5 ENUM.
* One firmware image (the `controller` env); the board profile is chosen at boot (§6).

### Not shared, and why

| Part | On | Why not on the others |
|---|---|---|
| 5.18 V TPS54202 buck | rail, direct | both feed a dev board's 5V pin (its own 1117 makes 3.3 V); the mini has no dev board: the same TPS54202, set to 3.3 V, feeds the module directly |
| 74LVC1G125 ENUM buffer | rail | the rail drives one long ENUM wire up 21+ rows; direct and mini wire inside one case (direct: GPIO through 1 k with a BAT54S clamp) |
| SM712 bus clamp | rail | the rail's trunk leaves the enclosure; direct and mini keep all bus wiring inside one case |
| INA226 | rail, direct | rail: whole-display monitor with an external shunt; direct: the over-current latch. The mini's ~1 A is guarded by its eFuse (3 A latch-off, with a current reading) and the adapter |

## 3. Use cases, one per board

* **controller-mini: the desk piece.** A clock (4–6 modules), a word or name (5–10), a small scoreboard; one or two
  rows, up to 12 modules. Chosen because it is the cheapest and smallest; a 6-module clock needs no current monitor.
* **controller-direct: the self-contained display.** Up to a 3 × 15 message board (45 modules) or anything up to 48,
  with no rail and no separate PSU: one adapter, the board in the end cap. Up to ~5 A through the board needs the
  full protection set, which is why it is bigger.
* **controller-rail: the wall display.** Builds past ~48 modules, where one adapter and one board can't carry the
  current: a mains PSU in a utility enclosure feeds a rail, the wiring leaves the enclosure, and the controller only
  drives the bus and ENUM.

Boundaries: **≤ 12 → mini, 13–48 → direct, > 48 → rail.** A 12-module build could use direct; it would just cost more.

## 4. Naming

The names say the one thing that differs: **rail** is the only board with an external PSU and rail; **direct** feeds
the modules directly from one adapter through the board; **mini** is the small one. A bare "controller" is dropped
for boards: with three it no longer says which one. "The controller" still names the firmware (`firmware/controller`,
the `fw/controller` releases), which is the same for all three.

Size names (controller-s / -m / -l) were considered: they say the scale but not the power architecture, which is the
decision that matters to a builder (do I need a PSU and a rail?).

In public docs and silk: the folder names, or "Controller (rail)" / "(direct)" / "(mini)"; the large direct build is
"a 3 × 15 message board", never a product name.

## 5. Renames and versions

| Today | Becomes | Versions |
|---|---|---|
| `pcb/controller` v0.1 (ordered; tag `pcb/controller/v0.1`) | `pcb/controller-rail` (done) | The tag `pcb/controller/v0.1` stays as it is; only the GitHub release's title and notes are edited ("now controller-rail; v0.1 copper identical to v0.2"). **controller-rail v0.2** (released 2026-12-27, tag `pcb/controller-rail/v0.2`) is a silk rename only. **v1.0 is reserved** for after a full display has run on it: the open bring-up items in its BRINGUP-1 (ENUM at the far module's MCU pin with a full row and at 30 rows, fan PWM) closed first |
| `pcb/controller-mini` v0.1 (designed, never committed or ordered) | `pcb/controller-direct` (done) | Stays **v0.1**. File names (`split-flap-controller-direct-v0.1-*`), scripts, silk ("CONTROLLER DIRECT v0.1") and DESIGN-1 updated. The folder was never committed under its old name, so this is its first commit |
| (new) | `pcb/controller-mini` (done) | Created after both renames above. **v0.1**: ordered 2026-12-23 |


## 6. Firmware: telling the three boards apart

**One ADC pin, GPIO3** (ADC1_CH2 on the S3), read at boot with the internal pull-down enabled, before any other pin
is configured:

| Board | GPIO3 | Reads |
|---|---|---|
| controller-rail | open | ~0 V |
| controller-direct | the existing 4.7 k pull-up to 3V3 | ~3.0 V (with the internal ~45 k pull-down) |
| controller-mini | 4.7 k / 4.7 k divider from 3V3, **plus a 10 k pull-up on GPIO11** (a positive mini check, read only when GPIO3 is in the mini band) | ~1.5 V (1.34–1.61 V across a 10–100 k internal pull-down) |

The three levels are far apart, so resistor and pull-down tolerances don't matter. Direct's DESIGN-1 §3a and §10
change from "read as a digital input" to this ADC read; the rail needs no hardware change. Decision bands: **below 1.0 V
reads as rail, 1.2–1.8 V as mini, above 2.2 V as direct**; a reading between the bands is ambiguous, and the
firmware then keeps module power off.

Per-board profile differences: the module-power switch and latch policy (rail: none; direct: INA226 shunt over-limit,
TRIP_SENSE, MOD_SENSE; mini: switch and MOD_SENSE only), status LED pin and polarity, the setup button, the ENUM and
bus pins (the mini's are set by its own pin map).

**Status:** the board-ID read and the module switch (MOD_SENSE, TRIP_SENSE, latch policy, mini's eFuse) are in the
controller firmware, not yet run on either board ([README](../firmware/controller/README.md#module-power-controller-direct-and-controller-mini)).
So is the limit on motor starts, one budget for each board ([README](../firmware/controller/README.md#motor-current-limit-controller-direct-and-controller-mini)).
Still to write before full-chain bring-up: mini's arrangement mapping.

## 7. controller-mini: brief

Ordered 2026-12-23 (design document: [`controller-mini/design/DESIGN-1.md`](controller-mini/design/DESIGN-1.md),
eight review rounds; fab files in `controller-mini/fab/`). Ordered together with controller-direct (one shipment; each board is still its own JLC assembly
order and its own bring-up). The trade-off: the mini is designed before direct's power path and module switch are
bench-proven, so a fault found at direct's bring-up may need fixing on both. The bus and ENUM are proven on
controller-rail.

* **ESP:** ESP32-S3-WROOM-1-N16R8 (`C2913202`) soldered to the board, JLC-placed: the same firmware image (the
  `controller` env). Its own USB-C for the computer (native USB: flash, console, recovery), BOOT and RESET buttons. USB never
  powers the board, so USB and 12 V can be connected together with no jumper rule; flashing needs the adapter in.
  **WROOM-1U** (external antenna) is the fallback if Wi-Fi inside the cap is poor. The XIAO was rejected: its 5 V pin
  is its USB VBUS (controller-direct DESIGN-1 Appendix A).
* **One output:** one 5-way screw terminal; up to 12 modules on one daisy chain in any arrangement (the modules pass
  12 V, the bus and ENUM through their own chain connectors; the firmware sorts out positions).
* **Protection, sized to ~1 A:** a TPS259474L eFuse is the firmware-switched module output: soft start, a 3 A
  circuit breaker that latches off, a fast short trip, reverse blocking, a 15.7 V overvoltage cut-off and a current
  reading (IMON). SMAJ15CA on the input, one 3 A polyfuse on the output, MOD_SENSE and VIN_SENSE. No INA226, shunt
  or input fuse. (The eFuse replaced a discrete P-FET switch once simulation showed a FET can't survive enabling
  into a short: mini DESIGN-1 §5.3.)
* **Adapter:** rated with a **12 V 3 A** adapter (worst normal case ~2.2 A: 11 modules at full duty, one stall, the
  board).
* **Mechanical:** no mounting holes: rail grooves in the end cap and one screw through an edge notch, as on the
  module board. 57 × 37 mm, 4 layers, fully JLC-assembled.

## 8. Still open

| # | Question | When |
|---|---|---|
| 1–4 | Mini connector, regulator, outputs and pin map: settled in its DESIGN-1 (2026-12-18) | done |
| 5 | Firmware (§6): board ID, module switch and motor start limit written, to be proven at bring-up; arrangement mapping still to write | before full-chain bring-up |
