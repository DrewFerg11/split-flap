# Controller boards compared

Three controller boards drive the same modules over the same RS-485 bus and run the same firmware image. Pick by the
size of the display and where module power comes from (the plan and the reasons: [CONTROLLER-LINEUP.md](CONTROLLER-LINEUP.md)):

* **[controller-rail](controller-rail/)**: large wall displays. Rows on the rail, a mains PSU and the controller in a
  utility enclosure under the bottom row. Built for 21+ rows and 63+ modules.
* **[controller-direct](controller-direct/)**: self-contained displays up to 48 × 33 mm modules (up to a 3 × 15
  message board) with no rail and no separate PSU. One 12 V adapter, the board in the display's right-hand end cap, up
  to four rows wired straight to it.
* **[controller-mini](controller-mini/)**: the cheapest and smallest, for 1–2 row desk pieces up to 12 modules on
  one chain. The ESP32-S3 module soldered to the board, one 12 V adapter, an eFuse on the module output.

Y = has it, N = doesn't, — = not decided.

| Topic | Rail | Direct | Mini | Notes |
|---|:---:|:---:|:---:|---|
| **Size and scale** | | | | |
| Board size | | | | Rail 57.5 × 66.2 mm; direct 60 × 56.5 mm (fits inside one module's 71 × 74.45 mm end face); mini 57 × 37 mm (4 layers) |
| Mounting holes | Y | Y | N | Four M3 on rail and direct (direct's on a 53 × 34.5 mm rectangle, the bottom pair under the dev board). Mini: rails in the end cap and one screw through an edge notch |
| Modules | 63+ | ≤ 48 | ≤ 12 | Direct: 48 × 33 mm modules; a mostly-200 mm build belongs on rail |
| Any row split | Y | Y | Y | Rail: one trunk up the rail, any number of rows. Direct: four row outputs, up to 16 modules each. Mini: one output, all modules on one chain in any arrangement |
| Mounts in the display's end cap | N | Y | Y | Rail lives in the utility enclosure under the bottom row |
| **ESP32** | | | | |
| ESP32-S3, N16R8 | Y | Y | Y | Rail and direct: the same dev board (DevKitC-1 layout, rows 25.4 mm). Mini: a WROOM-1-N16R8 module soldered to the board |
| Same firmware image (the `controller` env) | Y | Y | Y | The boards are told apart by a voltage on GPIO3 (lineup §6) |
| ESP swaps without soldering | Y | Y | N | Rail and direct: two 1 × 22 female sockets. Mini: the module is JLC-placed |
| USB and 12 V connected together | Y | Y | Y | Rail and direct: the dev board keeps USB VBUS and its 5V pin apart (checked once per board). Mini: VBUS isolated by design |
| **Power** | | | | |
| 12 V input | Y | Y | Y | Rail: screw terminal on its own leads from the PSU. Direct: barrel jack, 12 V 3–5 A adapter. Mini: 12 V 3 A adapter |
| Module power passes through the board | N | Y | Y | Rail: modules fed from the rail; the board draws ~0.1–0.25 A. Direct: up to ~5 A. Mini: ~1 A |
| Firmware switches module power (soft start) | N | Y | Y | Modules stay off until the ESP has booted; the firmware can power-cycle them |
| Hardware over-current shutdown | N | Y | Y | Direct: the INA226 latches off module power at 4.9 A, with a fast turn-off. Mini: the TPS259474L eFuse latches off at 3 A (fast trip on a short) |
| Input fuse | Y | Y | N | Rail: 2 A polyfuse on its own supply and the bench port. Direct: 7 A fast fuse |
| Polyfuse per row output | N | Y | Y | Direct: 3 A hold, one per row. Mini: one, 3 A hold |
| Reverse-polarity protection | Y | Y | Y | P-FET on rail (AO3401A) and direct (AOD4185, 5 A). Mini: the eFuse blocks it on the module path, a diode (SS14) on the buck |
| Input surge clamp (TVS) | Y | Y | Y | SMAJ15A; mini SMAJ15CA (bidirectional) |
| Regulator for the ESP | Y | Y | Y | Rail and direct: TPS54202 buck to 5.18 V for the dev board. Mini: the same TPS54202, 12 V to 3.3 V for the module |
| **Monitoring** | | | | |
| 12 V voltage reading | Y | Y | Y | Rail and direct: INA226. Mini: VIN_SENSE and MOD_SENSE dividers |
| Whole-display current reading | Y | Y | Y | Rail: INA226 with an optional external shunt. Direct: on-board 2 mΩ shunt. Mini: the eFuse's IMON, 0.2 V per amp |
| **Bus and connections** | | | | |
| RS-485 bus | Y | Y | Y | Same GM3085E transceiver, 250 kbps, same protocol |
| Bus termination on the board | Y | Y | Y | Rail: one end of the trunk (the far end is the last row's module). Direct and mini: the only termination |
| Bus surge clamp | Y | N | N | Rail: SM712 on the trunk, whose wiring leaves the enclosure |
| ENUM buffer | Y | N | N | Rail: 74LVC1G125 for the long ENUM wire up the rail. Direct: GPIO through 1 kΩ with a clamp |
| Trunk connector to the rail | Y | N | N | Rail J4: GND, A, B, ENUM |
| Row outputs (12V, GND, A, B, ENUM) | N | Y | Y | Direct: four 2.54 mm screw terminals. Mini: one screw terminal |
| Bench port for one module or row | Y | N | N | Rail J5. On direct, any row terminal does the same job |
| **Controls and extras** | | | | |
| Setup button on the board | Y | N | Y | Direct: the dev board's BOOT button (a long press after start-up). Mini: its own BOOT button (long press after start-up) and a RESET button |
| Status LED | Y | Y | Y | GPIO15 on rail and direct. Direct adds MOD, lit while the modules are powered |
| Front-panel header (OLED, buttons, LEDs) | Y | N | N | Rail J7: a ribbon to the enclosure's side panel |
| Fan header | Y | N | N | Rail J9: PWM-switched 12 V fan |
| Expansion (spare GPIOs, I²C) | Y | N | N | Rail: pads under the dev board and J7 |
| Test pads | Y | Y | Y | Mini: EN, GND, UART0 TX/RX, 3V3, 12 V out. Rail: on top. Direct: on the back (12V, MOD, 5V, 3V3, GND, SH+, GATE, ALRT) |
| **Building it** | | | | |
| JLC assembles the board | Y | Y | Y | Direct: every part. Mini: all but the ESP32 module and the terminal, which the builder solders, or every part on JLC's dearer Standard service ([DESIGN-1 §8](controller-mini/design/DESIGN-1.md)) |
| Status | | | | Rail v0.1: ordered 2026-12-01, board #1 brought up (v0.2 = silk rename). Direct v0.1 and Mini v0.1: ordered 2026-12-23, not brought up yet |

The design documents hold the detail behind each row: [controller-rail DESIGN-1](controller-rail/design/DESIGN-1.md),
[controller-direct DESIGN-1](controller-direct/design/DESIGN-1.md),
[controller-mini DESIGN-1](controller-mini/design/DESIGN-1.md); the mini's brief is
[CONTROLLER-LINEUP.md §7](CONTROLLER-LINEUP.md#7-controller-mini-brief).
