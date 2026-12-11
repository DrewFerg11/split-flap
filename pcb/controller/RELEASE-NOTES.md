+++
# Notes for this release. The release tag's version must match.
version = "0.1"
status = "Prototype"
status_details = ["ordered from main", "board #1 brought up on the bench 2026-12-10", "3 modules (1 STM32 + 2 PY32) chained on the bench port; trunk J4 not yet tested"]
prerelease_note = "the first prototype: built, power, Wi-Fi, 12 V monitor, RS-485 bias and ENUM drive pass on the bench; places and drives an STM32 module (v0.1) and PY32 modules (v0.3), three chained on the bench port, and updates module firmware over the bus."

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
"Four modules, trunk J4" = "pending"
"Status LED" = "pass"
"Reverse-polarity blocking" = "pending"
"SETUP button, front panel (OLED, buttons, LEDs), fan" = "pending"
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
- Board #1 bring-up and its measurements: [design/BRINGUP-1.md](design/BRINGUP-1.md). Still to do: four modules and the trunk (J4), reverse polarity, SETUP button, panel, fan, shunt.
- Bring-up used controller firmware `dev-ddcf1d7eba94`; its console and status LED issues were fixed in #82.
