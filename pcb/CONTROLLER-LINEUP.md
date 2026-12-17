# Controller lineup: three boards

**Plan of record, 2026-12-16; sequencing updated 2026-12-17.** Written to be read on its own. controller-mini is
designed now, and controller-direct and controller-mini are ordered together (§7).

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
| Protection | reverse-polarity P-FET, SMAJ15A, firmware soft-start switch, one polyfuse per output, MOD_SENSE | the full 5 A set: 7 A fuse, reverse polarity, TVS, soft-start switch with an INA226 over-current latch (4.9 A) and a fast turn-off, 3 A polyfuse per row | 2 A polyfuse on its own supply, reverse polarity, TVS, SM712 bus clamp, INA226 monitor; row power is the rail's job |
| ESP | **ESP32-S3-WROOM-1-N16R8** soldered to the board, JLC-placed, own USB-C | ESP32-S3 dev board (DevKitC-1 layout, N16R8, rows 25.4 mm), in sockets | the same dev board, in sockets |
| Outputs | 2: row 1 a 5-pin female socket that plugs onto module 1, row 2 one connector | 4 rows, 5-pin screw terminals | one trunk to the rail (GND, A, B, ENUM) + a bench port |
| Size / home | target ~45 × 35 mm, fully JLC-assembled | 60 × 56.5 mm, the display's end cap | 57.5 × 66.2 mm, utility enclosure under the bottom row |
| State | planned (§7); designed now, ordered together with direct | designed and routed, not ordered: `pcb/controller-direct` v0.1 (designed as controller-mini, §5) | ordered, board #1 brought up: `pcb/controller-rail` (v0.1 released as `pcb/controller`; v0.2 = the silk rename) |

### Shared by all three

* GM3085E transceiver at 250 kbps, the same bias / termination scheme (one termination at the controller), the same
  protocol.
* The shared ENUM wire and the module's 5-pin order: 1 +12V · 2 GND · 3 A · 4 B · 5 ENUM.
* One firmware image (the `controller` env); the board profile is chosen at boot (§6).

### Not shared, and why

| Part | On | Why not on the others |
|---|---|---|
| 5.18 V TPS54202 buck | rail, direct | both feed a dev board's 5V pin (its own 1117 makes 3.3 V); the mini has no dev board and regulates 12 V straight to 3.3 V |
| 74LVC1G125 ENUM buffer | rail | the rail drives one long ENUM wire up 21+ rows; direct and mini wire inside one case (direct: GPIO through 1 k with a BAT54S clamp) |
| SM712 bus clamp | rail | the rail's trunk leaves the enclosure; direct and mini keep all bus wiring inside one case |
| INA226 | rail, direct | rail: whole-display monitor with an external shunt; direct: the over-current latch. The mini's ~1 A is limited by the adapter and the polyfuses |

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
| `pcb/controller` v0.1 (ordered; tag `pcb/controller/v0.1`) | `pcb/controller-rail` (done) | The tag `pcb/controller/v0.1` stays as it is; only the GitHub release's title and notes are edited ("now controller-rail; v0.1 copper identical to v0.2"). **Next release: controller-rail v0.2**, a silk rename only (tag `pcb/controller-rail/v0.2`). **v1.0 is reserved** for after a full display has run on it: the open bring-up items in its BRINGUP-1 (ENUM at the far module's MCU pin with a full row and at 30 rows, fan PWM) closed first |
| `pcb/controller-mini` v0.1 (designed, never committed or ordered) | `pcb/controller-direct` (done) | Stays **v0.1**. File names (`split-flap-controller-direct-v0.1-*`), scripts, silk ("CONTROLLER DIRECT v0.1") and DESIGN-1 updated. The folder was never committed under its old name, so this is its first commit |
| (new) | `pcb/controller-mini` | Created only after both renames above, each rename in its own commit. v0.1 when designed |


## 6. Firmware: telling the three boards apart

**One ADC pin, GPIO3** (ADC1_CH2 on the S3), read at boot with the internal pull-down enabled, before any other pin
is configured:

