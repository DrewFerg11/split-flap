# Split-flap controller-rail — Design document, revision 1

(Written for the board released as controller v0.1; renamed controller-rail at v0.2, silkscreen only. The lineup of three controller boards: [`../../CONTROLLER-LINEUP.md`](../../CONTROLLER-LINEUP.md).)

**Board:** the display's controller: a carrier for an ESP32-S3 dev board that sits at the bottom of the
display, drives the RS-485 trunk and the ENUM wire, and takes its own 12 V from the PSU.
**Status (2026-12-27):** steps 1–4 done (this document, schematic ERC-clean, board routed, **DRC 0 errors**,
**fab package in `fab/`**). Ordered 2026-12-01 (step 5). Board #1 bring-up stages 1–8 pass
([BRINGUP-1](BRINGUP-1.md)); it now runs a 3-row, nine-module display on the trunk (J4); next: a full row.
**Date:** 2026-11-23
**Target:** KiCad 10, fabricated and assembled by JLCPCB. Tracking issue: #28.

## Steps (plan of record)

| Step | What | Status |
|---|---|---|
| 1 | Design doc: requirements, blocks, parts with LCSC numbers, pin map, connectors, power | **this document** |
| 2 | Board outline: dev board footprint, connector edges, mounting holes, antenna clearance; placement | **done, §8** (row spacing provisional) |
| 3 | Schematic in KiCad, ERC-clean | **done, §12** |
| 4 | Layout, DRC, verify scripts, fab package in `fab/` | **done, §12b** |
| 5 | Order 5 boards (assemble 2), bring up with the controller firmware: console, bus to 4 modules, Wi-Fi | ordered 2026-12-01; board #1 stages 1–8 pass 2026-12-10 ([BRINGUP-1](BRINGUP-1.md)): STM32 and PY32 modules placed on J5; 4 modules on the bus to do |

---

## 1. What this board is

```
 PSU 12 V ──┬── rail bus (12 AWG) ───────────── module power, every row
            │
            └── J1 ─ F1 ─ Q1 ─ +12V ─┬─ TPS54202 ─ 5.2 V ─ D2 ─ dev board 5V pin
                                      ├─ U5 INA226 (Vbus)          │
                                      └─ J5 bench port (12 V)      ▼ dev board LDO ─ +3V3
                                                                   │
 ESP32-S3-DevKitC-1 (sockets J2/J3) ── GPIO4/5/6 ── U3 GM3085E ── A/B ── J4 trunk ── rail
                                    ── GPIO7 ───── U4 buffer ──── ENUM ─┘
                                    ── I2C ─────── U5 INA226, J7 panel (OLED, buttons, LED; optional)
```

* **One controller per display.** It is the bus master and one physical end of the RS-485 trunk.
* **The ESP32 is a plug-in dev board** (ESP32-S3-DevKitC-1, N16R8) in two 1×22 sockets. JLC assembles
  everything else. No RF, USB or 3.3 V regulator design on this board, and a dead ESP32 is a swap.
* **Module power does not pass through this board.** The PSU feeds the rail's bus directly
  ([`hardware/rail`](../../../hardware/rail/)); the controller has its own pair of leads and draws
  ~0.1–0.25 A.

## 2. Settled decisions (Drew, 2026-11-23 to 2026-11-28)

