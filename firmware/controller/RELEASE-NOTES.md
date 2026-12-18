+++
# Notes for this release. The release tag's version must match.
version = "0.1.0-rc.5"
status = "Release candidate"
status_details = ["bench-tested on controller board v0.1 (ESP32-S3)", "the controller board is the only supported target"]
prerelease_note = "a release candidate, published so other tools (the emulator, the web flasher) can pin a version. Bench-tested only; not yet run on a full display. Pair it with module firmware v0.1.0-rc.1."

[bringup]
"Wi-Fi setup, web UI, console" = "pass"
"Placing modules over the ENUM chain (STM32 and PY32)" = "pass"
"Module firmware updates over the bus (mixed STM32 + PY32 broadcast)" = "pass"
"12 V monitor, Display off / on" = "pass"
"Over-the-air update from the firmware catalog" = "pending"
"Web UI pages arrive with an over-the-air update" = "pending"
"Hot-plugged module placed and homed without a restart" = "pending"
"Home Assistant (MQTT discovery)" = "pending"
"Full display on the trunk" = "pending"
+++

## Summary

Firmware for the display's controller: the RS-485 bus master. It places the modules, drives the display,
and manages module firmware over the bus (update, revert, erase). It serves a web UI and JSON API, joins
Home Assistant over MQTT, and updates itself over Wi-Fi from the firmware catalog. Without a network it
still runs the display.

One build, `controller`, for the controller board (ESP32-S3-DevKitC-1 N16R8). Controller builds are named
after the board they run on (`pcb/controller`), not the chip. A second asset set, `controller-qemu`, is the
same firmware for the emulator's QEMU runs (radio off, DIO flash); it is not for a real board and the web
installer doesn't offer it.

Install from the [firmware guide](https://drewferg11.github.io/split-flap/guide/firmware/) (desktop Chrome
or Edge).

## Changes in this candidate

- **The web UI is compiled into the firmware.** Before, the pages lived only on LittleFS, so an update
  over Wi-Fi left a controller serving the pages from its first USB install. Pages and firmware now
  update and roll back together; LittleFS keeps `board.json`, module images and app data.
- **Update page:** **Check now** runs the catalog check straight away (daily checks on, clock set), and
  **Find apps** lists and installs the display apps in the catalog for this board.
- **App page**, built from the controls each app registers for Home Assistant: drop-downs, switches,
  buttons and readings, plus Pause updates, Home all, Stop all and Display text. The app's raw settings
  stay under **Settings JSON**. Apps need no web code for it.
- **Modules page:** **Find modules** places every module on the ENUM chain, including ones plugged in
  since boot, and homes the new ones (**Scan** is now **Refresh**). **Assign to cell** binds a module's
  UID to a layout cell, so the display follows the module when placement reorders addresses; **Restart
  controller** applies it. Module erase checks the module's UID and is refused while it moves.
- **Hot-plug:** while nothing moves, the controller checks every 10 seconds for a module without an
  address, places it and homes it. A module that can't be placed makes the check back off to 10 minutes.
- New API: `/api/update/check`, `/api/update/apps`, `/api/controls`, `/api/modules/place`,
  `/api/modules/{address}/map` and `/api/restart`. See the controller README.

## Upgrading

From rc.2 to rc.4 this updates over Wi-Fi. Those releases have no **Check now** button yet: on the
**Update** page tick **Check for updates daily** and **Include pre-releases** and save. A controller that
has never checked looks straight away; otherwise the check runs within 24 hours of the last one. Then
select **Install available update**. To skip the wait, use **Upload and install** with this release's
raw controller application binary (`firmware.bin`, not the USB installer image). The new pages come with
it either way. From rc.1, install once over USB from the firmware guide (rc.1 used a different build name).

## Known issues

- Over-the-air updates, Home Assistant and hot-plug placement have not been checked against a published
  release yet.
- The layout (and UID bindings) load at boot: restart after **Assign to cell** or a layout edit.
