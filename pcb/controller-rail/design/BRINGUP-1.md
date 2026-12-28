# Controller-rail bring-up, board #1 (v0.1)

Bench bring-up of the first assembled controller board, 2026-12-10. Each stage adds one thing (power before the
dev board, the dev board before USB, the bus before a module), and the next stage starts only when the previous
one passes. The expected values come from the schematic ([DESIGN-1](DESIGN-1.md)) and the controller firmware;
the measured column is board #1.

**Result: stages 1–8 pass.** The controller places and talks to both an STM32 module (v0.1) and a PY32 module
(v0.3) through the bench port J5.

## Setup

| Item | What was used |
|---|---|
| Board | controller v0.1 #1, JLC-assembled |
| Dev board | ESP32-S3 dev board in the DevKitC-1 pin layout, rows 25.4 mm apart. esptool: ESP32-S3 (QFN56) rev v0.2, embedded PSRAM 8 MB, 16 MB flash |
| Firmware | `firmware/controller`, env `s3`, local build `dev-ddcf1d7eba94`; LittleFS image from `data/` |
| 12 V | 12 V 2 A plug-in adapter (no current limit) through a barrel-jack screw-terminal adapter into J1 |
| Meter | auto-ranging DMM: Ω for stage 1, DC V for everything else, black lead on TP7 (GND) |

**Without a bench supply.** A current-limited bench supply is the better tool (100 mA for stage 3, 300 mA for
stages 4–7, about 1 A for stage 8). With a plain adapter: pass stage 1 first, check the adapter's polarity with the
meter before it touches J1, keep a hand on the plug at each first power-on, and unplug at any smoke, smell or heat.
The deliberate reverse-polarity test (leads swapped on J1, expect about 0 mA) needs a current limit, so it was
skipped here.

**Test points.** Upper row, left to right: TP4 (A), TP5 (B), TP6 (ENUM). Lower row: TP1 (+12V), TP2 (+5V),
TP3 (3V3), TP7 (GND).

## Stage 1: unpowered

No 12 V, no USB, dev board out. Visual: no bridges on U5 (INA226, 0.5 mm pitch) or U1, JP1 bridged.
Resistance with the black lead on TP7:

| Probe | Expected | Board #1 | Note |
|---|---|---|---|
| TP1 +12V | > 1 kΩ, rising | pass | C1 charges from the meter |
| TP2 +5V | OL, or rising slowly | pass | only C6 is on the net with the dev board out; the reading climbs as it charges |
| TP3 3V3 | ≈ 900 Ω | pass | R6 390 + R8 120 + R7 390 through A and B. Near 0 Ω means 3V3 is shorted to GND |
| TP4 A → TP5 B | ≈ 120 Ω | 119.8 Ω | R8 through JP1. With JP1 open the only path is R6 → 3V3 → GND → R7 through the ICs, so it reads kΩ or more. About 104 Ω (120 ∥ 780) means 3V3 is shorted to GND; check TP3 |

## Stage 2: dev board alone

Dev board out of the carrier, USB from the PC into the S3's own USB port (on this board labelled "ESP32-S3 USB &
OTG", beside the 5Vin/GND pins; the other port is the CH343P USB-serial bridge).

| Check | Result |
|---|---|
| Fits J2/J3 without force (row spacing) | pass |
| Module marking | ESP32-S3-WROOM-1, N16R8 |
| `pio run -e s3 -t upload`, then `-t uploadfs` | pass |
| esptool `flash_id` | 16 MB flash, embedded PSRAM 8 MB |
| Console answers `?` | pass |

The firmware prints flash and PSRAM sizes once at boot, and that line is usually gone by the time the native
USB port reopens after a reset, so esptool's `flash_id` is the easier way to read the sizes. After esptool's RTS
reset the console stayed silent until the dev board's RST button was pressed.

## Stage 3: carrier alone on 12 V

Dev board out, no USB.

| Probe | Expected | Board #1 |
|---|---|---|
| TP1 +12V | ≈ 12 V | 12.45 V |
| TP2 +5V | 5.0–5.2 V | 5.18 V |
| TP3 3V3 | 0 V (3V3 comes from the dev board) | 0 V |
| U1, L1, Q1 after 30 s | cold | pass |

## Stage 4: dev board in, 12 V, no USB

| Probe | Expected | Board #1 |
|---|---|---|
| TP2 +5V | ≈ 4.8 V (5.18 V minus D2) | 4.91 V |
| TP3 3V3 | 3.25–3.35 V | 3.30 V |
| D5 power LED | on | on |
| D4 status LED | 500 ms on / off (setup hotspot) | pass, see note |
| VBUS, port 1 | < 0.5 V | −4.5 mV |
| VBUS, port 2 | < 0.5 V | 5.9 mV |

VBUS was measured with a USB-C to USB-A cable plugged into each port in turn, nothing on the other end, across
the A plug's two outer contacts (pin 1 VBUS, pin 4 GND). Both ports read 0 V, so a computer can be connected while
the board runs from 12 V.

D4 looked dark at the first power-on and blinked normally after the 12 V was unplugged and reconnected. The
build board #1 ran (`dev-ddcf1d7eba94`) set the status LED duty to 12/255 by default, which is hard to see in a lit
room; #82 raised the default to 64.

## Stage 5: USB and 12 V together

