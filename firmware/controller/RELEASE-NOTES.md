+++
# Notes for this release. The release tag's version must match.
version = "0.1.0-rc.6"
status = "Release candidate"
status_details = ["bench-tested on controller-rail v0.1 (ESP32-S3)", "controller-rail is the only supported target so far"]
prerelease_note = "a release candidate, published so other tools (the emulator, the web flasher) can pin a version. Bench-tested only; not yet run on a full display. Pair it with module firmware v0.1.0-rc.2."

[bringup]
"Wi-Fi setup, web UI, console" = "pass"
"Placing modules over the ENUM chain (STM32 and PY32)" = "pass"
"Module firmware updates over the bus (mixed STM32 + PY32 broadcast)" = "pass"
"12 V monitor, Display off / on" = "pass"
"Over-the-air update from the firmware catalog" = "pass"
"Web UI pages arrive with an over-the-air update" = "pass"
"Hot-plugged module placed and homed without a restart" = "pending"
"Home Assistant (MQTT discovery)" = "pending"
"Full display on the trunk" = "pending"
+++

## Summary

Firmware for the display's controller: the RS-485 bus master. It places the modules, drives the display,
and manages module firmware over the bus (update, revert, erase). It serves a web UI and JSON API, joins
Home Assistant over MQTT, and updates itself over Wi-Fi from the firmware catalog. Without a network it
still runs the display.

One build, `controller`, for controller-rail (`pcb/controller-rail`, ESP32-S3-DevKitC-1 N16R8); the same
image is meant for all three controller boards once their profiles exist. A second asset set, `controller-qemu`, is the
same firmware for the emulator's QEMU runs (radio off, DIO flash); it is not for a real board and the web
installer doesn't offer it.

Install from the [firmware guide](https://drewferg11.github.io/split-flap/guide/firmware/) (desktop Chrome
or Edge).

## Changes in this candidate

- **Update page:** **Installed** and **Available** side by side. Installed shows the version, the controller
  release an app is built on, and labels a dev build. **Find apps** lists the plain controller as
  **No app: controller only**.
- **Modules page:** in board order (row, then column). **Identify** now also turns an idle module's drum once
  (module firmware v0.1.0-rc.2). A module application below 0.1.0 is a development build: shown as
  "dev N" and never marked out of date by a release.
- **Layout page:** a drop-down of each cell's flaps; choosing one moves that cell's module there for testing
  (the app is paused first). Moves check the module's UID, so a reassigned address can't move another module.
- **App page:** help text under each control, the app's own title, and selects whose choices change while
  running (`Entities::dynamicOptions()`).
- **Flap cycle** (Modules page, `POST /api/modules/cycle`): a bench test that pauses the app, homes every
  module (each acknowledges), then steps them all together by a chosen number of flaps with a chosen pause,
  until stopped. Every module must finish each step on its flap, or the cycle stops.
- **App page:** an app can offer a log (`/api/app/log`), shown under **Match log** when it does.
- **`board.json` `"enum": "right"`** for a board whose ENUM chain enters each row at its last column.
- The console's `map` no longer sends identify (which now turns the drum).

## Upgrading

From rc.5, **Check now** then **Install available update**. From rc.2 to rc.4 this also updates over Wi-Fi. Those releases have no **Check now** button yet: on the
**Update** page tick **Check for updates daily** and **Include pre-releases** and save. A controller that
has never checked looks straight away; otherwise the check runs within 24 hours of the last one. Then
select **Install available update**. To skip the wait, use **Upload and install** with this release's
raw controller application binary (`firmware.bin`, not the USB installer image). The new pages come with
it either way. From rc.1, install once over USB from the firmware guide (rc.1 used a different build name).

## Known issues

- Over-the-air updates, Home Assistant and hot-plug placement have not been checked against a published
  release yet.
- The layout (and UID bindings) load at boot: restart after **Assign to cell** or a layout edit.