| Board | GPIO3 | Reads |
|---|---|---|
| controller-rail | open | ~0 V |
| controller-direct | the existing 4.7 k pull-up to 3V3 | ~3.0 V (with the internal ~45 k pull-down) |
| controller-mini | 10 k / 10 k divider from 3V3 | ~1.5 V |

The three levels are far apart, so resistor and pull-down tolerances don't matter. Direct's DESIGN-1 §3a and §10
change from "read as a digital input" to this ADC read; the rail needs no hardware change. Decision bands: **below 1.0 V
reads as rail, 1.2–1.8 V as mini, above 2.2 V as direct**; a reading between the bands is ambiguous, and the
firmware then keeps module power off.

Per-board profile differences: the module-power switch and latch policy (rail: none; direct: INA226 shunt over-limit,
TRIP_SENSE, MOD_SENSE; mini: switch and MOD_SENSE only), status LED pin and polarity, the setup button, the ENUM and
bus pins (the mini's are set by its own pin map).

**On the critical path:** the direct firmware profile (board-ID read, module switch, TRIP_SENSE / MOD_SENSE, latch
policy, current budget) does not exist yet. It is needed before direct's and mini's bring-up.

## 7. controller-mini: brief

Not designed yet; designed next, in its own DESIGN-1, and ordered together with controller-direct (one shipment; each
board is still its own JLC assembly order). The trade-off: the mini is designed before direct's power path and module
switch are bench-proven, so a fault found at direct's bring-up may need fixing on both. The bus, ENUM and the buck are
already proven on controller-rail. Share parts between the two boards where the design allows: JLC's fee is per
Extended part type, per order.

* **ESP:** ESP32-S3-WROOM-1-N16R8 (LCSC `C2913202`) soldered to the board, JLC-placed: the same firmware
  image (the `controller` env). The board adds a USB-C connector with an ESD array, a 3.3 V regulator from 12 V, BOOT and RESET tact
  switches (SMT), the EN pull-up with 1 µF, and the antenna keep-out. Native USB for flashing, the console and
  recovery: no UART bridge. USB VBUS is isolated from the 12 V side by design, so USB and 12 V can be connected
  together with no jumper rule. **WROOM-1U** (external antenna) is the fallback if Wi-Fi inside the cap is poor.
  The XIAO was rejected: its 5 V pin is its USB VBUS, which needs a jumper rule (controller-direct DESIGN-1
  Appendix A).
* **Outputs:** two. Row 1 is a 5-pin **female socket that mates directly with module 1's right-angle 5-pin
  header**, so the board hangs off the first module and a single-row build needs no harness. Row 2 is one connector
  (JST-XH or a screw terminal). A third row would daisy-chain off row 2.
* **Protection, sized to ~1 A:** reverse-polarity P-FET, SMAJ15A, firmware soft-start module switch (off at boot,
  able to power-cycle the modules), one polyfuse per output, MOD_SENSE divider. No INA226, shunt, input fuse or
  hardware latch.
* **Adapter:** rated with a **12 V 3 A** adapter: 12 modules at full duty (12 × 89 mA ≈ 1.07 A) + one stall
  (~1.0 A) + the ESP ≈ 2.3 A, which a 2 A adapter does not cover. With a smaller adapter, a stall relies on the
  adapter's own current limit; the README says so.
* **Size:** target ~45 × 35 mm, fully JLC-assembled (no hand soldering beyond the row-2 connector if it is
  through-hole).

## 8. Still open

| # | Question | When |
|---|---|---|
| 1 | **Mini, row-1 socket onto module 1:** module 1's header type and facing, and the load the hanging board and a USB cable put on it. This part of the design may be dropped; the on-board WROOM and USB-C stay either way | mini design |
| 2 | Mini 3.3 V regulator (12 V → 3.3 V, sized for the WROOM's Wi-Fi peaks, ~500 mA) | mini design |
| 3 | Mini row-2 connector: JST-XH or screw terminal | mini design |
| 4 | Mini pin map (bus, ENUM, MOD_SENSE, switch, status LED) and whether it can match direct's GPIOs | mini design |
| 5 | Direct firmware profile (§6): the critical path before direct's and mini's bring-up | next firmware work |
