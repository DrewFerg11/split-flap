# controller

The default controller: an ESP32 that drives [module boards](../module/) over the RS-485 bus, with a
serial console for bench work (calibrating, testing and running modules by hand). Every application
builds on the same library.

| Part | What |
|---|---|
| [`lib/sfctl/`](lib/sfctl/src/sfctl.h) | the controller library: bus requests and replies, scan, module status, each module's settings kept on the ESP32 and re-sent after it resets, calibration |
| [`lib/sfctl_core/`](lib/sfctl_core/src/calib.h) | hardware-free calibration maths (unit-tested) |
| [`src/main.cpp`](src/main.cpp) | the standalone serial console entry point |
| [`runtime.h`](lib/sfctl/src/runtime.h) | the app lifecycle and display API |
| [Native shim contract](lib/sfctl/native-shim-contract.md) | bus, console and platform services needed to run the controller on a host |
| [`../shared/sfbus.h`](../shared/sfbus.h) | the bus protocol, shared with the module firmware |

## Boards and wiring

| Env | Board | Bus UART | Console |
|---|---|---|---|
| `controller` | controller-rail, controller-direct and controller-mini (ESP32-S3, 16 MB flash, 8 MB PSRAM) | UART1: RX GPIO5, TX GPIO6 | native USB (port marked USB on a dev board) |

