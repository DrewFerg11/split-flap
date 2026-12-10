# Controller v0.1 bring-up, board #1

Bench bring-up of the first assembled controller board, 2026-12-10. Each stage adds one thing (power before the
dev board, the dev board before USB, the bus before a module), and the next stage starts only when the previous
one passes. The expected values come from the schematic ([DESIGN-1](DESIGN-1.md)) and the controller firmware;
the measured column is board #1.

**Result: stages 1–7 pass.** Stage 8 (a module on the bench port J5) is still to do.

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
| TP2 +5V | open | pass | only C6 is on the net with the dev board out |
| TP3 3V3 | ≈ 900 Ω | pass | R6 390 + R8 120 + R7 390 through A and B |
| TP4 A → TP5 B | ≈ 120 Ω | 119.8 Ω | R8 through JP1. About 780 Ω would mean JP1 is open |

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
firmware's default status LED duty is 12/255, which is hard to see in a lit room.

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

## Stage 8: a module on the bench port (to do)

J5 (silk, left to right: 12V GND A B EN) to the module's J2 socket, name to name. Both are sockets, so the leads
are male-to-male. Power off while wiring. A known-good STM32 module first, then the PY32 board. Console: `enum`,
`id`, `test`, `home`, `f 1`. Keep J5 under about 1 A continuous (≈ 9 modules moving); F1 is a slow polyfuse, not a
current limiter.

## Not tested yet

- Reverse polarity on J1 (needs a current-limited supply).
- SETUP button, front panel (J7), fan (J9), shunt current (J6), trunk (J4).
- RS-485 traffic and ENUM placement with modules (stage 8).
- Supply current at each stage (no bench supply with a current display).

## Firmware follow-ups

- Default status LED duty (12/255) is too dim to read in normal light.
- The boot line with flash and PSRAM sizes is lost on the native USB console after a reset; a console command
  that prints it would help.
- After esptool's RTS reset over the native USB port, the console stayed silent until RST was pressed.
