# Controller boards compared

Three controller boards drive the same modules over the same RS-485 bus and run the same firmware image. Pick by the
size of the display and where module power comes from (the plan and the reasons: [CONTROLLER-LINEUP.md](CONTROLLER-LINEUP.md)):

* **[controller-rail](controller-rail/)**: large wall displays. Rows on the rail, a mains PSU and the controller in a
  utility enclosure under the bottom row. Built for 21+ rows and 63+ modules.
* **[controller-direct](controller-direct/)**: self-contained displays up to 48 × 33 mm modules (up to a 3 × 15
  message board) with no rail and no separate PSU. One 12 V adapter, the board in the display's right-hand end cap, up
  to four rows wired straight to it.
* **controller-mini** (planned, not designed): the cheapest and smallest, for 1–2 row desk pieces up to 12 modules.
  Designed next and ordered together with controller-direct; the mini column below is its brief, not a design.

Y = has it, N = doesn't, — = not decided.

| Topic | Rail | Direct | Mini (planned) | Notes |
|---|:---:|:---:|:---:|---|
| **Size and scale** | | | | |
| Board size | | | | Rail 57.5 × 66.2 mm; direct 60 × 56.5 mm (fits inside one module's 71 × 74.45 mm end face); mini target ~45 × 35 mm |
| Mounting holes | Y | Y | — | Four M3 on rail and direct. Direct's form a 53 × 34.5 mm rectangle; the bottom pair sit under the dev board |
| Modules | 63+ | ≤ 48 | ≤ 12 | Direct: 48 × 33 mm modules; a mostly-200 mm build belongs on rail |
| Any row split | Y | Y | Y | Rail: one trunk up the rail, any number of rows. Direct: four row outputs, up to 16 modules each. Mini: two outputs |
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
| Hardware over-current shutdown | N | Y | N | Direct: the INA226 latches off module power at 4.9 A, with a fast turn-off. Mini: the adapter's limit and the polyfuses |
| Input fuse | Y | Y | N | Rail: 2 A polyfuse on its own supply and the bench port. Direct: 7 A fast fuse |
| Polyfuse per row output | N | Y | Y | Direct: 3 A hold, one per row. Mini: one per output |
| Reverse-polarity protection | Y | Y | Y | P-FET on all (AO3401A on rail, AOD4185 for direct's 5 A) |
| Input surge clamp (TVS) | Y | Y | Y | SMAJ15A |
| Regulator for the ESP | Y | Y | Y | Rail and direct: TPS54202 buck to 5.18 V for the dev board. Mini: 12 V to 3.3 V (part not chosen) |
| **Monitoring** | | | | |
| 12 V voltage reading | Y | Y | Y | Rail and direct: INA226. Mini: MOD_SENSE divider |
| Whole-display current reading | Y | Y | N | Rail: INA226 with an optional external shunt. Direct: on-board 2 mΩ shunt |
| **Bus and connections** | | | | |
| RS-485 bus | Y | Y | Y | Same GM3085E transceiver, 250 kbps, same protocol |
| Bus termination on the board | Y | Y | Y | Rail: one end of the trunk (the far end is the last row's module). Direct and mini: the only termination |
| Bus surge clamp | Y | N | N | Rail: SM712 on the trunk, whose wiring leaves the enclosure |
| ENUM buffer | Y | N | N | Rail: 74LVC1G125 for the long ENUM wire up the rail. Direct: GPIO through 1 kΩ with a clamp |
| Trunk connector to the rail | Y | N | N | Rail J4: GND, A, B, ENUM |
| Row outputs (12V, GND, A, B, ENUM) | N | Y | Y | Direct: four 2.54 mm screw terminals. Mini: two (row 1 may plug straight onto module 1) |
| Bench port for one module or row | Y | N | N | Rail J5. On direct, any row terminal does the same job |
| **Controls and extras** | | | | |
| Setup button on the board | Y | N | Y | Direct: the dev board's BOOT button (a long press after start-up). Mini: its own BOOT/RESET buttons |
| Status LED | Y | Y | Y | GPIO15 on rail and direct. Direct adds MOD, lit while the modules are powered |
| Front-panel header (OLED, buttons, LEDs) | Y | N | N | Rail J7: a ribbon to the enclosure's side panel |
| Fan header | Y | N | N | Rail J9: PWM-switched 12 V fan |
| Expansion (spare GPIOs, I²C) | Y | N | N | Rail: pads under the dev board and J7 |
| Test pads | Y | Y | — | Rail: on top. Direct: on the back (12V, MOD, 5V, 3V3, GND, SH+, GATE, ALRT) |
| **Building it** | | | | |
| JLC assembles the SMD parts | Y | Y | Y | Direct: the builder solders the sockets, jack and terminals (`fab/*-hand-solder.csv`). Mini: fully assembled |
| Status | | | | Rail v0.1: ordered 2026-12-01, board #1 brought up (v0.2 = silk rename). Direct v0.1: designed 2026-12-14, not ordered. Mini: planned |

The design documents hold the detail behind each row: [controller-rail DESIGN-1](controller-rail/design/DESIGN-1.md),
[controller-direct DESIGN-1](controller-direct/design/DESIGN-1.md); the mini's brief is
[CONTROLLER-LINEUP.md §7](CONTROLLER-LINEUP.md#7-controller-mini-brief).
