# module

Firmware for the [module board](../../pcb/module-board/) (STM32G031): an RS-485 slave that homes on the hall
sensor and goes to flaps (motion logic from the earlier N20 bench sketch). The same project also builds the
**bridge** (a spare board used as the ESP32's RS-485 adapter). Host side: the [controller](../controller/).

Module firmware version 3 and later accept assigned addresses from 1 to 247. Update modules that must
operate above address 32 before enlarging the controller’s address range.
Wiring pages: [`controller/wiring`](../controller/wiring/).

## Flash (ST-Link on J6 pads 2-5, board on 12 V)

    pio run -e node-stm32   -t upload   every module board: the same image, no address
    pio run -e bridge-stm32 -t upload   the bridge board

**Module board v0.3 (PY32F003)**: CMSIS-DAP probe (a Pico running debugprobe; wiring in
[`../bringup/py32`](../bringup/py32/)) and pyOCD with Puya's pack (`pyocd pack install py32f003`):

    pio run -e node-py32    -t upload   every v0.3 module board

At reset it prints its UID and reset flags on J6 pads 6/7 (115200 8N1; the Pico's USB serial port).

**Check after flashing:** an unplaced module blinks its LED at 2 Hz. When the controller places it, it blinks its
address (1 blink = address 1), then a 1 Hz heartbeat. The bridge shows only the heartbeat, plus flicker while
traffic passes.

## Addressing (ENUM chain)

Every board runs the same image and powers up **unplaced** (address 0, ENUM_OUT low). The controller places
the modules one at a time, in order along the row:

1. It broadcasts `C_UNASSIGN`, then holds the first board's `ENUM_IN` high (pin 5 of the row's plug).
2. It sends `C_DISCOVER` to address 0. Only an unplaced module with `ENUM_IN` high answers, with its Ping
   (96-bit UID), in a reply slot picked from its UID and the request's seed. Rows that start together
   answer in different slots; the host retries on a clash.
3. It sends `C_ASSIGN` (UID + address). That module takes the address and answers. Steps 2-3 repeat until a
   `C_DISCOVER` gets no answer, so every row's module at this position is placed, even after a clash.
4. It broadcasts `C_ADVANCE`: every placed module raises `ENUM_OUT`, so the next board in each row is now the
   one that answers. All rows move on together, which keeps each module's position in its row exact.
5. Repeat until a position gets no answer at all.

Addresses come out 1, 2, 3... in chain order. Nothing is stored on the module: addresses are re-assigned
every time the controller starts (or on `enum`). Which row a group of modules belongs to is set once on the
controller, not here.

## Tests

    pio test -e native      unit tests on the PC: protocol (CRC, framing, parser, wire sizes, defaults),
                            motion maths (flap targets, duties, self-test verdicts, lead learning), and the
                            module logic itself (addressing, replies and their timing, homing, moves, stall and
                            over-current protection)

The first two cover the hardware-free headers [`../shared/sfbus.h`](../shared/sfbus.h) and `include/motion.h`. The
third runs `src/node.cpp` unchanged against a software fake of the hardware (`test/support/hw_fake.h`). CI runs
them and builds every board env on each PR (`.github/workflows/firmware.yml`).

## Hardware seam

`src/node.cpp` reaches the chip only through [`include/hw.h`](include/hw.h) (time, LED, ENUM pins, encoder, hall
sensor, motor PWM, current ADC, chip identity) and the bus UART in `src/usart.h`. `src/hw_stm32.cpp` implements
the seam for the STM32G031 with the register sequences that used to sit in `node.cpp`; the unit tests implement it
with the fake, and a host-side simulation can implement it against a model of the motor. `src/py32/` is the
PY32F003 implementation (module board v0.3): register-level, no HAL, with its own startup, 24 MHz clock setup and
a ~0.5 s watchdog; Puya's device header is in `py32/` (BSD-3-Clause, unmodified). Its 16-bit encoder timer is
extended to 32 bits in `encRaw()`, the bus DE is a GPIO raised around each transmit, and the chip ID it reports is
the low half of DBGMCU_IDCODE (DEV_ID reads 0 on this part). The contracts, notably that
`delayMicroseconds()` lets time pass while bytes keep arriving, are in the header.
Native tests need a host C++ compiler; on Windows without one, run them in Docker from `firmware/`
(it mounts `shared/` too):

    docker run --rm -v "%cd%:/fw" -w /fw/module python:3.12 sh -c "pip install -q platformio && pio test -e native"

## Protocol
[`firmware/shared/sfbus.h`](../shared/sfbus.h) (shared with the controller): 250 kbps, frames `A5 addr cmd len payload crc16`, address 0xFF = broadcast.
Commands: ping, status, stop, home, flap, drive, move, rev, set, get, zero, test, ident, discover, assign, unassign.
`ident` blinks the LED fast for 3 s; an idle module also turns its drum one revolution forward at the slow-zone
duty (mode `identify`), so the same flap shows again and the count stays homed.

## Notes
- Settings (`sfbus.h` `KEY_DEFAULTS`) are the N20 bench values: 52 flaps, 10856 counts/rev, fast 40 %,
  slow 20 %, home 25 %. The module keeps them in RAM only. The ESP32 stores them (`save`) and re-sends them
  after a reset.
- **Home ends on the blank flap.** On every drum the blank comes 39 flaps after the hall edge, so `foff`
  defaults to 8142 counts (39 × 10856 / 52) and flap 0 is the blank; `rest` defaults to 0, so after homing the
  module moves on to it. A value stored on the controller (`set`, `cal`, `here`) overrides these; `forget`
  returns a module to them.
- **Motor direction** `dir` defaults to 0: every v0.1 board ran backwards with the bench rig's 1
  (2026-10-29). If a drum turns the wrong way (flaps should fall), use `set dir 1` then `save` on the host.
- The drive is slow decay (drive/brake PWM, as the TB6612 on the bench rig did), not the coast PWM that
  the bring-up firmware used, so low duties should start the motor now.
- The `ilim` jam cut-off is off (0) until ISEN has been measured ([DESIGN-1](../../pcb/module-board/design/DESIGN-1.md) §14.1 step 4). ISEN reads about I × duty, and `ilim` is compared with that sensed value, not the
  motor's actual current; settle the scaling when ISEN is measured.
- The Arduino core's Serial is compiled out (`-DHAL_UART_MODULE_ONLY`). `src/usart.cpp` drives USART1/2 by
  register and owns their IRQs.
- ENUM_IN (PB7) is reported in the status (`F_ENUM`); ENUM_OUT (PB9) goes high on the first `C_ADVANCE` after the module is placed.

## Releases

Tagged `fw/module/vX.Y.Z`; CI builds every env in [`release.toml`](release.toml) from the tagged source
(see [RELEASING](../../.github/RELEASING.md)). Nothing released yet.

Migrated from `split-flap-display-pcb/firmware/ltm-node` at `776fba2` plus its uncommitted `node4` env.

Protocol version 5 appends application version, bootloader version, chip ID and board revision to Ping replies, including discovery and assignment. Zero marks unavailable metadata. The current SWD-only STM32 build reports the HAL device ID. The controller also accepts the 13-byte Ping used by versions 3 and 4. It uses the permanent 96-bit UID for cell mapping and stored settings. The assigned bus address is held in RAM and can change after enumeration.

The shared headers reserve commands 18–24 for phase 6 module updates. These definitions describe
the wire format for the future bootloader and controller job. All multibyte fields are little-endian.

| Command | Request | Addressed reply |
| --- | --- | --- |
| ENTER | Empty | Result with transfer ID zero |
| BEGIN | Nonzero transfer ID, image size, CRC-32, version, chip, board revision, flags | Transfer ID and result |
| DATA | Transfer ID, byte offset, and image bytes | Transfer ID and result |
| END | Transfer ID | Transfer ID and result |
| QUERY | Transfer ID | Transfer ID, result, and first missing byte range (size zero when complete) |
| COMMIT | Transfer ID | Transfer ID and result |
| ERASE | Empty | Result with transfer ID zero |
| HOLD (bootloader v2) | Empty, broadcast only | None |
| EXIT (bootloader v2) | Empty | Result with transfer ID zero: `ok` and a restart into the application, or `invalid` with no valid application |

The controller sends BEGIN to each selected address with the same transfer ID. Retrying BEGIN
with the same ID and identical supported fields preserves progress. Changing those fields while
reusing the active ID is invalid. A valid BEGIN with a different ID replaces the active transfer.
DATA offsets are multiples of 64. Each chunk carries 64 bytes or exactly the remaining image
bytes at the end. DATA and END may
then be broadcast without replies. Addressed QUERY and DATA repair missing chunks for each module
before the controller sends addressed COMMIT. BEGIN permits a downgrade only when bit 0 of the
flags byte is set. Send other bits as zero. Receivers ignore undefined bits.
The current SWD-only firmware ignores these update commands.
The shared dispatcher handles BEGIN through COMMIT. The chip port owns ENTER and ERASE,
including their addressed replies.

COMMIT returns `missingData` if any chunks are absent. Use QUERY to find the missing ranges.
Flash read and metadata publication failures return `flashError`. A retry after either failure
verifies the image again. After a successful COMMIT, retries for the active transfer return
`ok` without reading flash or publishing metadata again. The bootloader independently verifies
the image on boot.

#### Bootloader v2: the way back in

The bootloader can't be updated over the bus, so what it does at reset has to cover an application that runs
but can't be talked to (a bad release, a broken bus handler). Bootloader v1 started any valid application
straight away, which left such a module reachable only over SWD. From v2:

- **Reset window.** After every reset the application didn't ask for, the bootloader listens for 50 ms before
  it starts the application. A broadcast HOLD in that time keeps it in update mode, unplaced, where discovery
  finds it and a new image can be installed. It sends nothing during the window. The controller's `fwhold`
  repeats HOLD every 10 ms while the modules are power-cycled.
- **EXIT.** A bootloader still holding a valid application (an image refused before the erase, a lost reply)
  restarts into it when asked, instead of staying silent until the next power cycle.
- **Honest version.** From the moment a transfer clears the slot, Ping reports application version 0, so an
  interrupted update doesn't pass for an installed one. The previous version is still the floor for the
  downgrade check.

- **Version handover.** The application reports the bootloader it runs behind, not the one it was built
  beside: a v2 bootloader leaves its version in the RAM mailbox as it starts the application, and a v1
  bootloader leaves zero there, which reads as 1.

An application and a v1 bootloader ignore HOLD and EXIT. Boards already flashed with v1 keep v1 until they are
programmed over SWD again; the controller works with both. v2 has built and passed its host tests but has not
run on a board yet.

Build tooling can wrap an already relocated application binary using
`python tools/release/module_image.py --help` from the repository root. Supply the application
slot capacity and the numeric version, chip ID, and board revision for the intended module.
The output contains the SFP1 header followed by the application bytes.

### STM32G031 v0.2 prototype flash map

Build `boot-stm32` and `app-stm32` using PlatformIO. The legacy `node-stm32` environment remains
the standalone SWD image. Use the linked ELF addresses when programming with an SWD probe.

| Start | End (exclusive) | Contents |
| --- | --- | --- |
| `0x08000000` | `0x08002000` | Bootloader and its vector table |
| `0x08002000` | `0x0800F800` | Relocated application and its vector table |
| `0x0800F800` | `0x08010000` | Metadata page, with the 20-byte SFP1 header at the start |

For initial bench programming, erase the module user flash and program the `boot-stm32` ELF at its
linked address. With blank metadata, the module stays in the bootloader and can be assigned by
UID. For an initial SWD application install, program the `app-stm32` ELF using page erase so the
bootloader is preserved, then program the first 20 bytes of the corresponding SFP1 image at
`0x0800F800`. Package the `app-stm32` binary with capacity 55296 and board revision 2. Read the
chip ID from the device. Reset after programming. The bootloader checks chip, revision, vectors
and CRC before handing control to the application.

Bus writes and erases are confined to the application and metadata pages. The last eight bytes
of SRAM carry the application-to-bootloader request across a software reset. Bench-tested on
controller v0.1 #1 (#77): SWD install, update, revert, erase and recovery, and a power cut mid-update.

### PY32F003 v0.3 flash map

`boot-py32` and `app-py32` are the PY32 port, with the same map ([`include/boot_py32_layout.h`](include/boot_py32_layout.h)):

| Start | End (exclusive) | Contents |
| --- | --- | --- |
| `0x08000000` | `0x08002000` | Bootloader and its vector table |
| `0x08002000` | `0x0800F800` | Relocated application and its vector table |
| `0x0800F800` | `0x0800F880` | Metadata page (128 bytes), with the 20-byte SFP1 header at the start |

The PY32 reports chip ID `0x1000` (the low half of DBGMCU_IDCODE) and board revision 3, which is
compiled into `boot-py32`: a later PY32 board revision gets its own bootloader build. Package
`app-py32` with capacity 55296, chip `0x1000` and revision 3.

The PY32 programs flash in whole 128-byte pages, after loading the factory erase/program timings for
the clock in use. The bootloader merges each 64-byte bus chunk into a copy of its page and rewrites
the page ([`include/flash_page.h`](include/flash_page.h)), so chunks may arrive in any order or twice.
BEGIN erases only the metadata page; ERASE clears the metadata page and the whole application slot
(13 sectors and 16 pages).

First install over SWD (Pico debug probe on J6, board powered from 12 V; from `firmware/module`):

    pio run -e boot-py32 -e app-py32
    python ../../tools/release/module_image.py .pio/build/app-py32/firmware.bin app-py32.sfp \
        --capacity 55296 --version 1 --chip 0x1000 --revision 3
    python -c "open('app-py32-header.bin','wb').write(open('app-py32.sfp','rb').read()[:20])"
    pyocd erase -t py32f003x8 --chip
    pyocd flash -t py32f003x8 .pio/build/boot-py32/firmware.elf
    pyocd flash -t py32f003x8 .pio/build/app-py32/firmware.elf
    pyocd flash -t py32f003x8 --base-address 0x0800F800 app-py32-header.bin
    pyocd reset -t py32f003x8

From then on `fwupdate` installs `.sfp` images over the bus. `app-py32` links with `-Wl,-n`: without
it the linker loads the ELF headers in a segment from `0x08000000`, and flashing the ELF overwrites the
bootloader. Bench-tested on controller v0.1 #1 (#88): SWD install, update (14 KB in 13.7 s), refused
downgrade and revert, erase with `enum` and recovery, and a reset mid-update.
