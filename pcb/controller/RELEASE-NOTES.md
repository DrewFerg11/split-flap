+++
# Notes for this release. The release tag's version must match.
version = "0.1"
status = "Prototype"
status_details = ["not yet ordered", "not yet brought up"]
prerelease_note = "the first prototype: designed and checked (ERC, DRC), not yet built."

[bringup]
"Power (12 V in, 5 V buck, dev board 3V3)" = "not tested"
"RS-485 to modules (bench port and trunk)" = "not tested"
"ENUM placement" = "not tested"
"INA226 voltage / current" = "not tested"
"Status LED, SETUP button, front panel (OLED, buttons, LEDs)" = "not tested"
+++

## Summary

The display's controller: a carrier for an ESP32-S3-DevKitC-1 (N16R8) in two 1×22 sockets. It is the
master and one end of the RS-485 trunk (120 Ω termination and fail-safe bias), drives the shared ENUM wire
through a buffer, takes 12 V from the PSU on its own leads (polyfuse, reverse-polarity FET, TVS, a 5 V buck
for the dev board), and reads the 12 V supply with an INA226 (whole-display current with an optional
external shunt). A bench port takes a module directly.

## Known issues

- JLC rotations for most parts are unverified: check every part in JLC's placement preview.
