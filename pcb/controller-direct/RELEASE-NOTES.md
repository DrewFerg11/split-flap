+++
# Notes for this release. The release tag's version must match.
version = "0.1"
status = "Prototype"
status_details = ["ordered 2026-12-23: 5 boards, 2 fully assembled (JLCPCB)", "not brought up yet"]
prerelease_note = "ordered, but no board has been powered yet, and the firmware does not switch its module power on yet. Wait for the bring-up results before ordering your own."

[bringup]
"Power (12 V in, 5 V buck, dev board 3V3)" = "pending"
"USB back-feed (VBUS with 12 V on)" = "pending"
"Reverse-polarity blocking" = "pending"
"Module power switch (soft start, turn-off)" = "pending"
"Over-current latch (INA226, 4.9 A)" = "pending"
"RS-485 and ENUM to a row" = "pending"
"All four rows, 3 × 15 modules" = "pending"
"Wi-Fi in the closed end cap" = "pending"
+++

## Summary

First release. The controller for self-contained displays of up to 48 × 33 mm modules, such as a 3 × 15 message board.
One 12 V barrel jack powers the controller and every module, with no rail and no separate PSU. Four fused row outputs
take any split up to 16 modules per row. Module power goes through a firmware-controlled switch with a soft start and a
hardware over-current shutdown.

It carries the same ESP32-S3 dev board as controller-rail, in two 1 × 22 sockets. Which controller to use:
`pcb/CONTROLLER-LINEUP.md`.

The Gerbers, BOM and placement file are the exact files uploaded for the order of 2026-12-23.

## Known issues

- **The controller firmware does not support this board's module power switch yet.** Current builds never turn it on, so
  the modules get no power. Bench work beyond the board itself waits for that firmware.
- **12 V only.** A 19 V laptop adapter can damage the board.
- A reversed row lead puts 12 V on ENUM: key the harness at the module end. The module at the head of each row must be
  v0.3 or newer.
- Every part was checked in JLC's placement preview (2026-12-23); check again after any re-upload.
- The fit in the end cap has not been checked. `fitcheck.stl` is a printable model for a dry fit.
