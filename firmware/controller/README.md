# controller

The default controller: an ESP32 that drives [module boards](../module/) over the RS-485 bus, with a
serial console for bench work (calibrating, testing and running modules by hand). Every application
builds on the same library.

| Part | What |
|---|---|
| [`lib/sfctl/`](lib/sfctl/src/sfctl.h) | the controller library: bus requests and replies, scan, module status, each module's settings kept on the ESP32 and re-sent after it resets, calibration |
| [`lib/sfctl_core/`](lib/sfctl_core/src/calib.h) | hardware-free calibration maths (unit-tested) |
| [`src/console.cpp`](src/console.cpp) | the serial console on top of `sfctl` |
| [`../shared/sfbus.h`](../shared/sfbus.h) | the bus protocol, shared with the module firmware |

## Boards and wiring

| Env | Board | Bus UART | Console |
|---|---|---|---|
| `esp32dev` (default) | ESP32-WROOM DevKit V1 | UART2: RX GPIO16, TX GPIO17 | USB-serial bridge |
| `s3` | Controller carrier with ESP32-S3-DevKitC-1-N16R8 | UART1: RX GPIO5, TX GPIO6 | native USB (port marked USB) |
| `c3` | ESP32-C3 Super Mini | UART1: RX GPIO5, TX GPIO6 | native USB |

DE+RE is GPIO4 on all three. The controller carrier has its own RS-485 transceiver. With a bench
board, use a MAX3485 adapter or the bridge board (a spare module board flashed with the module's
`bridge` env, wired to its J6 pads 5-7). The bridge board handles DE+RE itself. Wiring pages:
[`wiring/bench-max3485.html`](wiring/bench-max3485.html) (MAX3485 adapter) and
[`wiring/bench-bridge.html`](wiring/bench-bridge.html) (bridge board); open them in a browser.

    pio run -e s3 -t upload        build + flash (substitute your board's env)
    pio device monitor -e s3       console, then type ? for commands

The serial port is autodetected; add `upload_port` / `monitor_port` to an env to pin one. At boot it places
the modules (below) and selects the first one.

### S3 controller carrier

Use the DevKitC-1 port marked **USB** for the native USB console. With 12 V on and neither USB
port connected, check isolation and verify 0 V on VBUS at both ports before connecting a computer.
See [the board design and bring-up checks](../../pcb/controller/design/DESIGN-1.md#13-open-questions).
At reset, the console reports the flash size, free heap and total/free PSRAM. Expect 16 MiB of
flash (16,777,216 bytes) and about 8 MiB of usable PSRAM.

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
partition, two 4 MiB app slots and 7.94 MiB for LittleFS (web assets, `board.json` and module images).
LittleFS uses the `spiffs` partition label and subtype expected by Arduino-ESP32. OTA and rollback
will use these slots in a later phase. A regular USB upload with this layout writes the boot files
and app while leaving NVS and LittleFS in place. A full flash erase clears both data partitions,
and a filesystem upload replaces LittleFS contents. The first switch from the old S3 layout moves
the filesystem to a new offset.

## Placing modules (ENUM chain)

Boards flashed with the module's `node` env have no address of their own; `enum` (and boot) gives them 1, 2, 3...
in order along the row. Wire the ESP's **ENUM pin to pin 5 of the row's plug** (the first board's right-edge
header; its `ENUM_IN`), on top of the usual bus wires and a common GND:

| Env | ENUM pin |
|---|---|
| `esp32dev` | GPIO18 |
| `s3`, `c3` | GPIO7 |

It is a 3.3 V logic signal: never 12 V. `Pins.enumHead = -1` turns the pin off if you tie pin 5 to 3.3 V instead.
With the bridge board in front of the row, no ENUM wire is needed: the bridge build holds its ENUM_OUT high,
so board 1 starts the chain.
Output lists each module's address and its position in the row (0 = next to the plug).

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
in a separate task. Bus timeouts, USB serial output, calibration and flash writes can take longer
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

## Tests

    pio test -e native      calibration maths (lib/sfctl_core) and console parsing (include/console_parse.h)

CI runs them and builds all three boards on each PR. Without a host compiler on Windows, run them in
Docker from `firmware/`: `docker run --rm -v "%cd%:/fw" -w /fw/controller python:3.12 sh -c "pip install -q platformio && pio test -e native"`.

## Releases

Tagged `fw/controller/vX.Y.Z`; CI builds every env in [`release.toml`](release.toml) from the tagged
source (see [RELEASING](../../.github/RELEASING.md)). Nothing released yet.

Migrated from `split-flap-display-pcb/firmware/ltm-host` at `fdae423` and split into `lib/sfctl` +
`src/console.cpp`; commands and output are unchanged apart from the banner.
