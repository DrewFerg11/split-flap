+++
# Notes for this release. The release tag's version must match.
version = "0.1.0-rc.2"
status = "Release candidate"
status_details = ["bench-tested on controller board v0.1 (ESP32-S3)", "the controller board is the only supported target"]
prerelease_note = "a release candidate, published so other tools (the emulator, the web flasher) can pin a version. Bench-tested only; not yet run on a full display. Pair it with module firmware v0.1.0-rc.1."

[bringup]
"Wi-Fi setup, web UI, console" = "pass"
"Placing modules over the ENUM chain (STM32 and PY32)" = "pass"
"Module firmware updates over the bus (mixed STM32 + PY32 broadcast)" = "pass"
"12 V monitor, Display off / on" = "pass"
"Over-the-air update from the firmware catalog" = "pending"
"Home Assistant (MQTT discovery)" = "pending"
"Full display on the trunk" = "pending"
+++

## Summary

Firmware for the display's controller: the RS-485 bus master. It places the modules, drives the display,
and manages module firmware over the bus (update, revert, erase). It serves a web UI and JSON API, joins
Home Assistant over MQTT, and updates itself over Wi-Fi from the firmware catalog. Without a network it
still runs the display.

One build, `controller`, for the controller board (ESP32-S3-DevKitC-1 N16R8). Controller builds are named
after the board they run on (`pcb/controller`), not the chip.

Install from the [firmware guide](https://drewferg11.github.io/split-flap/guide/firmware/) (desktop Chrome
or Edge).

## Upgrading from v0.1.0-rc.1

rc.1 named this build `esp32s3-n16r8`. A controller checks that an update carries its own build name, so
rc.1 can't update itself to rc.2: install rc.2 once over USB from the firmware guide. Later releases update
over Wi-Fi as usual.

## Known issues

- No display application yet: the Premier League app is #15.
- Over-the-air updates and Home Assistant have not been checked against a published release yet.