| Decision | Consequence for this board |
|---|---|
| **ESP32-S3**, not the C3 | dual core, 16 MB flash (two OTA slots + web UI + TLS), native USB; firmware env `s3` exists |
| **Dev board in sockets**, not a soldered module | sockets + carrier circuits only; the antenna sits on the dev board |
| **ESP32-S3-DevKitC-1 N16R8** (44-pin, two USB-C) | the board Drew has; pin rows and spacing measured before layout (§13 Q1) |
| **12 V straight from the PSU** on its own leads | J1 screw terminal; no 12 V on the trunk connector |
| **Optional front panel** (Drew, 2026-11-28): OLED, NEXT / DO / RESET buttons and three dim LEDs (alive, Wi-Fi, 12 V) on the side of the PSU enclosure, from loose parts, no panel PCB. Buttons are for debugging; day-to-day control is Home Assistant | J7, a 2×7 shrouded header and a ribbon cable (§7.4) |
| **One PSU, switched by a Shelly** (Drew, 2026-11-28): the whole display, controller included, is off when HA turns the PSU off | nothing on the board; an always-on USB supply into the dev board is possible later (D2 already isolates it) |
| **Enclosure under the bottom row** with the PSU, fuse block, Shelly and this board; cover on | SW1 is unreachable once closed (BTN1 on the panel is the same line); USB reached by a panel-mount USB-C extension from the dev board's USB port |
| **INA226 on the 12 V input** | bus voltage always; whole-display current with an optional external shunt (§7.5, §13 Q3) |
| **Bench port J5 stays at 2 A** (2026-11-28): about 9 modules moving (~1 A with the controller), one brief jam fine. F1 is a slow overload device, not a current limiter: 2 A hold / 4 A trip, and its datasheet trip test is 8 A for up to 2 s, so a 3 A stall can sit below the trip point (2026-11-30 review). **J5 operating limit: ≤ 1 A continuous** (about 9 modules moving with the controller), and **external current limiting on the 12 V supply is a requirement** whenever J5 feeds modules (the 1 A figure describes intended use, it is not fault protection); F1 does not guarantee a prompt trip at 3 A, and dupont wire is the weak link. Don't rely on F1 to protect the wiring. A 3 A version (bigger fuse, 1 mm feed down a new edge strip) was considered and dropped: not needed for bench work | F1 2 A, J5 fed by the 0.4 mm +12V track (§12b): measured ≈ 86 mm from Q1, ≈ 0.1 Ω, so ≈ 0.2 V / 0.4 W at 2 A |
| **Keep the shunt input** (J6): plan a 75 mV / 50 A shunt (1.5 mΩ, matching the LRS-600-12's 50 A; PSU choice in [`hardware/rail`](../../../hardware/rail/)), fitted after the main fuse, before any split | ~1.67 mA per count on the INA226 (§7.5) |
| **Keep SW1** (2026-11-28): Wi-Fi recovery doesn't need it (the firmware falls back to a setup hotspot when the saved network fails), but it gives a factory reset on the bench and costs pennies. From 2026-12-31 the firmware no longer opens the hotspot by itself beside a saved network, so SW1 held at power-up is the way back in on a board with no panel | GPIO16, shared with the panel's NEXT |
| **Keep D5** (power LED) and make every LED dim (~0.5 mA; firmware can dim the GPIO ones further) so nothing distracts from the display | R14/R15 1 k on board, panel LEDs 2.2 k / 22 k |
| **Fan header** (2026-11-28), fitted but the fan optional | J9 + Q2/D6 on GPIO42 (§7.6) |
| **Spare GPIOs as bare pads under the dev board**, not headers: J8 and J10, identical and mirrored | 12 spare GPIOs in total with J7's two (§7.2) |
| **Bottom-edge layout** (Drew's sketch): panel header and bench port side by side between the lower mounting holes, SW1 and the LEDs in the corners above them | board 57.5 × 66.2 (§8); J5 became a vertical socket 2026-11-30, which took 1.3 mm off the height |
| Order 5 PCBs, **assemble 2** | spares stay bare |

## 3. Requirements

| # | Requirement |
|---|---|
| F1 | Carry an ESP32-S3-DevKitC-1 in sockets; feed its 5V pin; take +3V3 from its LDO |
| F2 | RS-485 master on the firmware's `s3` pins: UART1 RX GPIO5, TX GPIO6, DE+RE GPIO4 |
| F3 | Trunk end: 120 Ω termination (removable), the bus's only fail-safe bias, A/B surge/ESD clamp |
| F4 | Drive the shared ENUM wire (GPIO7) to every row's pin 5 at 3.3 V logic, low during boot |
| F5 | 12 V input with fuse, reverse-polarity block and TVS; buck to 5 V for the dev board |
| F6 | Read the 12 V supply voltage; read the whole display's current if a shunt is fitted |
| F7 | Status LED, power LED, setup button; optional front panel (OLED, buttons, LED); spare GPIO header |
| F8 | Bench port: dupont leads from J5 to a module or a row (same pin order as the module's headers; EN goes to the module's J1, where pin 5 is ENUM_IN); from a breadboard for several rows |
| S1 | Trunk sized for the full display: 21+ rows, 63+ modules, rows not fixed |
| E1 | JLC 2-layer, JLC assembly (top side); THT connectors JLC-placed |

## 4. Bus — RS-485

| Item | Decision |
|---|---|
| Transceiver | **GM3085E** `C269864`, the module board's part: 3–5.5 V, 1 Mbps, 256 nodes, half-duplex, ±15 kV ESD |
| Direction | DE and /RE tied to GPIO4 (firmware drives both); R4 100 k pull-down keeps the driver off while the ESP32 boots |
| RO | R5 10 k pull-up: RX idles high while the receiver is off (transmitting) |
| Termination | R8 120 Ω across A–B through **JP1, a solder jumper bridged as shipped** (cut it only if the controller is ever not at a trunk end). The far end is the JP1 on the last row's module ([module DESIGN-1 §4](../../module-board/design/DESIGN-1.md)) |
| Fail-safe bias | R6 390 Ω A→3V3, R7 390 Ω B→GND. Both ends terminated (60 Ω): idle A–B = 3.3 × 60 / 840 = **0.24 V**; 3.9 mA. The GM3085E is a true fail-safe receiver: RO is guaranteed high at A−B ≥ −50 mV (threshold −200 … −50 mV, GM3085E datasheet), so the idle bias has ≥ 0.28 V of margin and the bias resistors are belt-and-braces |
| Protection | D3 **SM712** `C7420375` (Preferred): asymmetric −7 / +12 V clamp per line, made for RS-485 common-mode range |
| Baud | 250 kbps (`sfbus.h`) |

## 5. ENUM driver

One shared ENUM wire runs from the controller up the rail to pin 5 of every row
([rail notes](../../../hardware/rail/README.md#enum-on-the-rail--decided-2026-11-13)).

* **U4 74LVC1G125** `C12519` buffers GPIO7: the 2 m wire's shorts and ESD land on a 10-cent buffer,
  not the ESP32. OE tied low (always driving). 24 mA drive at 3.3 V.
* **R9 100 k** pulls the buffer input low, so ENUM is low from power-on until the firmware raises it.
* **R10 100 Ω** in series limits current into a short.
* **Load:** each row's first module has 1 k in series with `ENUM_IN` and a pull-down R5 to GND at the MCU
  pin, so the MCU sees only R5 / (1 k + R5) of the rail, and the buffer's own output resistance (about 30 Ω up to 85 °C, ~40 Ω at 125 °C,
  estimated from the Nexperia 74LVC1G125 V_OH minimum of 2.3 V / 2.0 V at −24 mA and 3.0 V; not a guaranteed figure) adds to R10. The PY32F003's V_IH is 0.7 × VCC = 2.31 V (datasheet). With R5 = 10 k
  (module v0.3 as drawn): 21 rows ≈ 2.4 V at the MCU pin, almost no margin; 30 rows fails. With **R5 = 100 k**
  (module change agreed 2026-11-30): 21 rows ≈ 3.2 V, 45 rows ≈ 3.1 V, and the wire carries about 0.7 mA (21 rows) to 1.4 mA (45 rows).
  **Do not lower R10** to 47 Ω: a short on the wire could then exceed U4's ±50 mA absolute maximum (Nexperia Rev 17).
  Module firmware must leave `ENUM_IN`'s internal pull-up off; test that it defaults low with the controller disconnected and during power sequencing.

## 6. Power

### 6.1 Budget (12 V in)

| Load | Current | Note |
|---|---|---|
| ESP32-S3 (Wi-Fi TX peaks) + dev board | ≤ 400 mA at 3.3 V, ~100 mA average | datasheet peaks; the dev board LDO's input current ≈ its output |
| GM3085E driving the terminated bus | ~40 mA while transmitting | 60 Ω load |
| Bias, ENUM load, LEDs, INA226 | ~15 mA | |
| Panel OLED + LED (optional) | ~25 mA | |
| **5 V side** | **≤ 0.5 A peak, ~0.15 A average** | |
| **12 V side** (buck ~88 %) | **≤ 0.25 A peak, ~0.08 A average** | |
| Bench port J5 | a row: ~0.3 A moving, 3 A stalled | shares F1 |

### 6.2 Protection

| Part | Job |
|---|---|
| **F1** BSMD1812-200-33V polyfuse (2 A hold / 4 A trip) `C7433877` | the module board's part; covers the controller and the bench port. A slow overload device (trip test 8 A, up to 2 s), not a current limiter |
| **Q1** AO3401A `C15127` (Basic) + **DZ1** MM1Z10 `C107591` + R1 100 k | reverse-polarity ideal diode, as on the module board. **Drain to F1, source to +12V** |
| **D1** SMAJ15A `C19077535` (Preferred) | surge clamp, 24.4 V at full current: under the TPS54202's 28 V |
| C1 10 µF 50 V 1206 + C2 100 nF | buck input; all ceramic (an SMD electrolytic would force Standard PCBA, as found on the module board) |

### 6.3 5 V buck

**TPS54202DDCR** `C191884` (TI, 4.5–28 V in, 2 A sync, 500 kHz, internal compensation, ceramic output):

* R2 100 k / R3 13 k → V_OUT = 0.596 × (1 + 100/13) = **5.18 V**.
* L1 **10 µH** FNR4030S100MT `C167879` (2.4 A sat, 130 mΩ): ripple ≈ 0.6 A p-p at 12 V in; fine to ~1.2 A out.
* C3 100 nF boot; C4/C5 2 × 22 µF 25 V 1206 (`C12891`, Basic) output.
* **C12 75 pF C0G 0603** (`C1681`) across R2: TI's feedforward capacitor for ceramic output capacitors (their 5 V / 2 A reference design uses the same 100 k / 13.3 k divider, 2 × 22 µF and 75 pF; datasheet §7.2.3.5.3). Added 2026-11-30 from a design review.
* EN left open (internal pull-up = enabled): confirmed in TI's datasheet ("Float the EN pin to enable").
* The TPS5430 (Basic, no extra fee) was the alternative; its internal compensation expects an
  output capacitor with ESR (electrolytic), which this board avoids.

### 6.4 Into the dev board

* **D2 SS34** `C8678` (Basic) from the buck to the dev board's 5V pin: ~0.35 V drop → ~4.8 V. The dev
  board's LDO (AMS1117-class, ~1 V dropout) still makes 3.3 V.
* D2 stops the dev board's USB 5 V back-feeding the buck when USB is plugged in with 12 V off. With both
  connected, whichever is higher supplies the 5 V rail (USB at 5.0 V usually wins). **Whether the dev board lets this
  board feed the computer's USB VBUS is not yet verified** (the clone's schematic is unknown): check VBUS at both USB
  connectors with 12 V on and no cable (open item 9) before connecting a computer while externally powered.
* **+3V3 on this board comes from the dev board's 3V3 pins** (its LDO). This board adds ~80 mA.
* **C6** 10 µF 10 V X5R 0603 (`C19702`, Basic) on +5V at the socket. At 5 V DC bias an X5R part loses a large fraction of its nominal capacitance; accepted because C6 is extra local capacitance beside the dev board's own and the buck output already has C4/C5 (2 × 22 µF 25 V). The BOM value carries the voltage ("10u 10V") so a substitution cannot drop the rating unnoticed.

## 7. Blocks

### 7.1 Dev board — ESP32-S3-DevKitC-1 (N16R8)

Two 1×22 2.54 mm female sockets, J2 (left row) and J3 (right row), `C7499337` (8.5 mm tall).
Pin order as printed on the DevKitC-1, pin 1 at the end away from the USB ports; **confirm against
Drew's board before layout (§13 Q1).**

| J2 pin | DevKit | Net | | J3 pin | DevKit | Net |
|---|---|---|---|---|---|---|
| 1, 2 | 3V3 | +3V3 (source) | | 1 | G | GND |
| 3 | RST (EN) | ESP_EN → R23 → panel RESET | | 2, 3 | TX/43, RX/44 | — (USB-UART) |
| 4 | GPIO4 | RS485_DE | | 4, 5 | GPIO1, 2 | panel LED1 (R22), panel spare 1 |
| 5 | GPIO5 | RS485_RX | | 6–10 | GPIO42–38 | GPIO42: fan PWM (R25 → Q2); 41, 40, 39, 38 → J10 |
| 6 | GPIO6 | RS485_TX | | 11–13 | GPIO37–35 | — (octal PSRAM) |
| 7 | GPIO7 | ENUM_GPIO | | 14 | GPIO0 | — (BOOT strap) |
| 8 | GPIO15 | LED_STATUS | | 15 | GPIO45 | — (strap) |
| 9 | GPIO16 | BTN_SETUP | | 16, 17 | GPIO48, 47 | 48 → J8, 47 → J10 |
| 10 | GPIO17 | INA_ALERT | | 18–20 | GPIO21, 20, 19 | panel spare 2, — (19/20 USB) |
| 11 | GPIO18 | BTN_2: panel DO | | 21, 22 | G | GND |
| 12 | GPIO8 | I2C_SDA | | | | |
| 13, 14 | GPIO3, 46 | — (straps) | | | | |
| 15 | GPIO9 | I2C_SCL | | | | |
| 16–19 | GPIO10–13 | EXP_IO10–13 (J8) | | | | |
| 20 | GPIO14 | panel LED2 (R21) | | | | |
| 21 | 5V | +5V (fed by this board) | | | | |
| 22 | G | GND | | | | |

Bus and ENUM pins are the firmware's existing `s3` defaults (`defaultPins()` in `lib/sfctl`), so the
console runs unchanged. I²C on GPIO8/9 is the Arduino-ESP32 default for the S3.

### 7.2 Connectors

| Ref | What | Part | Pins |
|---|---|---|---|
| J1 | 12 V in from the PSU | 5.08 mm screw terminal, 2 P, WJ500V-5.08-2P `C8465` | 1 +12V_IN · 2 GND |
| J4 | Trunk to the rail | 3.5 mm screw terminal, 4 P, DB125-3.5-4P `C2757925` | 1 GND · 2 A · 3 B · 4 ENUM (rail order without 12 V) |
| J5 | Bench port | 5-pin vertical female socket `C7499325` (ZX-PM2.54-1-5PY, same family as J2/J3), same pin order as the module board's J1/J2; for a module on the bench, lead pin 5 to **J1** (ENUM_IN; J2.5 is ENUM_OUT) | 1 +12V · 2 GND · 3 A · 4 B · 5 ENUM: dupont leads to a module or a breadboard (socket rated ~3 A per pin; F1 is a slow overload device, not a limiter, and dupont wire is the weak link at roughly 1-2 A) |
| J6 | Shunt sense | 3.5 mm screw terminal, 2 P, DB125-3.5-2P `C466970` | 1 SHUNT+ (PSU side) · 2 SHUNT− (load side) |
| J7 | Front panel | 2×7 2.54 mm shrouded header `C11215` (JLC-fitted) | 1 3V3 · 2 GND · 3 SDA · 4 SCL · 5 NEXT · 6 DO · 7 RESET · 8 GND · 9 LED1 · 10 LED2 · 11 LED3 · 12, 13 spare · 14 GND |
| J8, J10 | Expansion (DNP) | two identical 1×8 bare-pad strips **under the dev board**, mirrored 10.5 mm in from each side edge: pull the dev board, solder wires, run them out the side | J8: 3V3 · IO10 · IO11 · IO12 · IO13 · IO48 · 5V · GND. J10: 3V3 · IO39 · IO40 · IO41 · IO47 · IO38 · 5V · GND. One of IO38/IO48 also drives the dev board's RGB LED (board revision) |
| J9 | Fan | 1×2 2.54 mm pin header `C492401` (JLC-fitted) | 1 +12V · 2 FAN− (switched by Q2) |
| J2/J3 | Dev board | 1×22 female sockets `C7499337` | §7.1 |

The bench port replaces today's bench setups (dev board + MAX3485 adapter, or a spare module board as a
bridge). With a module on J5 and nothing on J4, that module's JP1 is the far-end termination.

### 7.3 Status and setup

* **D4** status LED on GPIO15 (1 k, red `C2286`); **D5** power LED on +3V3.
* **SW1** SETUP button `C318884` (Basic) on GPIO16 to GND, 10 k pull-up + 100 nF. For Wi-Fi setup /
  factory reset (#11). The dev board's own BOOT and RST buttons stay usable.

### 7.4 Front panel (J7)

The controller sits in a closed enclosure under the bottom row. J7 brings a front panel out to the side of
that box on a 14-wire ribbon (IDC plug on the board end; split and solder the wires at the panel end).
Everything on the panel is optional and off the shelf; there is no panel PCB.

| Pin | Signal | Panel part |
|---|---|---|
| 1, 2 | 3V3, GND | OLED power |
| 3, 4 | SDA, SCL | 0.96" (SSD1306) or 1.3" (SH1106) 128×64 I²C OLED, address 0x3C. Wire its pins by name: modules come as GND-VCC or VCC-GND |
| 5 | NEXT = GPIO16, R27 100 Ω | button to GND. Same line as SW1 SETUP. Steps through the OLED pages |
| 6 | DO = GPIO18, R28 100 Ω | button to GND (R20 10 k pull-up on the board). Runs the action of the page shown |
| 7 | RESET = the dev board's EN, through R23 100 Ω | button to GND: restarts the ESP32 without opening the box |
| 8, 14 | GND | buttons' and LEDs' common |
| 9 | LED1 = GPIO1, R22 2.2 k | "controller alive" (~0.6 mA, dim; firmware can dim it further) |
| 10 | LED2 = GPIO14, R21 2.2 k | Wi-Fi / Home Assistant connected |
| 11 | LED3 = +12V, R24 22 k | 12 V present (PSU on), hardware-driven: right even if the ESP is off or crashed (~0.45 mA) |
| 12, 13 | GPIO2, GPIO21 | spare: a third button or LED later (no parts on the board) |

LEDs: anode to the pin, cathode to GND. All resistors sit on the controller, so the panel is wires only.
R23/R27/R28 (100 Ω in series with RESET, NEXT and DO) take the edge off static from a finger on a panel button.

**Debug use (firmware to do).** Day-to-day control is Home Assistant and voice; the panel is for service,
and works with Wi-Fi or HA down. NEXT steps through OLED pages, DO runs the page's action:

| Page | Shows | DO |
|---|---|---|
| Status | firmware version, uptime, last error | clear the error |
| Wi-Fi | network, IP, signal, HA link | hold 5 s: Wi-Fi setup mode |
| Power | 12 V, current (with a shunt) | stop all motors |
| Modules | count found, missing or faulted | re-scan the bus |
| Flaps | homing state | home all |
| Test | — | cycle every flap |
| Identify | module address and row | spin that module (NEXT: next one): the one-time row map |
| Reset | — | hold 10 s: factory reset |

I²C pull-ups R17/R18 4.7 k on the board (an OLED module's own pull-ups in parallel are fine). Keep the
ribbon under ~0.5 m: the INA226 shares the bus. Start the bus at 100 kHz and check rise time with the real ribbon and OLED.

### 7.5 12 V monitor

**INA226** `C49851` at I²C 0x40 (A0 = A1 = GND), alert on GPIO17.

* **Vbus** = the controller's +12V (after Q1): the PSU voltage, always.
* **Current (optional):** J6 takes the two sense leads of a shunt in the PSU's main 12 V lead, e.g. a
  75 mV / 50 A panel shunt (1.5 mΩ): the INA226's ±81.92 mV range covers it, 16 bits ≈ 1.5 mA per count.
  That gives the whole display's current and power (Home Assistant, jam/stall detection across the
  board). R11/R12 10 Ω + C9 100 nF filter the inputs. The 10 Ω resistors limit surge into the inputs but are not
  fuses: protect thin sense leads near the shunt and use separate Kelvin leads to it. **Nothing on J6 = the
  inputs float and the reading is undefined**, so the firmware must report no current unless a shunt is configured.

### 7.6 Fan (J9, optional)

Fitted header, fan optional. A 2-wire 12 V fan (≤ 150 mA, e.g. a quiet 40 mm) plugs into J9: pin 1 +12V,
pin 2 to **Q2 AO3400A** `C20917` (low-side switch, drain to J9.2, source to GND). GPIO42 drives the gate
through R25 100 Ω; R26 100 k holds it off while the ESP32 boots. **D6 SS34** `C8678` (Basic, 3 A, the same part as D2) across the fan
catches the flyback (the 1N4148W first chosen is only rated 150 mA average, the fan's maximum). PWM (a few kHz to 25 kHz) sets the speed; an I²C temperature sensor on the panel
wires (J7 pins 1–4) can tell the firmware when to run it. Expected need: low. The box dissipates ~3–5 W
(PSU losses at the display's light average load, controller, Shelly) and the LRS-600-12 has its own
fan; vent slots are likely enough.

### 7.7 Expansion and accessories (nothing here needs a board change)

**Spare GPIOs (12):** GPIO2 and GPIO21 on J7 pins 12 / 13 (reachable at the panel header); GPIO10–13 and 48 on the J8
pad strip; GPIO38, 39, 40, 41 and 47 on J10. Both strips also carry 3V3, 5V and GND. J8 and J10 sit under the dev
board: solder wires with the dev board off and run them out the sides.

* **GPIO38 / GPIO48 drive the dev board's RGB LED:** Espressif's initial DevKitC-1 uses GPIO48 and v1.1 uses GPIO38
  (the clone may follow either). Driving that pin as a general output also drives the LED; use the other pin, or use
  the LED as a status light.
* **I²C accessory:** J7 pins 1–4 are 3V3, GND, SDA, SCL (GPIO8/9): a sensor board (temperature, light, RTC) can be wired
  there without touching the panel ribbon. Qwiic cables carry the same four signals in a different order.
* **SPI accessory:** GPIO10–13 on J8 are the S3's default FSPI pins (CS, MOSI, SCK, MISO), so a microSD logger or an
  Ethernet module wires straight to them.
* **UART accessory (for example a Zigbee co-processor):** any two spare GPIOs, such as GPIO39/40 on J10.
* **Buzzer:** a passive piezo between J7 pin 12 (GPIO2) and GND.
* **Accessory power:** the 3V3 rail comes from the dev board's regulator, which already carries about 80 mA from this
  board plus the ESP32. Small sensors are fine; a radio or Ethernet module needs its own power budget first.
* **Probing:** the test pads cover +12V, +5V, 3V3, RS-485 A and B, ENUM and GND. The RS-485 TX, RX and DE signals can be
  probed on the dev board's own pin pads (GPIO6, 5, 4).

**Candidates for a later board revision:** a keyed accessory connector outside the dev board's footprint (J8/J10 are
unreachable once it is fitted), a pad for the buck output before D2, and a switched bench-port supply so J5 can be
power-cycled from the console.

## 8. Mechanical (step 2)

`scripts/gen_board.py` writes `split-flap-controller-rail.kicad_pcb`: outline, mounting holes, placement,
antenna keep-out and GND pours on both layers (no routing yet). `scripts/check_place.py` checks
courtyard overlaps and edges.

**Board: 57.5 × 66.2 mm**, 2 layers, 1.6 mm, corners r 2. Four M3 holes 3.6 mm in from each corner.

**Dev board** (seller's drawing, 2026-11-23): 63 × 28 mm including the module's antenna overhang, 22 pins
per row at 2.54, rows **25.4** apart (measured by Drew 2026-11-28: calipers, and 11 holes on perfboard), pin 1 7.7 mm from the antenna end, pin 22 1.5 mm from
the USB end. Pin labels match §7.1. Its regulator is a 1117 (AMS1117-3.3 class, ~1 A).

| Region (board mm, origin top-left, +x right, +y down) | What |
|---|---|
| **left edge** | dev board's **USB-C ports**, faces 0.5 mm inside the edge (Drew: USB out the side for access) |
| **right edge** | dev board's **antenna end 6 mm past the edge**: the antenna is over air. A rule area (x 53–57.5 between the rows) keeps tracks and pours out from under the module end; only the socket pins are there |
| y 27 / 52.4 | sockets J2 (3V3 … 5V, G) and J3 (G, TX, RX … G), pin 1 at x 55.34 (antenna end), pin 22 at x 2.0. Row spacing is 25.4 mm, measured on the clone dev board (57.15 × 27.94 mm). **The carrier is built for these 25.4 mm-row clones; the official Espressif DevKitC-1 (v1.1 drawing: 25.40 mm wide, rows 1.27 mm from each edge = 22.86 mm apart, 62.74 mm long) will not seat** |
| top edge | screw terminals, wires entering from the top: **J1 12 V in** (5.08), **J6 shunt**, **J4 trunk** (3.5) |
| under the terminals, left | 12 V protection (F1, Q1, DZ1, R1, D1) and the **5 V buck** (U1, C1–C5, L1, R2, R3, D2, C6). It feeds J2's 5V pin from above, so no wide track crosses a socket row |
| under the terminals, right | INA226 group (U5, R11–R13, R19, C9, C10), RS-485 clamp/termination/bias (D3, R8, JP1, R6, R7), TP1–7 |
| **under the dev board** (between the rows, ~8.5 mm headroom, SMD only, signals only) | I²C and button pull-ups (middle), ENUM buffer and RS-485 transceiver by GPIO4–7 (right) |
| bottom edge (Drew's layout, 2026-11-28) | **J7 front-panel header** on the left of the bottom band; **J5 bench port** (vertical female socket) right of it under the J3 row, with its pin names above and **SW1 SETUP** below it at the bottom edge (so plugs and cables never cover the button); J1/J6/J4 are packed toward H2 with equal 1.2 mm gaps, which leaves the top-left for the board name; the status/power LEDs D4/D5 in the pocket above H3 |
| under the dev board | J8 (left) and J10 (right) expansion pads, mirrored; RS-485 and ENUM parts in the middle-right; R14/R15, R20–R28 (panel, LED, button series), fan parts Q2, D6, R25, R26 |
| top right | J9 fan header beside the test points |

Tallest parts: the dev board (~11 mm socket + board, ~15 mm to the top of its USB ports), J1 (~12 mm),
J4/J6, J5 (8.5 mm). Everything under the dev board is ≤ 2 mm (SOIC-8).

**The socket rows are a wall:** 22 pads at 2.54 with 0.84 mm between them, edge to edge of the board, on
both layers. Only tracks ≤ 0.4 mm (with 0.2 clearance) pass between two pads. Hence the buck in the top
band and the 0.4 mm +12V feed to the bench port (§12b).

## 8b. In the utility enclosure

The controller lives in a covered box under the bottom row (row 21), on a wooden back board, with the PSU,
the main fuse, the shunt, the Shelly and the mains inlet. The box is about the display's width (a row is
~350–400 mm including the rail tap), ~190 mm tall and 60–70 mm deep.

| Item | Where / how |
|---|---|
| PSU (LRS-600-12; take the case size from its datasheet) | top left, terminals facing right; leave ~50 mm in front of the terminals for crimp terminals and 12 AWG bends |
| Main fuse, then shunt | top right, beside the PSU terminals; then +12V up the right side into the rail |
| Controller | bottom right, upright: J1/J6/J4 on the top edge (J1 to the PSU's second +V/−V pair, J6 to the shunt, J4 up to the rail); antenna toward the right wall (keep 15–20 mm from the 12 V rail wires and any metal); USB ports on the left edge, into open space |
| 120 V side | bottom left: IEC inlet with fuse and switch in the bottom wall (slow-blow fuse sized from the LRS-600-12's rated AC input current, per its datasheet), a covered AC terminal block, the Shelly (switches the PSU only); PSU earth to the cord's ground |
| Front panel | right wall: OLED, three LEDs, NEXT / DO / RESET, panel-mount USB-C extension from the dev board's USB port |
| Optional always-on ESP | a 5 V USB charger, wired before the Shelly, into the dev board's UART port; D2 keeps it off the 12 V side |
| Cooling | vent slots, low on one side and high on the other; J9 is there if the box runs warm |

The board's port layout was chosen for this position; rotating the board 180° would put the antenna
against the PSU's metal case.

## 9. Draft BOM

| Ref | Part | LCSC | Tier |
|---|---|---|---|
| U1 | TPS54202DDCR | C191884 | Ext |
| U3 | GM3085E | C269864 | Ext |
| U4 | 74LVC1G125GW | C12519 | Ext |
| U5 | INA226AIDGSR | C49851 | Ext |
| L1 | FNR4030S100MT 10 µH | C167879 | Ext |
| F1 | BSMD1812-200-33V | C7433877 | Ext |
| DZ1 | MM1Z10 | C107591 | Ext |
| Q1 | AO3401A | C15127 | Basic |
| D1 | SMAJ15A | C19077535 | Preferred |
| D2, D6 | SS34 | C8678 | Basic |
| C12 | 75 pF C0G 0603 (buck feedforward) | C1681 | Ext |
| D3 | SM712 | C7420375 | Preferred |
| SW1 | TS-1187A-B-A-B | C318884 | Basic |
| J1 / J4 / J6 | screw terminals | C8465 / C2757925 / C466970 | Ext |
| J2, J3 | 1×22 female socket | C7499337 | Ext |
| J5 | 5-pin vertical female socket | C7499325 | Ext |
| R, C, LED | 0603 / 1206 passives | Basic | Basic |

13 Extended lines (~$3 each per order at JLC). Parts per assembled board ≈ $10–12 before the dev board.

## 10. Firmware follow-ups

Not this board's work, but needed to bring it up:

* `s3` env: the N16R8 needs 16 MB flash and octal PSRAM in `platformio.ini` (`board_build.arduino.memory_type = qio_opi`,
  `board_upload.flash_size = 16MB`, a two-slot OTA partition table for #13).
* `Pins`: status LED GPIO15, power LED is hardware; SETUP / panel NEXT GPIO16, panel DO GPIO18; I²C 8/9;
  INA226 alert 17; panel LED1 GPIO1, LED2 GPIO14 (LED3 is hardware, 12 V); fan PWM GPIO42.
* ENUM is unchanged (GPIO7, active high); the buffer is non-inverting.
* Front panel: the OLED page / DO-action menu in §7.4 (status, Wi-Fi, power, modules, flaps, test, identify,
  reset). LED brightness by PWM.
* Wi-Fi: with no saved network, start the setup hotspot. A saved network that can't be joined is retried
  and does not start it (the hotspot has no password); SW1 / NEXT held at power-up, or the panel's Wi-Fi
  page, starts it; held ~10 s while running, factory reset.
* 12 V off (Shelly or PSU switch) with the ESP kept alive by USB: the INA226 sees Vbus drop, the firmware stops
  bus traffic, holds ENUM low and reports "display off"; when 12 V returns it re-addresses and homes the modules.
* Fan: PWM on GPIO42 from a temperature reading (an I²C sensor on the panel wires), off when cool.

## 11. Lessons carried over from the module board

| Finding | What we do |
|---|---|
| SMD electrolytic → Standard PCBA only (+$25, forced panel) | ceramic-only buck design |
| Reverse-polarity FET drawn backwards in an earlier design | drain to fuse, source to load; noted on the schematic |
| JLC rotated connectors in the first placement preview | check every part in JLC's preview (`jlc_cpl.py` corrections) |
| Freerouting dropped power widths | net classes for 12 V / 5 V / 3V3, audit after any autoroute |
| ENUM couldn't start without a host pin | this board drives ENUM through a buffer |

## 12. Schematic (step 3)

`split-flap-controller-rail.kicad_sch`, generated by `scripts/gen_schematic.py` (pin positions read from
KiCad's own libraries, `scripts/symlib.py`). `python scripts/build.py` regenerates the project +
schematic, runs ERC (**0 errors, 0 warnings**, `fab/erc-report.txt`), exports
`split-flap-controller-rail-schematic.pdf` and writes every net to `fab/netlist.txt`.

Blocks A–H on one A3 sheet: 12 V input + protection, 5 V buck, dev board sockets, RS-485, trunk +
bench connectors, ENUM driver, 12 V monitor, status/button/front panel/expansion, plus four M3 mounting holes.

| Item | Choice |
|---|---|
| GM3085E symbol | project symbol `sfct:GM3085E` = KiCad's MAX3485 flattened (same pinout), as on the module board |
| Dev board | two `Conn_01x22` symbols with the DevKit's pin names as text beside each pin |
| JP1 | solder jumper, not in the BOM (copper only) |
| J8, J10 | DNP, bare pads under the dev board |
| Test points | TP1–TP7: +12V, +5V, +3V3, A, B, ENUM, GND |

## 12b. Layout (step 4)

**Board:** 57.5 × 66.2 mm, 2 layers, 1.6 mm, JLC standard rules (0.2 mm clearance, 0.3 mm vias, 0.3 mm
copper-to-edge). All parts on top. GND is routed as a net (0.3 mm) **and** poured on both layers, with a
fan-out via at every SMD GND pad and grid stitching: under the dev board the bottom layer is crowded with
signal tracks, and a pour-only ground left islands there (2026-11-28). Vias left in a pour hole are removed
and the pour refilled. Everything by Freerouting, ~76 vias.

| Net class | Width | Nets |
|---|---|---|
| Input | 1.0 | +12V_IN, +12V_FUSED (J1 → F1 → Q1). Freerouting necks +12V_FUSED to 0.6 for 1.9 mm between Q1's pins; `widths.py` allows that neck |
| Power | 0.6 | BUCK_SW, +5V_BUCK, +5V (top band only) |
| Feed | 0.4 | +12V after Q1: buck input, INA226 feed, fan and the bench port J5, which it reaches between socket pads. ~1.5 A comfortable: about 9 modules moving plus a brief jam (§2) |
| Fine | 0.2 | +3V3 and every INA226 net (VSSOP-10, 0.5 mm pitch: Freerouting can't enter it at 0.25) |
| Default | 0.25 | the rest |

* **J2, J3, J7** connect to the GND pours solidly (tracks between their pins starve thermal spokes).
* **U5** carries a 0.15 mm local clearance (its own pads are 0.15 apart). Its GND pin 2 ties to pin 1;
  pin 7 has a hand-placed via (`gen_board.py`).
* **R19** 10 Ω feeds INA226 Vbus from +12V so that net can be 0.2 mm (830 kΩ input: 0.001 % error).
* **Antenna:** no tracks or pour in x 53–57.5 between the rows; the module's antenna is past the right edge.

**Checks (2026-11-30, final layout):** ERC 0/0. DRC **0 errors, 0 unconnected, schematic parity clean**; 4 warnings,
all `lib_footprint_mismatch` on J1, J4, J6, J7 (their silk past the board edge was trimmed, as on the module board; J1 also has enlarged 1.5 mm drill holes).

**Pipeline:** `python scripts/build.py` (schematic + ERC), then `python scripts/route_all.py` (place →
GND fan-out → Freerouting → finish → prune → stitch/fill → silk → width audit → DRC → fab outputs →
review images), ~8 minutes. `--from <step>` resumes at a step. The finish pass runs only when the main pass
leaves something unrouted (it once imported a worse route over a complete one). `stitch.py --prune` keeps
T-junctions (an end landing on another segment's middle), which it used to delete. Freerouting ignores its pass limit while
anything is unrouted, so each try also has a 6-minute job timeout (`autoroute.py`).

**Fab package (`fab/`):** Gerbers + drill (zipped), JLC BOM (37 lines, all with LCSC numbers) and CPL (64
placed parts; DNP J8 and J10, solder jumper, test points and mounting holes excluded), STEP, layers PDF, iBOM,
renders and review images, ERC/DRC reports, `netlist.txt`. Nothing is hand-soldered.

## 13. Open questions

| # | Question | Blocks |
|---|---|---|
| 1 | ~~Row spacing~~ **measured 2026-11-28: 25.4 mm** (calipers; 11 holes on perfboard). Pin order and overall size confirmed from the seller's drawing | — |
| 2 | ~~Mounting~~ **decided 2026-11-23:** USB out the left edge; layout otherwise my choice (§8) | — |
| 3 | ~~INA226 + shunt terminal~~ **kept** for now (Drew 2026-11-23) | — |
| 4 | ~~Bench port~~ **kept** (Drew 2026-11-23) | — |
| 5 | ~~TPS54202 EN pin: confirm "float = enable"~~ confirmed in TI SLVSD26C | done |
| 6 | ~~Dev board LDO~~ a 1117 (AMS1117-3.3 class, ~1 A) per the seller's photo: fine for the ~0.5 A peak | — |
| 8 | **JLC rotations:** U3 and Q1 from the module board; J2, J3 (+90) from this board's first preview (2026-11-23). **Every part, J5 (now a vertical socket, +90) included, was checked in JLC's preview on 2026-11-30**; see `scripts/jlc_cpl.py` | done |
| 7 | Screw terminals J1/J4/J6: KiCad's Phoenix footprints stand in for the LCSC parts (same pitch). **J1's holes are 1.50 mm** per the current LCSC drawing for C8465 (Kangnex rev A, 2024-03-10; JLC's link still serves an older drawing that says 1.20); J4/J6 are 1.20 mm per the DB125 drawing. Wire entries checked facing the top edge in JLC's preview | done |
| 9 | **Bring-up checks** (2026-11-30 review): VBUS at the dev board's USB connectors with 12 V on and no cable (should read 0 V); 3V3 under Wi-Fi load with ~4.5 V into the clone's regulator; ENUM at the MCU pin with a full-row load; scope the ENUM level at the MCU pin for the 30-row case (not just 21) once the module R5 = 100 k is fitted; on a flaky bus check termination, wiring, ground offset and waveforms first (the receiver is true fail-safe, so the bias is not the first suspect); fan PWM on the chosen 2-wire fan; USB isolation check on both USB ports before connecting a computer while externally powered | board #1, 2026-12-10 ([BRINGUP-1](BRINGUP-1.md)): **USB back-feed passes on both ports** (−4.5 / 5.9 mV); 3V3 3.30 V with 4.91 V into the dev board; ENUM 3.30 V at the controller. Still open: ENUM at the MCU pin with a full row and the 30-row case, fan PWM |
