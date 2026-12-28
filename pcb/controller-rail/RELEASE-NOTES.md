+++
# Notes for this release. The release tag's version must match.
version = "0.2"
status = "Prototype"
status_details = ["v0.2 = v0.1 renamed controller-rail: silkscreen only, same copper", "v0.1 ordered from main", "board #1 brought up on the bench 2026-12-10", "runs the 3-row bench display through the trunk J4: 9 modules (6 STM32 + 3 PY32)"]
prerelease_note = "the v0.1 prototype renamed (silkscreen only; a v0.1 board is a v0.2 board). v0.1 was built, power, Wi-Fi, 12 V monitor, RS-485 bias and ENUM drive pass on the bench; it runs the bench display (three rows, nine STM32 and PY32 modules) through the trunk connector and updates module firmware over the bus."

[bringup]
"Power (12 V in, 5 V buck, dev board 3V3)" = "pass"
"USB back-feed (VBUS 0 V on both ports with 12 V on)" = "pass"
"Wi-Fi, web UI, console" = "pass"
"INA226 voltage, Display off / on" = "pass"
"INA226 current (shunt on J6)" = "pending"
"RS-485 idle bias and termination" = "pass"
"ENUM drive (3.3 V running, 0 V in reset)" = "pass"
"RS-485 to a module (bench port J5)" = "pass"
"ENUM placement (one module, STM32 and PY32)" = "pass"
"Several modules on the bench port (3: 1 STM32 + 2 PY32)" = "pass"
"Module firmware updates over the bus (incl. mixed STM32 + PY32 broadcast)" = "pass"
"Trunk J4 (bench display: 3 rows, 9 modules)" = "pass"
"Full row, 30 rows on the trunk (ENUM level at the far module)" = "pending"
"Status LED" = "pass"
"Reverse-polarity blocking" = "pending"
"SETUP button, front panel (OLED, buttons, LEDs), fan" = "pending"
+++

## Summary

**v0.2 renames the board controller-rail** (it was released as `pcb/controller/v0.1`): the silkscreen reads "CONTROLLER RAIL v0.2" and the files are `split-flap-controller-rail-*`. Copper, drill, mask, paste, BOM and placement are identical to v0.1. It is the controller for displays fed by a mains PSU and a rail; the other two controller boards are in the [lineup](https://github.com/DrewFerg11/split-flap/blob/main/pcb/CONTROLLER-LINEUP.md).

The display's controller: a carrier for an ESP32-S3 dev board (WROOM-1 N16R8, pin rows 25.4 mm apart) in two 1×22 sockets. It is the
master and one end of the RS-485 trunk (120 Ω termination and fail-safe bias), drives the shared ENUM wire
through a buffer, takes 12 V from the PSU on its own leads (polyfuse, reverse-polarity FET, TVS, a 5 V buck
for the dev board), and reads the 12 V supply with an INA226 (whole-display current with an optional
external shunt). A bench port takes dupont leads to a module or a row.

## Known issues

- Every part was checked in JLC's placement preview (2026-11-30); check again after any re-upload.
- The silkscreen labels are 0.8 mm tall: order with JLC's high-precision silkscreen option if it is offered.
- Board #1 bring-up and its measurements: [BRINGUP-1.md](https://github.com/DrewFerg11/split-flap/blob/main/pcb/controller-rail/design/BRINGUP-1.md). Still to do: a full row and 30 rows on the trunk, reverse polarity, SETUP button, panel, fan, shunt.
- Bring-up used controller firmware `dev-ddcf1d7eba94`; its console and status LED issues were fixed in #82.
