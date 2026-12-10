# bringup/py32

Bring-up for the [module board](../../../pcb/module-board-py32/) v0.3 (PY32F003F18P6). Board design:
[DESIGN-v0.3.md](../../../pcb/module-board-py32/design/DESIGN-v0.3.md). This folder has an SWD smoke test that needs
no firmware; the module firmware for this board is the `node_py32` build in [`../module`](../../module/).

## Probe
A Raspberry Pi Pico running [debugprobe](https://github.com/raspberrypi/debugprobe/releases)
(`debugprobe_on_pico.uf2`) acts as a CMSIS-DAP probe. Wiring to J6 (pad 1 is the square pad):

| J6 pad | Signal | Pico |
|---|---|---|
| 1 | +3V3 | pin 36 (3V3 OUT), only when the board is **not** on 12 V |
| 2 | SWDIO | GP3 (pin 5) |
| 3 | SWCLK | GP2 (pin 4) |
| 4 | NRST | GP1 (pin 2), optional |
| 5 | GND | GND (pin 3) |
| 6 | DBG_TX | GP5 (pin 7), optional |
| 7 | DBG_RX | GP4 (pin 6), optional |

Pico 3V3 (about 300 mA) is enough with no motor or hall sensor attached. Never connect it while J1 has 12 V.

## Tools

    pip install pyocd
    pyocd pack install py32f003
    pyocd list                      shows "Raspberry Pi Debugprobe on Pico (CMSIS-DAP)"

## Smoke test

    python swd_smoke.py

Pass: chip ID read, flash blank (new boards), SRAM OK, the LED blinks 5 times.
"No ACK" means the chip isn't answering: check 3.3 V between pads 1 and 5, SWDIO/SWCLK not swapped, GND, and
that the header pins are soldered.

## Flash the module firmware

From [`../../module`](../../module/):

    pio run -e node_py32 -t upload

Or with pyOCD directly: `pyocd flash -t py32f003x8 .pio/build/node_py32/firmware.hex`.
