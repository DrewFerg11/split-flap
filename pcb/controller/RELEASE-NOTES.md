+++
# Notes for this release. The release tag's version must match.
version = "0.1"
status = "Prototype"
status_details = ["ordered from main", "bench bring-up pending"]
prerelease_note = "the first prototype: design checks completed and fabrication ordered."

[bringup]
"Power (12 V in, 5 V buck, dev board 3V3)" = "not tested"
"RS-485 to modules (bench port and trunk)" = "not tested"
"ENUM placement" = "not tested"
"INA226 voltage / current" = "not tested"
"Status LED, SETUP button, front panel (OLED, buttons, LEDs)" = "not tested"
+++

## Summary

The display's controller: a carrier for an ESP32-S3 dev board (WROOM-1 N16R8, pin rows 25.4 mm apart) in two 1×22 sockets. It is the
master and one end of the RS-485 trunk (120 Ω termination and fail-safe bias), drives the shared ENUM wire
through a buffer, takes 12 V from the PSU on its own leads (polyfuse, reverse-polarity FET, TVS, a 5 V buck
for the dev board), and reads the 12 V supply with an INA226 (whole-display current with an optional
external shunt). A bench port takes dupont leads to a module or a row.

## Known issues

- Every part was checked in JLC's placement preview (2026-11-30); check again after any re-upload.
- The silkscreen labels are 0.8 mm tall: order with JLC's high-precision silkscreen option if it is offered.
- Not yet brought up: the bring-up checks are DESIGN-1 open item 9 (USB back-feed first).
