# Controller firmware: requirements and plan

**Status (2026-12-04):** draft for review. Once agreed, each phase becomes a GitHub issue; this file stays
as the record of what the controller firmware must do and why.

**Target:** ESP32-S3-WROOM-1 N16R8 (dual core, 16 MB flash, 8 MB octal PSRAM) on the
[controller-rail board](../../pcb/controller-rail/design/DESIGN-1.md), the only supported target (the earlier
`esp32dev` and `c3` bench envs were removed).

## 1. Goals

One firmware that every display runs. It:

1. is installed from a web page on the project site, with no toolchain;
2. updates itself over Wi-Fi from this repository, with rollback;
3. installs, updates, reverts and erases the **module boards' firmware** over the RS-485 bus, with no
   per-board cable (only the very first flash of a module is manual, over SWD);
4. has a web UI and JSON API on the local network;
5. integrates with Home Assistant over MQTT;
6. keeps working as a display with no network.

## 2. Requirements

IDs are for traceability into the issues.

### Install and update (controller)

| ID | Requirement |
|---|---|
| U1 | Flash a blank S3 from the Pages site with ESP Web Tools (Chrome/Edge, Web Serial). The page lists every released controller and app firmware, newest stable first, pre-releases marked. |
| U2 | Over-the-air update from the web UI and from Home Assistant (update entity), pulling from **this repository only**: the Pages `firmware/index.json` (see §4). No other source is configurable in a release build. |
| U3 | `index.json` entries carry version, chip, project, size, SHA-256, URL and a pre-release flag. The controller verifies the hash and the image's project and chip before switching slots. |
| U4 | Two OTA app slots, automatic rollback: the new image is marked valid only after N seconds up with the bus initialised (and Wi-Fi connected, if configured). |
| U5 | A manual upload (`.bin` through the web UI) for offline or development use. |
| U6 | Update checks are opt-in, at most daily. Installing needs a user action (button in the UI or HA) by default; **auto-install is an option**, off by default. |
| U10 | Channel: stable releases only by default. An "include pre-releases" setting shows `v0.x` and `-rc` builds too. Until v1 every release is a pre-release, so that setting has to be on to see any update. |
| U7 | Wi-Fi, MQTT, module settings and `board.json` survive an update and a rollback (NVS and LittleFS are not touched). |
| U8 | The running firmware reports its version, build and project; `dev-<sha>` for local builds. |
| U11 | Anonymous update counts: after a catalog install is confirmed, and after a catalog module image is downloaded, one GET to the project's GoatCounter carrying only `ota/<project>/<version>/<target>`. On by default, off from the Update page; a failed send never affects the update. |
| U9 | Development only: ArduinoOTA in a separate password-protected bench env, `controller-ota` (delivered in phase 5, named in #13). It is never part of a release image; release firmware has no ArduinoOTA server. |

### Module firmware management

| ID | Requirement |
|---|---|
| M1 | The first flash of a module (bootloader + application) is manual, over SWD. After that no cable is needed. |
| M2 | The controller **updates** one module, a row, or all modules from an image it holds, with per-module progress and result. |
| M3 | **Revert:** put any previously released version back on any module. The controller keeps the images it has used (LittleFS) and can fetch others from `index.json`; downgrades are allowed but explicit. |
| M4 | **Erase:** wipe a module's application so it stays in its bootloader, reachable on the bus. |
| M5 | **Recover:** a module with a bad or interrupted image stays in its bootloader and can be re-flashed; the bootloader is never erased by the bus. |
| M6 | Modules in the bootloader take part in discovery, so a blank or erased module is found by UID and can be flashed like any other. |
| M7 | Wrong-chip or wrong-board-revision images are refused (STM32G031 v0.2 and PY32 v0.3 boards are different builds). |
| M8 | The controller knows each module's application version, bootloader version, chip and board revision, and shows which are out of date (web UI and HA). |
| M9 | A broadcast update (all modules at once, controller re-sends only missing chunks) so 63+ modules update in minutes, not hours. |
| M10 | Module images are published with the module release (`fw/module/*`) and listed in the same `index.json`, with their header (size, CRC-32, version, chip, revision). |
| M11 | A module image can also be uploaded through the web UI (offline use), like U5 for the controller; the same header, chip and revision checks apply. |

### Web UI and API

| ID | Requirement |
|---|---|
| W1 | JSON API first; the pages are static files calling it, so other tools can use the same API. Routes documented in the README. |
| W2 | Pages: status, modules (with firmware versions and per-module actions), module settings, board layout, network, MQTT, app section, update, and module firmware (flash / revert / erase). |
| W3 | Live module status over Server-Sent Events. |
| W4 | No CDN or third-party requests (the controller may have no internet); plain HTML/CSS/JS, assets under ~100 KB gzipped, in LittleFS. |
| W5 | Optional admin password (stored hashed) protecting every write; off by default on the LAN, and documented. Secrets are never served back. |
| W6 | Handlers never block on the bus: they post jobs and return. |
| W7 | **Config backup and restore:** download and upload module settings, the UID-to-cell map and `board.json` as one file, so replacing the ESP loses nothing. |

### Network

| ID | Requirement |
|---|---|
| N1 | Credentials in NVS (own namespace), never in the source or logs. |
| N2 | Setup hotspot `split-flap-XXXX` with a captive portal when there is no saved network; also on SETUP / NEXT held at power-up, BOOT held for 5 s, or the panel's Wi-Fi page. A saved network that can't be joined is retried and never opens the hotspot by itself (the hotspot has no password); one opened by hand beside a saved network closes after 10 minutes unused. On the carrier, hold DO on the Reset page for ~10 s to clear the network profile. A dedicated SETUP input on a build without panel controls can also reset the profile. |
| N3 | **Improv Wi-Fi over serial** so the first setup can be done from the flasher page right after flashing. |
| N4 | Reconnect with backoff; the display keeps working on its own while offline. |
| N5 | mDNS hostname `split-flap-XXXX.local` (settable) with an `_http._tcp` service. |
| N6 | SNTP with a configurable POSIX time zone; apps read the clock through the runtime and treat time as unknown until synced. |
| N7 | Console commands for headless setup: `wifi`, `wifi set`, `wifi forget`, `mqtt set`; passwords never echoed. |

### Home Assistant (MQTT)

| ID | Requirement |
|---|---|
| H1 | MQTT discovery; one HA device (`split-flap-XXXX`), base topic `split-flap/<id>/`, last will / availability, republish discovery on `homeassistant/status` = online. Optional TLS. |
| H2 | Controller entities: status, modules found, modules with errors, bus timeouts, Wi-Fi signal, firmware version (HA `update` entity), 12 V supply and current (when a shunt is configured), home all, stop all, scan, pause updates, text. |
| H3 | A per-module firmware-version sensor or attribute list, and an "outdated modules" count. |
| H4 | Apps add entities through the runtime (`sensor`, `binary_sensor`, `select`, `switch`, `button`, `number`, `text`) with a few lines; the library does discovery, topics and availability. |
| H5 | A generic `display/set` command topic taking JSON, so HA automations can drive the board. Unknown items are rejected per cell, never guessed. |
| H6 | Never blocks the runtime; survives broker and HA restarts. |

### Runtime and display

| ID | Requirement |
|---|---|
| R1 | A non-blocking bus worker (own FreeRTOS task, on the S3's second core where it helps); nothing else touches the UART. No call from `loop()` blocks for more than 5 ms. |
| R2 | 63+ modules: `ADDR_MAX` in `sfbus.h` and `MAX_ADDR` in `sfctl` raised together (a module-firmware change too). No row count anywhere in the code. |
| R3 | Display model from `board.json`: a grid of cells (row, column, drum, module). Apps say "row 4 = LIVERPOOL, 38, 22"; the runtime plans and sends only changed cells. Modules move forward only. |
| R4 | App API: an app is an object the runtime calls (`begin`, `loop`, `onCommitDone`); each app is its own PlatformIO project linking `lib/sfctl`. |
| R5 | The serial console keeps working unchanged on top of the runtime, alongside any app. |
| R6 | Module settings stay in the `ltmhost` namespace; later also keyed by UID (issue #24), with a one-time migration. |

### Controller board services

| ID | Requirement |
|---|---|
| B1 | Pin map for the controller-rail board: status LED GPIO15, SETUP / panel NEXT GPIO16, panel DO GPIO18, I²C 8/9, INA226 alert 17, panel LED1 GPIO1 and LED2 GPIO14, fan GPIO42, ENUM GPIO7, bus GPIO4/5/6. |
| B2 | 12 V monitor (INA226): supply voltage always; current only when a shunt is configured, otherwise reported as unavailable. |
| B3 | 12 V lost while the ESP stays alive (USB): stop bus traffic, hold ENUM low, report "display off"; on return, re-address and home. |
| B4 | Optional OLED front panel with the page / action menu in the board design §7.4; works with Wi-Fi down. |
| B5 | Fan PWM from a temperature reading, off when cool. LEDs dimmable. |
| B6 | One image for controller-rail, controller-direct and controller-mini. Read the board ID (GPIO3, and GPIO11 for mini) before any other pin is set up; on an unclear reading keep module power and the bus off and warn. |
| B7 | Module power switch on direct and mini: off at boot, on only with a good supply and a discharged module rail; bounded retries; never switch back on by itself after an over-current trip. Direct's INA226 limit is programmed and read back before the switch goes on, and checked while it is on. |

## 3. Architecture

```
 ┌─ apps (premier-league, …) ────────────────────────────┐
 │  App API: begin / loop / onCommitDone, settings, HA   │
 ├─ services ────────────────────────────────────────────┤
 │  web (API + UI + SSE) · MQTT/HA · OTA · Wi-Fi · time  │
 │  console · panel · power monitor                      │
 ├─ runtime (lib/sfctl) ─────────────────────────────────┤
 │  display model · module registry · job queue          │
 │  module-update job (image store, chunking, progress)  │
 ├─ bus worker (own task) ───────────────────────────────┤
 │  UART + DE, sfbus framing, retries                    │
 └───────────────────────────────────────────────────────┘
```

- **Partitions (16 MB):** bootloader, NVS, `otadata`, two app slots (sized for Wi-Fi + web + TLS), LittleFS
  (web assets, `board.json`, module image store). A custom table in the repo; the NVS and LittleFS
  partitions are never written by an update.
- **Releases:** `fw/controller/vX.Y.Z` builds the S3 image (`controller`). The release workflow also
  publishes to Pages: `firmware/<component>/<version>/<env>/` (binaries and an ESP Web Tools manifest) and
  the one `firmware/index.json`. The same file feeds the flasher page, controller OTA and module images.
- **Module images** are separate components in `index.json` (`fw/module/*`), one entry per chip and board
  revision. The controller downloads one, stores it in LittleFS, and streams it over the bus.
- **Trust:** HTTPS to Pages with a CA bundle (no `setInsecure()`), SHA-256 from `index.json`. Image signing
  is not planned for v1 (see open questions).

## 4. `index.json`

```json
{
  "schema": 1,
  "components": {
    "controller": {
      "versions": [
        { "version": "0.2.0", "prerelease": true, "released": "2027-01-10",
          "release_url": "https://github.com/DrewFerg11/split-flap/releases/tag/fw/controller/v0.2.0",
          "envs": { "controller": { "manifest": "firmware/controller/0.2.0/controller/manifest.json",
                            "ota": "firmware/controller/0.2.0/controller/firmware.bin",
                            "size": 1234567, "sha256": "…",
                            "chip": "ESP32-S3", "project": "controller" } } }
      ]
    },
    "module": { "versions": [ { "version": "…", "images": { "py32-v0.3": { "url": "…", "sha256": "…" } } } ] }
  }
}
```

Paths resolve from the Pages site root. The release publisher writes the catalog and browser install manifests from the gated build artifacts. See [RELEASING.md](../../.github/RELEASING.md) for the catalog fields.

## 5. Plan

Each phase ends with something that runs on the bench and can be released as a pre-release. Native unit
tests (`pio test -e native`) for everything hardware-free; CI stays green.

| Phase | What | Requirements | Issue today |
|---|---|---|---|
| 0 | **S3 bring-up env.** `s3` env for the N16R8 (16 MB, octal PSRAM, custom partition table with two OTA slots + LittleFS), controller-board pin map, console working on the new board, bus to modules, ENUM chain. | B1, part of U4 | new |
| 1a | **Bus runtime.** Bus worker, non-blocking console, configurable module registry and expanded address limits. | R1, R2, R5 (console behavior), R6 | #10 |
| 1b | **Display model and app API.** Load `board.json`, track display commits and run the console alongside the app. | R3, R4, R5 (app integration) | #51 |
| 2 | **Network.** Wi-Fi, setup hotspot + captive portal, Improv serial, mDNS, SNTP, status LED, `wifi` commands. | N1–N7 | #11 |
| 3 | **Web UI and API.** API, pages (without the update pages), SSE, password, config backup/restore. | W1–W7 | #12 |
| 4 | **Home Assistant.** MQTT discovery, controller entities, app entity API, `display/set`. | H1, H2, H4–H6 | #14 |
| 5 | **Release pipeline, flasher and controller OTA.** Release workflow publishes binaries, manifests and `index.json` to Pages; flasher page; OTA from `index.json` with hash and project/chip checks, rollback, manual upload, update entity in HA, the `controller-ota` bench env (U9, not in release images). | U1–U10 | #30, #13 |
| 6 | **Module firmware management.** Bus bootloader for each module chip (STM32 v0.2 and PY32 v0.3), transfer protocol, image store, update / revert / erase / recover, version reporting, outdated-module view in UI and HA. | M1–M10, H3 | #27 (rewrite) |
| 7 | **Controller board services.** INA226, display-off / power-return handling, OLED panel, fan, LED dimming. | B2–B5 | new |
| 8 | **Premier League app.** Data source, modes, HA entities, drum tables generated from `flap-sets.json`. | — | #15 |

Order notes:

- Phases 2–4 can overlap once phase 1 lands. Phase 5 needs phase 3 for its UI and a first tagged release
  to publish; the flasher page itself only needs the release pipeline, so it can ship earlier.
- Phase 6 changes `sfbus.h` and both module firmwares. Raising `ADDR_MAX` (phase 1) is the first such
  change; keep protocol and module changes together where we can, and bump `FW_VERSION`.
- Phase 7 is small and independent; the board's bring-up checks (board design §13 item 9) happen during
  phase 0.

## 6. Module bootloader: design constraints

To be settled in phase 6, before the issue is written.

- **Ping needs more than a one-byte `fw`:** application version, bootloader version, chip ID and board
  revision, so the controller can pick and refuse images (M7, M8). This is a protocol change.
- **Revert without two slots:** a module with a single application slot can't roll itself back, so the
  controller keeps the old image and re-sends it. Revert is therefore a normal update to an older version.
- **Erase** removes the application and leaves the bootloader running, answering on the bus and in
  discovery (M4, M6).
- **Header and checks:** size, CRC-32, version, chip, revision. Never erase the bootloader over the bus.
- **PY32 specifics** (from [`pcb/module-board/design/DESIGN-v0.3.md`](../../pcb/module-board/design/DESIGN-v0.3.md),
  not the STM32 `DESIGN-1.md`): flash timings loaded from the factory area (0x1FFF0F00) before any write; the
  board revision (the source of M7's v0.3 check) is compiled into the bootloader (`boot-py32`), which is itself
  flashed once over SWD per board (decided 2026-12-10, in place of a revision word in a reserved flash page).
- **Which bootloader:** M4/M5/M6 mean our own bus bootloader. The chip's ROM bootloader is a different thing
  and is not used (v0.3 removed its BOOT0 pads; updates in the field go over the bus).
- **Pacing:** page erase takes ~20–40 ms, so chunks are paced; modules acknowledge or report missing ranges
  after the broadcast (M9).

## 7. Open questions

| # | Question |
|---|---|
| 1 | **Open.** PY32F003 flash size: how much is left for application + bootloader (decides whether a second slot is ever possible)? Check when the v0.3 boards arrive (week of 2026-12-07); phase 6 waits on it. |
| 2 | **Decided (2026-12-04): no signing in v1; a future improvement.** Signing means every release image carries a cryptographic signature made with a private key only the maintainer holds, and the controller refuses anything it can't verify against a public key built into its firmware. TLS + SHA-256 already protect against corruption and against someone tampering with the download in transit; signing would additionally protect against the Pages site or this repo being compromised. Revisit after v1. |
| 3 | Decided: auto-install is an option, off by default (U6). |
| 4 | Decided: module images can be uploaded through the web UI (M11). |
| 5 | Decided: controllers see only stable releases by default (U10). The first stable release is v1, once the firmware and controller code are stable. |
| 6 | Decided: setup hotspot after ~1 minute without a joinable network (N2, board design §10). Issue #11 was updated to match. **Changed 2026-12-31 (#232):** with a saved network the hotspot no longer opens by itself, because it has no password and a dropped network would let anyone in range re-provision the controller. It opens from the SETUP or BOOT button or the panel. |

## 8. Existing issues to update when this is agreed

#10 and #11 assume a single-core C3 as the target: rewrite for the S3 (the S3 is the only supported target; the `esp32dev` and `c3` envs were later removed). #13 should use
`index.json` instead of the GitHub releases API. #27 targets the STM32 only and has no revert or erase.
#14 gains the module-version entities and the 12 V sensors.
