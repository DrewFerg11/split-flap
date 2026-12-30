+++
# Notes for this release. The release tag's version must match.
version = "0.1.0-rc.7"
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
"Starts paused; Paused / Active on the App page" = "pass"
"Hot-plugged module placed and homed without a restart" = "pending"
"Home Assistant (MQTT discovery)" = "pending"
"Full display on the trunk" = "pending"
+++

## Summary

Firmware for the display's controller: the RS-485 bus master. It places the modules, drives the display,
and manages module firmware over the bus (update, revert, erase). It serves a web UI and JSON API, joins
Home Assistant over MQTT, and updates itself over Wi-Fi from the firmware catalog. Without a network it
still runs the display.

One build, `controller`, for all three controller boards: it reads which board it is on at boot. It is proven on
controller-rail (`pcb/controller-rail`, ESP32-S3-DevKitC-1 N16R8); the controller-direct and controller-mini profiles
have not run on hardware yet. A second asset set, `controller-qemu`, is the
same firmware for the emulator's QEMU runs (radio off, DIO flash); it is not for a real board and the web
installer doesn't offer it.

Install from the [firmware guide](https://drewferg11.github.io/split-flap/guide/firmware/) (desktop Chrome
or Edge).

## Changes in this candidate

- **The app starts paused** at every boot: it moves no modules until **Pause updates** is turned off (the
  **Paused** / **Active** button on the App page, Home Assistant, or the app's settings). While paused,
  every other page shows a banner with **Resume**.
- **Tabs:** Status, App, Modules, Layout, Network, Update, Backup.
- **Status page** in three groups:
  - **Display:** the app and the mode it shows; display power; a **Modules** tile (answering, homed,
    outdated, bus timeouts per minute); the app's readings.
  - **Power:** only what the board measures.
  - **Controller:** firmware, uptime, Wi-Fi with a signal word, time.

  Tiles link to their pages. Messages at the top clear after a few seconds.
- **Update page:** an app build reads "Premier League 0.1.0-rc.4, app · includes controller firmware
  0.1.0-rc.7"; the plain build reads "Controller firmware 0.1.0-rc.7, no app installed".
- **App page:**
  - the Display row (Paused / Active, Home all, Stop all) comes first;
  - an app's controls sit in titled panels;
  - a control can be hidden outside the modes it applies to;
  - a short choice is a row of buttons, with a description of each option;
  - read-only values are one line under the title;
  - entity hints `section`, `when` and `optionHelp` are web-only, left out of Home Assistant discovery;
  - **Display text** is no longer on the page. It stays a Home Assistant and console command; the Layout
    page sets any flap.
- **Modules page:**
  - **Rows:** fixed columns and one line per module. Test, Stop, Assign, Firmware and Settings sit under
    **More**. The flap box selects its number on focus, and Enter moves the drum.
  - **Module images:** grouped by board, newest first, development builds last. An **Added** date, a
    scrolling list, and a **Check now** button.
  - **Advanced → Keep development builds** (on by default; `GET`/`PUT /api/settings/modules`). Off, a
    release counts as newer than a dev build, so **Update outdated** replaces it.

## Upgrading

From rc.5 or rc.6: **Check now**, then **Install available update**. The app comes back **paused**: select
**Paused** on the App page (it turns **Active**) to let it move the modules again. From rc.2 to rc.4,
follow those releases' notes (**Check for updates daily** with **Include pre-releases**, or **Upload and
install** with this release's `firmware.bin`). From rc.1, install once over USB from the firmware guide.

## Known issues

- Over-the-air updates, Home Assistant and hot-plug placement have not been checked against a published
  release yet.
- The layout (and UID bindings) load at boot: restart after **Assign to cell** or a layout edit.
