+++
# Notes for this release. The release tag's version must match.
version = "0.1"
status = "Prototype"
status_details = ["ordered 2026-12-23: 5 boards, 2 assembled (JLCPCB)", "not brought up yet"]
prerelease_note = "ordered, but no board has been powered yet, and the firmware does not switch its module power on yet. Wait for the bring-up results before ordering your own."

[bringup]
"No short across the eFuse (U1)" = "pending"
"Power (12 V in, 3.3 V)" = "pending"
"Reverse-polarity blocking" = "pending"
"USB-C (flash, console, 12 V on and off)" = "pending"
"Module output (soft start, 3 A breaker, short circuit)" = "pending"
"RS-485 and ENUM, 12 modules on one chain" = "pending"
"Wi-Fi in the closed end cap" = "pending"
+++

## Summary

First release. The smallest controller, for one- or two-row desk displays of up to 12 modules on one chain. The
ESP32-S3-WROOM-1 module is soldered to the board, which has its own USB-C port and one 12 V barrel jack. An eFuse
switches the module power, with a soft start, a 3 A breaker and a current reading. 57 × 37 mm, 4 layers.

Which controller to use: `pcb/CONTROLLER-LINEUP.md`.

The Gerbers, BOM and placement file are the exact files uploaded for the order of 2026-12-23. JLC fits 64 parts; the
ESP32 module and the terminal are soldered by hand. The `-full` files are for having JLC fit those two as well. No board
has been ordered that way yet.

## Known issues

- **The controller firmware does not support this board's module power switch yet.** Current builds never turn it on, so
  the modules get no power. Bench work beyond the board itself waits for that firmware.
- **Check U1 for a short between its input and output before first power.** Its pads are 0.20 mm apart, and a solder
  bridge there would bypass the module power switch.
- **12 V only.** A 19 V adapter can damage the board. Use a 12 V 3 A adapter.
- USB does not power the board: flashing needs the 12 V adapter plugged in.
- Every part was checked in JLC's placement preview (2026-12-23); check again after any re-upload.