One image runs on all three controller boards ([`pcb/CONTROLLER-LINEUP.md`](../../pcb/CONTROLLER-LINEUP.md)); it reads which one it is on at boot ([below](#which-board)). The controller-direct and controller-mini profiles have not run on hardware yet. DE+RE is GPIO4. Each board has its own RS-485 transceiver. With a bench
board, use a MAX3485 adapter or the bridge board (a spare module board flashed with the module's
`bridge-stm32` env, wired to its J6 pads 5-7). The bridge board handles DE+RE itself. Wiring pages:
[`wiring/bench-max3485.html`](wiring/bench-max3485.html) (MAX3485 adapter) and
[`wiring/bench-bridge.html`](wiring/bench-bridge.html) (bridge board); open them in a browser.

    pio run -e controller -t upload           build + flash
    pio device monitor -e controller          console, then type ? for commands

The serial port is autodetected; add `upload_port` / `monitor_port` to an env to pin one. At boot it places
the modules (below) and selects the first one.

### Which board

Before it sets up any other pin, the firmware measures GPIO3 with the internal pull-down on:

| GPIO3 | Board |
|---|---|
| below 1.0 V | controller-rail, or a bare dev board |
| 1.2–1.8 V, and GPIO11 reads high | controller-mini |
| above 2.2 V | controller-direct |
| anything else | not recognised |

`info` prints the board and the reading, and `GET /api/status` has the board as `carrier.board`. On a board it doesn't recognise the firmware prints a warning, leaves module power and the bus off, and shows the reason on the web page.

| Signal | controller-rail | controller-direct | controller-mini |
|---|---:|---:|---:|
| RS-485 DE, RX, TX; ENUM; status LED | 4, 5, 6; 7; 15 | same | same |
| Setup button | 16 | 0 (BOOT) | 0 (BOOT) |
| I²C SDA / SCL | 8 / 9 | 8 / 9 | — |
| Module power switch | — | 2 | 2 |
| Module voltage (ADC) | — | 1 | 1 |
| Over-current latch (ADC) | — | 10 | — |
| Supply voltage (ADC) | INA226 | INA226 | 10 |
| Current | INA226 | INA226 | 8 (ADC) |

**BOOT button (controller-direct and controller-mini):** hold it for 5 seconds while the controller is running to open the Wi-Fi setup hotspot; the saved network is kept. Holding it through a reset starts the chip's ROM loader instead. On a dev board's UART port, a serial terminal that asserts DTR without RTS also holds this pin low.

### controller-rail board

Use the DevKitC-1 port marked **USB** for the native USB console. The same console is mirrored on the
port marked **UART** (UART0, GPIO43/44, 115200 8N1, also where ESP-IDF prints its boot log): output goes to
both, and commands are accepted from either. The UART port doesn't reset the controller when a terminal
opens it. With 12 V on and neither USB
port connected, check isolation and verify 0 V on VBUS at both ports before connecting a computer.
See [the board design and bring-up checks](../../pcb/controller-rail/design/DESIGN-1.md#13-open-questions).
At reset, and on the `info` command, the console reports the firmware version, uptime, flash size,
free heap and total/free PSRAM. Expect 16 MiB of flash (16,777,216 bytes) and about 8 MiB of usable
PSRAM. The reset banner is usually gone before the USB port reopens, so use `info`.

DTR and RTS on the S3's native USB port drive its reset logic: a terminal that asserts or toggles them
reboots the controller when the port opens or closes, and can leave it waiting in download mode until
RST is pressed. The `controller` environment sets `monitor_dtr = 0` and `monitor_rts = 0` for
`pio device monitor`. Other tools need both lines held low before the port opens (pyserial: set
`dtr = False` and `rts = False`, then `open()`).

| Signal | GPIO |
|---|---:|
| RS-485 DE+RE | 4 |
| RS-485 RX / TX (UART1) | 5 / 6 |
| ENUM | 7 |
| Status LED | 15 |
| SETUP / panel NEXT | 16 |
| Panel DO | 18 |
| I²C SDA / SCL | 8 / 9 |
| INA226 alert | 17 |
| Panel LED1 / LED2 | 1 / 14 |
| Fan PWM | 42 |

For a custom bench setup, start with `sfctl::defaultPins()`, adjust the required fields, and pass the
map to `sfctl::begin(sfctl::defaultBus(), pins)` in the sketch. The console configures only the bus
and ENUM pins. The LED, button, I²C, alert and fan assignments are available for board services.

The [16 MiB partition table](partitions-s3.csv) reserves NVS at its existing offset, an OTA selection
partition, two 4 MiB app slots and 7.94 MiB for LittleFS (`board.json`, module images and app data).
LittleFS uses the `spiffs` partition label and subtype expected by Arduino-ESP32. OTA and rollback
will use these slots in a later phase. A regular USB upload with this layout writes the boot files
and app while leaving NVS and LittleFS in place. A full flash erase clears both data partitions,
and a filesystem upload replaces LittleFS contents. The first switch from the old S3 layout moves
the filesystem to a new offset.

## Placing modules (ENUM chain)

Boards flashed with the module's `node-stm32` env have no address of their own; `enum` (and boot) gives them 1, 2, 3...
in order along the row. Wire the ESP's **ENUM pin to pin 5 of the row's plug** (the first board's right-edge
header; its `ENUM_IN`), on top of the usual bus wires and a common GND:

The ENUM pin is GPIO7.

It is a 3.3 V logic signal: never 12 V. `Pins.enumHead = -1` turns the pin off if you tie pin 5 to 3.3 V instead.
With the bridge board in front of the row, no ENUM wire is needed: the bridge build holds its ENUM_OUT high,
so board 1 starts the chain.
Output lists each module's address and its position in the row (0 = next to the plug).

Placement runs at boot, after the display supply recovers, from `enum`, and from **Find modules** on the web
UI's Modules page. Find modules also homes every module that reports not homed (one plugged in or reset since
the last placement); modules already homed don't move. **Refresh** only pings the addresses already given
out, so it can't find a module that has just been plugged in.

Hot-plug: every 10 seconds while no module moves, the controller sends one discover round. Only a module
without an address answers it, and answering changes nothing, so the check is harmless. If a module answers,
the controller places all the modules again and homes the new one. A module that still answers right after
a placement can't be placed (check its ENUM wiring); the check then waits twice as long each time, up to
10 minutes, until the bus is quiet again.

The Modules page lists modules in board order (row, then column; modules without a cell after them).
The **Flap cycle test** panel on the Modules page is a bench test: it homes every module, then steps them all together
by the chosen number of flaps, with the chosen pause after each step, until **Stop cycle** or **Stop all**,
or a module stops short. The app stays paused afterwards. The console's `* cycle [n]` still steps one flap
a second for n flaps.

**Identify** blinks a module's LED for 3 seconds and, when it is idle, turns its drum once at the slow-zone duty
(about 5 s), so every flap goes past and the same flap shows again.

Placement can give modules different addresses, most often where several rows share the ENUM wire and two
modules sit at the same position. Bind each layout cell to its module's UID (**Assign to cell** on the
Modules page, or `map`) so the display and the module settings follow the module, not the address.

## First run, one module

    scan            -> [1] fw 1 uid ...        (nothing found: see the hint it prints)
    id              module 1's LED blinks fast for 3 s
    test            PASS = motor and encoder agree
    d 20            watch which way the drum turns; flaps should fall. Then: d 0
                    wrong way? set dir 1 (default 0)
    home            runs to the magnet
    f 1             one flap on; prints the error in counts
    cycle           steps through every flap, 1 s each (x stops)

## Calibrating a module (new motor or drum)

    cal             homes 4 times; each hall-to-hall rev gives counts/rev -> sets cpr
                    (also scales zone/dzone/lead/foff, which are in counts)
    f 0             go to flap 0
    go 20           nudge forward until flap 0 sits right (forward only; overshoot = go round again)
    here 0          "this is flap 0" -> sets foff
    cycle           check every flap; the brake lead self-tunes over the first moves

Prefix any command with an address (`2 home`) or `*` for all modules (`* f 0`). A bare `x` stops
everything.

## Settings

Module settings live on the ESP32 (flash namespace `ltmhost`, kept from the pre-migration bench
controller so stored settings survive the update). `set`, `here` and `cal` store them straight away;
`save` also stores the learned brake lead. A module that resets comes back on its compiled defaults
and gets its stored settings pushed before the next command. They're lost if the ESP32 is swapped,
so module defaults that every board needs belong in the module firmware (`sfbus.h` `KEY_DEFAULTS`).

## Runtime

The UART worker owns RS-485 RX, TX, DE and ENUM. It runs on the opposite core from the Arduino
loop on the S3 and as a scheduled FreeRTOS task on both bench targets. The serial console runs
in a separate task. The UART driver switches DE (RS-485 half-duplex mode), so a busy bus task
can't hold the bus into a module's reply. Bus timeouts, USB serial output, calibration and flash writes can take longer
than one loop tick, so the Arduino loop does not run them.

`sfctl::postRequest()` copies the payload into a bounded queue and returns immediately. Check
the return value and retry later if the queue is full. Completion callbacks run on the bus
worker and should hand off their results promptly. Use synchronous adapters only on the console
task. Startup enumeration may take several seconds on a populated board. It holds the bus while
assigning addresses and advancing the chain, so queued requests wait for enumeration to finish.

The module registry records the most recent status and reply time for each detected address.
The status poller schedules one due address at a time, using 60 ms for moving modules and 5 s
for idle modules. Actual intervals depend on bus load and reply timeouts. USB console commands,
settings and the behaviour of calibration and cycle remain available during the runtime change.

The controller supports 64 module addresses by default. Add `-DSFCTL_MAX_ADDR=N` to a build’s
flags to set the limit from 1 to 247. Modules at addresses above 32 need module
firmware version 3. To measure the longest Arduino loop tick on the bench, build with
`-DSFCTL_PROFILE_LOOP` and check the `loop max` reading in the console.

## Board configuration

Apps use `/board.json` on LittleFS. Rows and columns are one-based. The highest configured row
and column give the display dimensions. Gaps are allowed. Each cell names a drum and a unique
module address in the range supported by the controller build.

`"enum": "right"` at the top level says the ENUM chain enters each row at its last column (a board fed
from the right). The Modules page then expects position 1 there and only flags a module whose chain
position doesn't match its cell. Without it, the chain is taken to start at column 1.

```json
{
  "drums": {
    "names": ["", "HOME", "AWAY"],
    "digits": ["", "0", "1", "2"]
  },
  "cells": [
    {"row": 1, "column": 1, "address": 1, "drum": "names"},
    {"row": 1, "column": 2, "address": 2, "drum": "digits"}
  ]
}
```

Drum arrays follow each module's physical flap order. An empty string at index zero represents
home. Other empty entries can represent unused flaps. Every nonempty item on a drum must be
unique, and item matching is case-sensitive. The example uses short arrays; list every physical
flap for an installed drum. The controller bench console can run without a board file.

## Using the app API

A separate PlatformIO app project can include `runtime.h` and point `lib_extra_dirs` to
`firmware/controller/lib`. Add the corresponding `firmware/shared` include path and reuse the
controller's S3 board settings and partition CSV. ArduinoJson 7.4.3 is declared in the library
manifest. The existing firmware workflow discovers PlatformIO projects under `applications/`.

Implement `sfctl::App::name()`, `begin(Runtime &)` and `loop()`. In the app's Arduino
`setup()`, call `runtime.begin(&app)`. Call `runtime.loop()` from Arduino's `loop()`. Only the app
task should use the display API. The runtime starts the same serial console used by the
standalone build. Use `openAppSettings` during setup to open Preferences in `app-<name>`, with at
most 11 characters in the app name. Keep `App::loop()` and `onCommitDone()` within the loop time
budget. Override `starterBoard()` to return the app's own `board.json` as static JSON text: after
the app is installed over another one, the **Layout** page offers it.

Build an app with the env name `controller`, like this project's. The identity check on the
**Update** page compares the board part of the image's identity, so only a matching env name can
replace or be replaced by another app.

`setCell(row, column, item)` stages a target, and `setRow` stages values from column one and
returns a result for each column. A missing cell or unknown item leaves that cell's staged target
alone. `commit()` queues the staged targets for the console task. It returns false during another
commit and leaves newly staged targets available for retry. At dispatch, the runtime checks module
status and skips a move if an idle module already shows the requested flap. The modules perform
the forward-only moves.

`onCommitDone(const CommitResult &)` runs on the app task after moves complete or fail. The
result's failed-cell view is available during the callback. Stage new targets in the callback
and call `commit()` in the following app loop. Console commands that change the display take
precedence and report unfinished cells in an interrupted commit.

## Network setup

On first boot, join the controller's `split-flap-XXXX` setup hotspot from a phone. The suffix is
the last four hexadecimal digits of its Wi-Fi MAC address. Open the captive portal, or open
`http://192.168.4.1/` while connected to the hotspot. Select a scanned network or type its SSID.
Enter the password, hostname and POSIX time zone, then save. The controller restarts after joining
and saving the profile. The setup form is available through the hotspot interface.

When a saved network drops, the controller retries with increasing delays. It opens the setup
hotspot after about a minute offline. To force setup on the S3, hold SETUP / NEXT during power-up and
release it once the hotspot appears. On controller-rail, SETUP and panel NEXT share a pin. To clear the
network profile while running, hold DO on the panel’s Reset page for ten seconds or enter
`wifi forget` in the console. Module settings, app settings and files on LittleFS stay in place.

Enter each Wi-Fi command on its own line in the USB console.

| Command | Action |
|---|---|
| `wifi` | Show connection state, hostname, IP address and signal strength when connected |
| `wifi set <ssid> <pass>` | Try a network and save it after connecting. Double-quote either value if it contains spaces. Use `""` for an open network. |
| `wifi forget` | Clear the network profile and start the hotspot |
| `radio` | Show whether the radio is on or off |
| `radio on` / `radio off` | Save whether Wi-Fi starts at boot. Applies at the next restart. |

Use the PlatformIO monitor with local echo disabled for password entry. Keep Arduino core logging
below verbose because its HTTP parser traces form values at that level. The profile is stored in
the `sfnet` NVS namespace and survives an app reflash or OTA update. Improv Wi-Fi clients can also
provision the same profile using the USB serial port at 115200 baud.

Once connected, the default hostname is `split-flap-XXXX.local` and mDNS advertises `_http._tcp`
on port 80 for the controller web UI. `runtime.networkUp()` reports Wi-Fi connectivity and
`runtime.clock()` returns a sync flag, Unix time and local time. Use the timestamp only after the
first SNTP sync. The default time zone is UK time, with POSIX rules
`GMT0BST,M3.5.0/1,M10.5.0`.

The controller-rail status LED uses GPIO15. A bench sketch can
override `Pins.statusLed` and `Pins.statusLedActiveLow`. The indicator uses these patterns in order
of priority.

| Condition | Pattern |
|---|---|
| Setup hotspot | 500 ms on, 500 ms off |
| Connecting | 125 ms on, 125 ms off |
| No recent module reply | Two short flashes every two seconds |
| Connected | A short heartbeat every two seconds |

### Radio off

With the radio off the controller never starts Wi-Fi: no station, hotspot, scan, web UI, MQTT,
time sync or update checks. The bus, console, display and panel run as usual. Use it for a
controller that only drives the bus, or to run the firmware where no radio exists, such as an
emulator. `wifi` commands and Improv provisioning are refused while it is off, and the saved network
profile is kept.

The setting is a `u8` key `radio_off` in the `sfnet` NVS namespace (partition `nvs`); `1` turns
the radio off. A missing key, or any other value, leaves it on, so a freshly erased NVS partition
starts Wi-Fi as normal. An NVS image holding only this key is valid. The controller reads it once at
power-up, before the network task starts. Set it with `radio off` in the console, or write it into
the flash image. To turn the radio back on, enter `radio on` and restart, or hold SETUP / NEXT during
power-up: that clears the key and opens the setup hotspot.

### QEMU build

`controller-qemu` is the controller firmware for QEMU's `esp32s3` machine, published with each
release next to the controller build (asset names end in `-controller-qemu`). It isn't offered by
the web installer and isn't for a real board. Two settings differ:

- The radio is fixed off at build time (`SFCTL_RADIO_OFF`): it never reads `radio_off`, and
  `radio on` and the SETUP hold do nothing. QEMU has no radio, and starting it stalls on PHY
  calibration before the bus starts.
- Flash runs in DIO (`dio_opi`). QEMU returns bad data for QIO flash reads, so NVS is erased at boot
  and LittleFS won't mount.

It carries its own build name, so it never takes, or is offered as, a controller update.

## Local web UI

Once Wi-Fi is up, open the controller's `.local` hostname or its IP address.

The pages are compiled into the firmware: [`web_assets.py`](web_assets.py) turns `data/*.gz` into a
generated header at build time, and the web server serves those copies. A firmware update (USB, OTA
or **Upload and install**) therefore always brings the pages that match it, and a rollback restores
both together. A page missing from the firmware is looked for on LittleFS, which otherwise holds
`board.json`, module images and app data.

    pio run -e controller -t uploadfs

A filesystem upload replaces the LittleFS contents (it is how a new board gets its first `board.json`).
Keep a backup of `board.json` and any other files before uploading an image.

The editable web assets are in `web/`. Regenerate the deterministic gzip copies after editing from
the controller directory, then rebuild the firmware:

    for file in web/*; do gzip -9n -c "$file" > "data/$(basename "$file").gz"; done

A new file also needs an entry in `web_assets.py` and in `asset()` in `web.cpp`. The two fonts, League
Gothic and Archivo, are under the SIL Open Font License; the licence texts are in
[`docs/public/assets/fonts`](../../docs/public/assets/fonts).

The page is black, with a button for a light page that each browser remembers. The App page draws the
display as it stands: every cell of the layout with the flap its module last reported. Cells whose module
isn't answering or isn't homed are hatched.

### JSON API

Send write requests with `Content-Type: application/json`. When an admin password is set, include it
in `X-Admin-Password` for writes. This is a local HTTP service. Enable it on a LAN you trust. The
optional password is stored in NVS as a salted PBKDF2-HMAC-SHA256 hash. Read endpoints exclude Wi-Fi, MQTT
and admin passwords. Anyone on the LAN can read the backup, including the board layout and saved
module settings, even when write protection is enabled. Password fields in app settings must be
write-only.

| Method and route | Payload or response |
|---|---|
| GET `/api/status` | Build, uptime, Wi-Fi, clock, bus health and maximum JSON request size in bytes |
| GET `/api/modules` | Address, UID when known, layout position, last status (with the encoder `count`) and saved-settings marker |
| POST `/api/modules/{address}/{action}` | Use `identify`, `home`, `test`, `stop`, `forget`, `flap` or `nudge`. Send `{"flap":3}` for a flap move, `{"counts":20}` for a nudge or `{}` for other actions. A nudge moves the drum forward by about that many encoder counts, at most one turn; read `count` from `/api/modules` for where it stopped. It leaves the learned brake lead alone if the module's firmware is from after v0.1.0-rc.2; older firmware adjusts the lead after every nudge. Add `"uid":"…"` to act only if that module still answers at the address (the Layout page's pickers do). |
| POST `/api/modules/scan`, `/api/modules/home-all` | Empty JSON object |
| POST `/api/modules/place` | Empty JSON object. Places every module over the ENUM chain and homes those that are not homed; the job result gives `found`. |
| POST `/api/modules/{address}/map` | `{"row":2,"column":1,"uid":"…"}` binds a module's UID to that `board.json` cell (as the console's `map`). With `uid`, the module with that UID is bound wherever it answers now and the address in the path is not used; without it, whichever module answers at the address. The job result has `restartRequired`. |
| GET or PUT `/api/settings/modules` | `{"keepDevBuilds":true}` (the default): a module running a development build (0.0.0-rc.N, "dev N") isn't marked out of date by a release. `false`: releases count as newer, so Update outdated replaces dev builds. The Modules page sets it under **Advanced**. |
| POST `/api/modules/cycle` | `{"step":1,"intervalMs":1000}` homes every module, pauses the app, then steps all modules together by `step` flaps (1 to 51), `intervalMs` after each step ends, until stopped. `{"stop":true}` stops it (so does Stop all). `/api/status` reports `cycling`. |
| POST `/api/restart` | Empty JSON object. Restarts the controller about half a second after replying; refused while a module update runs. |
| GET or PUT `/api/modules/{address}/settings` | GET queues a read. PUT accepts an object of key/value edits such as `{"fast":40}`. |
| GET or PUT `/api/board` | Read or replace `board.json`. Restart after replacing it to load the layout in the app. |
| GET `/api/board/starter` | The running app's starter layout, when it has one (404 otherwise). The **Layout** page loads it into the editor; nothing is saved until **Save layout**. |
| GET or PUT `/api/settings/network` | SSID, hostname and POSIX time zone. Omit `password` to keep it when the SSID stays the same. Use `""` for an open network. |
| GET or PUT `/api/settings/mqtt` | Broker host, port, username, name and TLS. Omit `password` to keep it or send `""` to clear it. An empty host disables MQTT. |
| GET or PUT `/api/settings/admin` | GET reports whether protection is enabled. PUT accepts `{"password":"…"}`. Use an empty string to disable protection. |
| GET `/api/controls` | The App page's controls: every Home Assistant entity except the firmware update, with `id`, `name`, `type` (`sensor`, `binary_sensor`, `select`, `switch`, `button`, `number`, `text`), `group` (`app` or `controller`), `writable`, the latest `value` when it has one, and `options`, `min`, `max`, `step`, `unit_of_measurement` or `device_class` when registered |
| POST `/api/controls/{id}` | `{"value":"…"}` sends a command as Home Assistant would: `PRESS` for a button (the default when `value` is left out), `ON`/`OFF` for a switch, one of the options for a select. Returns 202 once queued. |
| GET or PUT `/api/settings/app` | Optional app-provided settings object |
| GET, POST or PUT `/api/app/{route}` | Optional routes selected by the app |
| GET or PUT `/api/backup` | Board layout, observed UID-to-cell mappings and stored module settings. Scan connected modules before export and restore. |
| GET `/api/module-images` | Module images held in `/modules` (name, size, version, chip, board revision) and the update queue |
| POST `/api/module-images/{name}` | Upload a module image (`application/octet-stream`). Names are letters, digits, `-`, `_` and `.`, ending `.sfp`. The header and CRC are checked before it is stored; an existing image of the same name is replaced. |
| POST `/api/module-images/{name}/delete` | Delete a stored image. Send `{}`. |
| POST `/api/modules/update` | `{"image":"name.sfp","addresses":[2,3],"revert":false}` queues an update. Omit `addresses` for every placed module the image fits. `revert` allows an older version. |
| POST `/api/modules/update-outdated` | `{}` installs the newest held image on every out-of-date module, one run per chip and board revision. The result gives the number of modules. |
| POST `/api/modules/{address}/erase` | `{"confirm":"erase 3","uid":"…"}`: the confirmation typed exactly; erases the module's application and it stays in its bootloader. With `uid`, the erase is refused unless that module answers at the address when the job runs (placement can reorder addresses). |
| GET `/api/events` | Server-Sent Events. Each `modules` event carries the current module list. |
| GET `/api/jobs/{id}` | Read the result of a queued request |

Bus commands, backup restores and board writes return HTTP 202 with `{"job":id}`. Poll the job URL
until it returns a completed result. Successful results have `ok:true`. A completed failure carries
an `error` message. Bus-action success confirms the command was sent or accepted. Watch module state
for motion completion. Reads of module settings report whether values came from the module, saved
settings or defaults. Web jobs, including Stop, wait while calibration is active. Use the serial
console's `x` command to stop a calibration in progress.

On restore, a matching observed UID takes precedence over its old address. Missing UIDs stop the
restore before writes begin. Entries for modules without a recorded UID use their stored address.
Power-cycle the modules to apply restored settings through the normal push-after-reset flow.

The **App** page appears when an app is running. It is built from the entities the app registers for
Home Assistant (see [Home Assistant MQTT](#home-assistant-mqtt)): a select becomes a drop-down, a switch a
checkbox, a button a button, a number or text an input, and sensors show their latest value. Above them, the
controller's Display row: Pause updates as a **Paused** / **Active** button, Home all and Stop all (Display
text is a Home Assistant and console command; the Layout page sets any flap). The app starts paused at every
boot and moves no modules until Pause updates is turned off; while paused, every other page shows a banner
with Resume. An app needs no web code for this page. The values refresh every 2 seconds. An entity's
options may carry `"help"`: a one-line explanation shown under the control and left out of Home Assistant
discovery. The page title is `App::title()` (the app's name by default).

The **Layout** page draws the board with a drop-down in each cell: the flaps of that cell's drum, from
`board.json`. Choosing one moves the module in that cell there (found by row and column, so a UID-bound cell
follows its module), for testing; the first manual move pauses the app.

An app can also offer its raw settings under **Settings JSON** with `App::hasWebSettings()` and implement
`App::webRequest(route, write, input, output)`. The `settings` route supplies the app's JSON settings
section. The callback runs on the console task, so synchronize application data shared with
`App::loop()` and keep the callback short.

## Tests

    pio test -e native      controller logic and the S3 flash layout

CI runs them and builds all three boards on each PR. Without a host compiler on Windows, run them in
Docker from `firmware/`: `docker run --rm -v "%cd%:/fw" -w /fw/controller python:3.12 sh -c "pip install -q platformio && pio test -e native"`.

## Releases

Tagged `fw/controller/vX.Y.Z`; CI builds every env in [`release.toml`](release.toml) from the tagged
source (see [RELEASING](../../.github/RELEASING.md)). Nothing released yet.

Migrated from `split-flap-display-pcb/firmware/ltm-host` at `fdae423` and split into `lib/sfctl` +
`src/console.cpp`; commands and output are unchanged apart from the banner.

## Home Assistant MQTT

1. Start the Mosquitto add-on or supply an existing broker. Configure the MQTT integration in Home Assistant for that broker.
2. Enter the broker host, port, and credentials in the controller’s Network page. Use TCP 1883 for a trusted local broker or enable TLS and choose the broker’s TLS port, usually 8883. The broker certificate must chain to the firmware’s CA bundle and match the host.
3. Open the MQTT integration’s device list. The controller appears as **Split-flap display** by default. Set the device name in broker settings.

The equivalent serial command is `mqtt set {"host":"broker.local","port":1883,"username":"display","password":"…","tls":false}`. The `mqtt` command shows the current settings and connection state. The password is write-only. Leave it out to keep the saved password or send an empty string to clear it. Send an empty broker host to disable MQTT.

The device identifier uses the last three bytes of the Wi-Fi MAC, such as `split-flap-a1b2c3`. Topics use `split-flap/<device-id>/` as their prefix.

| Topic suffix | Use |
|---|---|
| `availability` | Retained `online` or `offline`, including the broker’s last will |
| `<entity>/state` | Retained state |
| `<entity>/set` | Live command. Publish commands without retain. |
| `modules_error/attributes` | Addresses and reasons for current module errors |
| `firmware/attributes` | Observed module addresses and firmware versions |
| `display/set` | Row and column data such as `{"rows":[["LIVERPOOL","38","22"]]}` |

Discovery configs live under `homeassistant/<component>/<device-id>/<entity>/config`. The controller republishes them on broker reconnect and when Home Assistant publishes `online` to `homeassistant/status`.

The device exposes controller status, modules found, modules with errors, bus timeouts per minute, Wi-Fi signal, firmware, Home all, Stop all, Scan, Pause updates and Display text. Display text starts in the first configured row and column and wraps at the layout width. The row command starts at row 1, column 1. A value absent from its cell’s drum is skipped. Display text is a command-only entity. MQTT command payloads up to 4,096 bytes are accepted, including fragmented messages. Larger payloads are ignored. Pause updates suspends automatic application ticks while manual commands remain available; it is on at every start. Bus commands wait during calibration. Use the serial console’s `x` to stop an active calibration. **Outdated modules** counts modules with a bootloader that run an older version than the newest image the controller holds for their chip and board revision; the firmware attributes list each module's application and bootloader versions, chip, revision and whether it is out of date. **Update modules** (a configuration button) installs the newest held image on each of them, as the web UI's "Update outdated" does. A module application numbered below 0x100 (0.0.0-rc.N, shown as "dev N") is a development build: while **Keep development builds** is on (Modules page, Advanced; the default) a release doesn't mark it out of date, so these buttons leave it alone. Turn it off, or install a release from its Firmware panel.

Register app entities in `App::begin()`. A select whose choices change while running (the games being played,
say) adds `runtime.ha().dynamicOptions(id, getter)`: the getter runs about once a second on the console task,
and a changed list updates the App page and is sent to Home Assistant again. For example:

```cpp
JsonDocument options;
auto modes = options["options"].to<JsonArray>();
modes.add("table");
modes.add("fixtures");
runtime.ha().add(sfctl::ha::Type::select, "league_mode", "League mode",
                 [this] { return fixtureMode.load() ? "fixtures" : "table"; },
                 [this](const std::string &mode) {
                   if (mode == "fixtures" || mode == "table") fixtureMode.store(mode == "fixtures");
                 },
                 options.as<JsonObjectConst>());
```

The API supports sensors, binary sensors, selects, switches, buttons, numbers and text. Entity IDs are stable lowercase identifiers with digits and underscores. Getters return the MQTT state as text and setters receive the command payload. The same entities make up the web UI's **App** page, so register a control here rather than writing a page for it. Callbacks run on the console task. Keep them short and synchronize app state shared with the runtime loop.

## Update controller firmware

On the **Update** page, enable daily checks to look for this project's firmware on GitHub Pages. Checks use the controller's synchronized clock. Stable releases are selected by default. Enable **Include pre-releases** to see v0.x and release candidates. Changes to the release channel apply at the next scheduled check. **Check now** runs a check straight away (daily checks must be enabled and the clock synchronized) and restarts the 24-hour interval from that moment; the page shows when the last check ran.

The page shows **Installed** (project and version; for an app, the controller release it is built on; a dev
build says so) and **Available** (the version a check found, Up to date, Not checked yet or Checks are off)
side by side. Select **Install available update** to install a matching newer release, or use the **Firmware update** entity in Home Assistant. Automatic installation is off until enabled. Keep the controller powered while the image is transferred. The updater uses the embedded CA bundle for HTTPS and verifies the catalog's size and SHA-256 against the download. It also verifies the embedded project, board, chip and release version before switching boot slots.

To change apps, use **Switch app**: select **Find apps**, choose one and select **Switch** (a newer version of
the running app comes from **Install available update** instead). **No app: controller only** is the
controller firmware on its own: installing it removes the running app. Every other choice says which app it
removes, and so does the confirmation. The list comes from the same catalog: every app with a release for this board and chip, newest version first, including pre-releases (v0.x and release candidates) when that box is ticked. The running app is marked. The download is checked like an update (size, SHA-256, chip, board, version) and must also carry exactly the project chosen. Wi-Fi, MQTT, module settings and the layout stay. If the new app offers a starter layout, the **Layout** page shows **Use the app's starter layout**.

For offline updates, select the raw application `firmware.bin` in **Upload and install**. Use the controller's own binary for the current board. **Replace the current app** allows a different project built for that board. The upload checks the image header, board, chip and inactive slot size. The web server streams it directly into the inactive slot and the upload control shows transfer progress. A bundled USB install image is a different artifact.

A downloaded or manually uploaded image writes only the inactive app partition. It carries the web pages, so they update with it. Wi-Fi, MQTT, module settings and LittleFS stay in place. The new slot is confirmed after 30 seconds with the bus worker initialized and the configured Wi-Fi connected (not required while the radio is off). If it crashes or resets before confirmation, the rollback-enabled bootloader can return to the previous slot. Firmware that stays up without meeting the health conditions requests rollback after two minutes.

### Update counts

To show how widely the firmware is used, the controller sends one anonymous request to the project's
[GoatCounter](https://www.goatcounter.com) site, `split-flap.goatcounter.com`, in two cases:

- after an update from the catalog (controller or app) installs, once the new image has been confirmed on
  its first boot. The path is `ota/<project>/<version>/<board>`, e.g. `ota/controller/0.1.0-rc.7/controller`.
  A send that fails is retried on the next boot.
- after the controller downloads a module image from the catalog: `ota/module/<version>/<env>`.

The request carries that path and a `split-flap-controller/<version> (<chip>)` user agent, nothing else: no
device ID, network name, settings or layout. Like any web request it reaches GoatCounter from your public IP
address, which GoatCounter does not store. Manual uploads are not counted. **Send an anonymous count when an
update installs** on the Update page turns it off (`"count": false` in `PUT /api/update`). Builds with
`-DSFCTL_NO_UPDATE_COUNT` (the `controller-qemu` build) have no counter and omit `count` from `GET /api/update`. A
fork can count to its own GoatCounter site with `'-DSFCTL_UPDATE_COUNT_URL="https://<code>.goatcounter.com/count"'`.

An app build also reports `controllerVersion` in `GET /api/update` and `/api/status`: the controller release its controller code comes from (`0.1.0-rc.5`, with `+` when newer than that tag), computed at build time by [`tools/release/controller_base.py`](../../tools/release/controller_base.py). The Status and Update pages show it as "controller 0.1.0-rc.5", and **Find apps** shows it for each app in the catalog.

The updater is available through `GET /api/update`, `PUT /api/update` for policy (`enabled`, `prereleases`, `automatic`, and optionally `count`), `POST /api/update/check` with `{}` (a check now; `GET /api/update` reports `checking` until it ends and `lastCheck`, the Unix time of the last check), `POST /api/update/install` with `{}`, and `POST /api/update/image` with an `application/octet-stream` body. `POST /api/update/apps` with `{"prereleases": true}` reads the catalog's apps; `GET /api/update` then lists them under `apps` (`project`, `name`, `version`, `prerelease`, `running`, and `controllerVersion` when the catalog records it) and reports `listing` while it runs. `POST /api/update/apps/install` with `{"project": "premier-league"}` installs one from that list. Include `X-Admin-Password` as required for other writes. The optional `X-Replace-App: true` header permits an explicit project swap.

### Development OTA builds

Use the `controller-ota` environment on a trusted bench network. Set `SFCTL_DEV_OTA_PASSWORD` in your local shell before building it and flash it over USB once. ArduinoOTA stays disabled if the build has no password. Supply the same password to the development uploader via its `--auth` upload flag and select the controller hostname as the upload port.

    pio run -e controller-ota -t upload --upload-port split-flap-XXXX.local

The release build uses the release tag version and has no ArduinoOTA server. Local builds report `dev-<sha>`.

## controller-rail board services

The controller-rail board shares its 100 kHz I²C bus on GPIO8/9 with the INA226 and the optional J7 panel. The local status page and Home Assistant expose supply voltage, current and power. An unconfigured shunt leaves current and power unavailable. In **Controller board settings**, enter the shunt resistance in micro-ohms. For example, 75 mV at 50 A is 1,500 µΩ. Enter zero with J6 open. Use Kelvin sense wiring and verify the readings against a meter before relying on them.

The INA226's active-low alert blocks fresh RS-485 transmissions at about 9 V. The controller reports **Display off**, holds ENUM low, and cancels the active display move. After the rail stays at or above 10.5 V for 250 ms, the controller re-enumerates and homes the modules. Losing communication with a previously detected monitor also pauses the bus. A bare S3 DevKit that has never detected the monitor keeps its bench bus available. Verify these transitions with USB connected before using unattended recovery.

Choose SSD1306 or SH1106 for the optional 128×64 display at 0x3C. Set **Off** when the display should sleep. The panel works locally with Wi-Fi unavailable.

| Page | DO action |
|---|---|
| Status | Clear the panel message |
| Wi-Fi | Hold 5 s to open the setup hotspot and keep the saved profile |
| Power | Stop the motors, including an active calibration |
| Modules | Scan for modules |
| Flaps | Home all modules |
| Test | Run or stop the bench flap cycle |
| Identify | Move the selected idle, homed module one flap |
| Reset | Hold 10 s to reset Wi-Fi settings and open the setup hotspot |

Tap NEXT to advance pages. On Identify, tap NEXT to select another address and display its configured row. Hold NEXT about one second and release to leave that page. The physical RESET button on J7 is wired to EN and reboots immediately.

To use the optional two-wire J9 fan, connect a TMP117 sensor at 0x48 on the panel's I²C wires and enable **Thermostatic fan**. At 35 °C the controller starts the fan at a low duty and ramps to full duty at 45 °C. With the fan enabled, an unavailable temperature commands full duty while the rail is on. PWM is 25 kHz. Verify that the chosen fan starts at the minimum duty on the bench.

Status and panel LED brightness are independently adjustable from 0 to 255. The status LED defaults to 64 and the panel LEDs to 20. LED1 shows that the controller is alive. LED2 pulses while Wi-Fi is connected and stays lit when MQTT is connected. The hardware power LEDs remain wired to their supplies.

`GET /api/status` includes the board's 12 V supply and its readings. On controller-direct and controller-mini only the status LED brightness and the [motor current limit](#motor-current-limit-controller-direct-and-controller-mini) can be set. `GET /api/settings/board` returns the settings. Send the same fields with `PUT /api/settings/board` to change them. Use the admin password if write protection is enabled.

## Module power (controller-direct and controller-mini)

These boards switch the modules' 12 V. The switch is off at boot. The firmware turns it on once the supply reads 10.5–15 V and the module side has fallen below 2 V, so every module really resets, then waits for the module voltage to come up before it uses the bus. While module power is off the bus is quiet and ENUM is low.

| What happens | Controller-direct | Controller-mini |
|---|---|---|
| Over-current | the INA226 switches the modules off in hardware at 4.9 A (whole board) and stays latched | the eFuse opens at 3 A; the firmware sees the module voltage fall |
| Modules don't come up within 1 s, or their voltage sags | off until you switch them on again | off, then three more tries after 5, 15 and 60 s |
| Supply below 9 V | off, then on again when it returns, up to three times in a row | same |
| Supply above 15 V | off until it is back in range | same |
| The board's readings are missing, or the INA226 has lost its settings | off, then set up again and retried, up to three times | off, then retried |

A fault that stays off needs **Turn on** or **Power cycle** on the web page's Status page, `power on` on the console, or the 12 V unplugged for more than 5 seconds. A restart of the controller doesn't clear it; the RESET button does. After four restarts in a row while the modules are being switched on, the firmware leaves them off.

    power                 the board, the switch and its readings
    power on|off|cycle    a cycle takes several seconds: it waits for the modules' 12 V to drain

`POST /api/power` with `{"action":"on"}`, `"off"` or `"cycle"` does the same. Restarting the controller also switches the modules off and on, so they are placed and homed again after every update.

Not written yet: controller-mini's rows × columns arrangement.

## Motor current limit (controller-direct and controller-mini)

One adapter feeds the modules through these boards, so the controller keeps the motors' estimated current within a budget for the whole board: 4.0 A on controller-direct, 2.5 A on controller-mini. While a command fits, it goes out at once and the modules move together. When it doesn't, the modules that don't fit wait, and start as others finish.

| Start | 48 modules on direct | 12 modules on mini |
|---|---|---|
| Moves and homing with the default ramp, `fast` up to 50 | together | together, at any `fast` |
| Moves with the ramp and `fast` 100 | 26 at a time | together |
| `* d 100`, or `fast` 100 with `ramp` below 100 ms | up to 6 start at a time | up to 4 start at a time |

The estimate comes from each module's settings and the [measured currents](../../pcb/module-board/design/current-measurements.md), and counts every drum as a 200 mm one. It isn't a measurement: a jammed module draws more, which the board's own over-current protection covers.

**Stop all** (`x`) also drops the modules that are still waiting. The limit is on by default. Turn it off under **Controller board settings** on the Status page, with `limit off` on the console, or with `"motorLimit":false` in `PUT /api/settings/board`; the setting is kept over a restart. The hardware protection stays on either way. Controller-rail has no limit, as its supply feeds the module rows directly.

To try the limit on a bench board, build with `-DSFCTL_START_BUDGET_MA=<mA>`, which sets the budget on any board.

### Assign cells by module UID

Run `enum` to assign temporary addresses and print each module UID and its in-row position. Use `<address> id` to blink a module, then enter `map <address> <row> <column>` to bind the observed UID to an existing cell in `board.json`. For example, `map 7 2 1` binds the module at address 7 to row 2, column 1. Repeat for each cell and restart to load the map. You can also add or edit `"uid":"00123456-789abcde-f1234567"` in the web layout editor. When you replace a module, identify its new address and bind its UID to that cell.

The controller resolves mapped cells to current addresses when it dispatches moves. If the UID is absent, that cell's move fails. Cells without a UID retain address-based behavior. A UID bound elsewhere takes precedence over any address-only cell. After `enum`, the module API reports a one-based `enumPosition` and an advisory `enumMismatch` when that position differs from a mapped cell's column. Column gaps can produce a mismatch, so use the board's actual wiring to interpret it.

Settings follow the full module UID. On the first enumeration after upgrading, keep modules in their original order so the controller can bind each legacy per-address setting to its original UID. The old key is removed after migration succeeds. The controller records the UID first so a power cut during migration cannot transfer those settings to a different module on retry. Backups of UID settings cover detected modules. Scan the connected modules before export or restore.
## Module firmware maintenance

Modules programmed with the bus bootloader (STM32 `boot-stm32`, PY32 `boot-py32`; first install over SWD,
see the module README) are updated, reverted and erased from the controller. Their images live in
LittleFS under `/modules`:

- **Daily check:** with daily checks enabled on the Update page, the controller also downloads the
  newest module image for each chip and board revision from the release catalog (same pre-release
  setting as its own updates) when it is newer than the newest one it holds. The SHA-256 from the
  catalog and the image header and CRC are checked. The Update page shows the result.
- **Upload:** the Modules page's *Module images* panel takes a `.sfp` file, and lists and deletes images.
- **Out of date:** a module with a bootloader is out of date when the controller holds a newer image
  for its chip and revision. The Modules page marks it, offers *Update* on its row and *Update
  outdated* for all of them; Home Assistant has the same count and button. Updates never start on
  their own.
- **Per module:** *Firmware* on a row opens the image list for that board: *Install*, *Install older
  version* (revert), and *Erase*, which needs `erase <address>` typed exactly.

The Modules table shows each module's application and bootloader versions, its board (chip and
revision) and the state of the last update (queued, updating, installed, failed or skipped with the
reason). After a run the modules restart and the controller re-enumerates them; the new versions
show a few seconds after the run ends.

Console equivalents: `fwlist` lists the images. `2 fwupdate name.sfp` updates module 2 and
`* fwupdate name.sfp` every placed module the image fits; an image may also be given as an absolute
LittleFS path. `fwrevert` installs an older version explicitly. `2 fwerase confirm` erases module 2's
application and leaves it in its bootloader, where a later update recovers it. Runs queue behind one
another; the console prints per-module results and re-enumerates after each.