| Check | Result |
|---|---|
| Console with both connected | pass |
| `wifi` | setup hotspot `split-flap-XXXX`, 192.168.4.1 |
| `scan` with nothing attached | 0 modules found, prints its hint, console stays responsive |
| 12 V unplugged, USB in: D5 | stays on |
| 12 V unplugged, USB in: TP1 / TP2 / TP3 | 11.5 mV / 63 mV / 3.29 V |
| Console after 12 V is removed | still responsive |

With USB only, TP2 reads about 0 V on this dev board: it does not pass USB VBUS out to its 5V pin. That matches the
stage 4 back-feed result. Nothing on the carrier needs +5V when the 12 V is off.

## Stage 6: Wi-Fi, web page and the 12 V monitor

Wi-Fi set up from a phone through the setup hotspot's captive portal. After the restart the console's `wifi`
shows the network, IP and RSSI, and `GET /api/status` answers.

| Check | Expected | Board #1 |
|---|---|---|
| `carrier.voltage` vs meter at TP1 | within 0.1 V | 12.37 V vs 12.45 V |
| `carrier.current` | null (no shunt on J6) | null |
| 12 V unplugged, USB in | `rail: "Display off"`, `alert: true` | pass (voltage 1.49 V while C1 drains); no reset |
| 12 V reconnected | "Power settling", then `"Display on"`, `alert: false` | pass; no reset |

The SETUP button test (hold SW1 through a reset to open the hotspot) was not run.

## Stage 7: bus and ENUM, nothing attached

12 V and USB connected, no modules. DC V, black lead on TP7 unless stated.

| Probe | Expected | Board #1 |
|---|---|---|
| TP4 A | ≈ 1.87 V | 1.871 V |
| TP5 B | ≈ 1.43 V | 1.431 V |
| TP4 − TP5 (black on TP5) | ≈ +0.44 V | 0.441 V |
| TP6 ENUM, firmware running | 3.3 V (raised by the boot scan) | 3.30 V |
| TP6 ENUM, dev board RST held | 0 V (R9 pull-down) | 0 V |

The idle values are the bias divider with only this board's 120 Ω termination: 3.3 V × 120 / 900. With a
terminated module on the bus, A − B drops to about 0.24 V.

## Stage 8: a module on the bench port

J5 (silk, left to right: 12V GND A B EN) to the module's **J1** header (the input side), name to name, with
male-to-female leads. 12V, GND, A and B are the same on J1 and J2, but pin 5 is `ENUM_IN` on J1 and `ENUM_OUT`
on J2: with EN on J2 the module is never placed and `enum` reports none. Power off while wiring. Keep J5 under
about 1 A continuous (≈ 9 modules moving); F1 is a slow polyfuse, not a current limiter.

**STM32 module (v0.1, motor and hall fitted).** A known-good module first, so a failure points at the controller.

| Console | Result |
|---|---|
| `enum` | 1 module placed: address 1, position 0, fw 2 |
| `ping` | fw 2, UID reported |
| `test` | PASS: forward +966, reverse −994 counts |
| `home` | homed, 62 counts past the hall edge |
| `f 1`, `f 10` | at 1.17 and 10.12, peak 36 mA |
| 12 V monitor during the moves | 12.37 V, Display on |

**PY32 module (v0.3 board #1, `node_py32`).** No motor, no hall sensor, C1 not fitted (C1 is the motor rail's
bulk capacitor, not needed without a motor). The module's LED blinks at 2 Hz while unplaced.

| Console | Result |
|---|---|
| `enum` | 1 module placed: address 1, position 0, fw 5 |
| `ping` | fw 5, UID reported |
| `s` | idle, not homed, ENUM in high. Motion stops with "STALL (no encoder counts)", as expected with no motor |

This is the PY32 board's first run on the bus with the controller: its RS-485 transceiver, DE control and ENUM
input work with `node_py32`.

## USB console resets the controller

Opening and closing the native USB serial port with a terminal's default line settings resets the ESP32-S3
(DTR/RTS drive the S3's USB reset logic). Measured: uptime from `/api/status` fell from 35 s to 8 s after a bare
open and close. Once, the reset left the console silent and the controller off Wi-Fi until RST was pressed. With
DTR and RTS held low before the port opens, the console works and the controller does not reset (uptime kept
counting). A board that drops off the network after a console session has most likely been reset this way.

## Not tested yet

These are the **v1.0 gate** (README, Versions): v1.0 is tagged once a full display has run on the board, with ENUM
measured at the far module's MCU pin with a full row and at 30 rows, and the fan PWM checked.

- Reverse polarity on J1 (needs a current-limited supply).
- SETUP button, front panel (J7), fan (J9), shunt current (J6).
- A full row on the trunk J4 (ENUM at the far module's MCU pin).
- Supply current at each stage (no bench supply with a current display).

Tested since: board #1 runs the bench display through the trunk J4 (three rows, nine modules: 6 STM32, 3 PY32), and motor moves pass on the PY32 boards.

## Firmware follow-ups

All three were fixed in #82 after this bring-up; the measurements above used the earlier build.

- Default status LED duty 12/255 was too dim to read in normal light: now 64.
- The boot line with flash and PSRAM sizes is lost on the native USB console after a reset: the `info` command
  prints it.
- Opening the native USB port with default DTR/RTS resets the controller, and after esptool's RTS reset the
  console stayed silent until RST was pressed: `env:s3` now holds DTR and RTS low for `pio device monitor`, and
  the controller README says how to do the same from other tools.
