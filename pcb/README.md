# PCBs

One folder per board. A folder holds the newest version; every released version is at its tag
(`pcb/<board>/vX.Y`) and on its release page, which lists the files and bring-up results.

| Board | Version | Date | Status | Change from the previous version | Release |
|---|---|---|---|---|---|
| [`module-board`](module-board/) | v0.1 | ordered 2026-10-19 | 10 built, all working | first board: STM32G031, DRV8870, A3144 hall input, GM3085E RS-485 | [`pcb/module-board/v0.1`](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.1) |
| | v0.2 | released 2026-11-29 | released, not built | silkscreen only: board name on the front, JP1 label, J3/J5 back pin names; same copper | [`pcb/module-board/v0.2`](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.2) |
| | v0.3 | ordered 2026-11-30 | 10 built, some in use in the bench display; reverse polarity pending | PY32F003 in place of the STM32G031 (new pin map, R16/R17), Preferred D1/DZ1, R5 100 k, shunt moved beside the driver | [`pcb/module-board/v0.3`](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.3) |
| [`controller-rail`](controller-rail/) | v0.1 | ordered 2026-12-01 | board #1 brought up 2026-12-10, runs the 3-row bench display through the trunk; reverse polarity, panel pending | first board, released as `controller`: ESP32-S3 dev-board carrier, RS-485 trunk end, ENUM driver, INA226 12 V monitor | [`pcb/controller/v0.1`](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/controller/v0.1) |
| | v0.2 | released 2026-12-27 | released, not built | renamed controller-rail: silkscreen only, same copper (a v0.1 board is a v0.2 board) | [`pcb/controller-rail/v0.2`](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/controller-rail/v0.2) |
| [`controller-direct`](controller-direct/) | v0.1 | ordered 2026-12-23 | 5 boards, 2 assembled; not brought up yet | first board: up to 48 × 33 mm modules (a 3 × 15 message board), the same ESP32-S3 dev board as controller-rail, 12 V barrel jack, four fused row outputs, module power switch with over-current shutdown | [`pcb/controller-direct/v0.1`](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/controller-direct/v0.1) |
| [`controller-mini`](controller-mini/) | v0.1 | ordered 2026-12-23 | 5 boards, 2 assembled; not brought up yet | first board: up to 12 modules on one chain, ESP32-S3-WROOM-1 soldered on, own USB-C, eFuse module output, 57 × 37 mm, 4 layers | [`pcb/controller-mini/v0.1`](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/controller-mini/v0.1) |
| [`chain-extender`](chain-extender/) | v0.1 | designed 2026-12-30 | not ordered | first board: passive, carries the module chain to the far end of a 2U–6U module; five lengths, 13 mm wide | |

Which controller board to use: [`CONTROLLER-LINEUP.md`](CONTROLLER-LINEUP.md) (rail, direct, mini); side by side:
[`controllers.md`](controllers.md).

The full list of changes for each version is in the board's own README, under **Revisions**
(`module-board`, `controller-direct`, `controller-mini`) or in its release notes (`RELEASE-NOTES.md`).
