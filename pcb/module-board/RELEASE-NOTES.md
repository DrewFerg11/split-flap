+++
# Notes for this release. The release tag's version must match.
version = "0.2"
status = "Prototype"
status_details = ["not yet ordered: no v0.2 board has been built", "copper identical to v0.1 (10 boards built and brought up)"]
prerelease_note = "not yet built. v0.2 changes only the silkscreen; its copper is v0.1's, which is fully brought up, so it should behave the same. J3 with a ZH cable and the reverse-polarity test are still to do."

[bringup]
"Power (12 V in, 3.3 V rail)" = "pass"
"SWD flash" = "pass"
"LED, hall sensor, encoder" = "pass"
"Motor drive" = "pass"
"RS-485 (bridge + modules)" = "pass"
"Bus enumeration (ENUM chain, 6 modules in 2 rows)" = "pass"
"Motor current sense (ISEN)" = "pass"
"Motor on J3 with a ZH cable" = "pending"
"Reverse-polarity blocking" = "pending"
+++

## Summary

One small board per split-flap module: an STM32G031 drives a 12 V N20 encoder motor through a
DRV8870, homes on an A3144 hall sensor, and talks RS-485 to a single ESP32 controller. Boards
chain module to module through right-angle headers on the board edges, and the hall connector
and pinout are the same as on the SplitFlap v5.1 board, so existing sensor leads plug in.

v0.2 changes the silkscreen only; the copper is v0.1's, which was built (10 boards) and brought up:

- Board name on the top side; the JP1 label reads `BUS END ONLY`.
- Bottom-side pin names on J3 (motor) and J5 (hall) fixed (v0.1 printed them mirrored).
- Fab files carry the revision in their names.

No v0.2 board has been ordered yet. The bring-up results on this page come from the ten v0.1 boards,
which have the same copper.

Measured supply current at 12 V (one module up to two rows of three): per 33 mm module about 15 mA
idle, 45 mA in ramped moves, 89 mA at full duty and 1.0 A stalled (the driver's current limit; the
firmware stops a stalled motor). The 5-pin chain carries it. See `design/current-measurements.md`.

## Known issues

- One v0.1 board received on RS-485 but never transmitted: U2 pin 20 (the transceiver's DE) was not
  soldered to its pad. Reflowed, it works; an assembly defect, not the design. Check U2 and U3 under
  a magnifier on new boards.
- Not yet tested: J3 with a ZH cable and a motor (J3 and J4 are continuity-checked), and Q1 blocking
  a reversed 12 V plug.
- Motor current reads 0 mA with the module firmware on `main` (it reads ISEN through the wrong pin);
  the fix is in a separate firmware PR. Reflash once it lands.
