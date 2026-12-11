# Split-flap module board v0.3 — PY32F003 prototype

**Status (2026-11-28): steps 1–2 done, step 3 built** with the final J6/debug arrangement (below). **Ordered 2026-11-30** (10 boards, JLCPCB Economic PCBA, LeadFree HASL, top side); not yet received.
**Folder:** `pcb/module-board-py32/` while v0.3 is being proven; v0.2 stays untouched in
[`../../module-board/`](../../module-board/). If v0.3 works it moves into `pcb/module-board/` and is
released as `pcb/module-board/v0.3`; if not, this folder goes.

v0.3 is v0.2 with a cheaper MCU, kept as close to v0.2 as the MCU allows: same functions, same J6
pads (SWD + debug UART), same flashing method (SWD). Everything not listed here is unchanged from v0.2, and
[`../../module-board/design/DESIGN-1.md`](../../module-board/design/DESIGN-1.md) still describes it:
outline, connectors, power, protection, motor driver, sensors, bus and enumeration.

## Steps

| Step | What | Status |
|---|---|---|
| 1 | Schematic: MCU swap, Preferred diodes, R16 BOOT0 pull-down, R17 RO pull-up; ERC clean | **done 2026-11-23**, revised 2026-11-28 |
| 2 | Layout: v0.2 placement plus R16/R17; C5/C6/C7 and R2 moved to the PY32 pins; DRC clean | **done 2026-11-27**, re-routed 2026-11-28 |
| 2b | Motor-driver layout revision: R7 beside U4 pin 7, C10 beside pin 5 (open item 4) | **done 2026-11-30**, JLC preview checked 2026-11-30 |
| 3 | Fab package (single board + 2 × 2 panel), JLC quote, order 5–10 boards | **ordered 2026-11-30** (10 single boards); package rebuilt 2026-11-30 |
| 4 | Firmware port (`firmware/module-py32/`), programmer, bring-up as v0.2 | |

## Why

Cost per board. The MCU was ~46 % of v0.2's parts cost. JLC prices 2026-11-23:

| MCU | JLC stock | Price at 96+ |
|---|---|---|
| STM32G031F8P6 (v0.2) | 12 k (Aug) | ~$1.00 |
| **PY32F003F18P6TU** (v0.3, C5379864) | **11,803** | **$0.17** (48+: $0.21) |

Saving ~$0.80 per board, ~$65 on an 80-board order. Two protection diodes also move to JLC
Preferred parts, which carry no $3 extended-part fee on Economic PCBA ($6 per order):

| Ref | v0.2 | v0.3 |
|---|---|---|
| D1 | SMAJ18A `C908771` | SMAJ18A `C19077538` (same part, Preferred) |
| DZ1 | MM1Z10 10 V `C107591` | BZT52C10 10 V `C19077408` (Preferred, same SOD-123) |

Considered and not changed:

| Idea | Why not |
|---|---|
| DRV8870 → TMI8870 (`C2889167`, pin-compatible) | JLC prices 2026-11-28: TI DRV8870 $0.26 at 50+, $0.22 at 150+; TMI8870 $0.31 at 30+, $0.26 at 100+, and 1.1 k in stock against 16.9 k. No saving |
| SM712 TVS on A/B | GM3085E is rated ±15 kV ESD on the bus pins; an indoor bus needs no surge part ($0.07) |
| Ceramic bulk instead of C1 (no hand soldering) | loses the electrolytic's damping on hot-plug; HT7533 is rated to 30 V |
| Back-side LED (DESIGN-1 open item 12) | two-sided assembly |
| USB-serial flashing through the ROM bootloader (BOOT0 pads, bus on its UART) | built and then removed 2026-11-28: SWD does everything it does, and it cost J6's debug UART |

## MCU choice

Puya's PY32F0 parts come in several 20-pin pinouts, and **the digit after `F` selects the pinout**,
per family: PY32F003**F1**8P6 is pinout 1 of the F003, which is the same pin-for-pin as
PY32F030**F2**8P6, not PY32F030F18P6. The BOM must carry the exact order code.

| Candidate | Result |
|---|---|
| PY32F030F18P6TU | works (odd pinout, only 2 ADC pins), but 193 in stock at JLC |
| PY32F030F28P6TU | clean pinout, but 21 orderable at JLC |
| **PY32F003F18P6TU** | same clean pinout as the F030F28, 11.8 k in stock; 32 MHz rated (run at the 24 MHz HSI) |

PY32F003F18P6 (datasheet Rev 1.3, Table 1-1): Cortex-M0+, 32 MHz, 64 KB flash (128-byte pages, 4 KB
sectors), 8 KB RAM, TIM1 (advanced) + TIM3 + TIM14/16/17 (all 16-bit), 2 USARTs, 12-bit ADC (8
external channels on this pinout), DMA, 1.7–5.5 V, −40 to 85 °C.

## Pin map (PY32F003 datasheet Figure 3-3 / Table 3-2)

Second map (2026-11-27). The first one kept v0.2's signal-to-side habits and would not auto-route on
two layers: the motor PWM left from U2's top-right corner for U4 at the bottom right, and the bus left
from the right side for U3 at the top left, so Freerouting kept closing off GND pockets or dropping a
net (four attempts, 1–4 open each). Now each signal leaves the side of U2 that faces its part:

| Pin | Port | Net | Function |
|---|---|---|---|
| 1 / 2 | PA2 / PA3 | RS485_TX / RS485_RX | USART2, straight up to U3's DI/RO; R17 10 k pulls RX up |
| 3 | PA4 | RS485_DE | GPIO (the USART has no hardware DE); R2 100 k holds it low through reset |
| 4 | PA5 | ISEN_ADC | ADC_IN5 |
| 5 / 6 | PA6 / PA7 | ENC_A / ENC_B | TIM3_CH1 / CH2, encoder mode |
| 7 / 9 | VSS / VCC | GND / +3V3 | C5/C6 beside them |
| 8 | PA12 | HALL | GPIO + EXTI |
| 10 / 11 | PA13 / PA14 | SWDIO / SWCLK | SWD on J6 |
| 12 | PB5 | LED | GPIO |
| 13 | PB6 | MOT_IN1 | TIM1_CH3 PWM (set `BDTR.MOE`) |
| 14 | PB7 | DBG_RX | USART1_RX, J6 pad 7 |
| 15 | PF4 | BOOT0 | R16 10 k to GND: always boots the main flash |
| 16 | PF0 | MOT_IN2 | TIM14_CH1 PWM |
| 17 | PF1 | DBG_TX | USART1_TX, J6 pad 6 |
| 18 | PF2 | NRST | reset, C7 100 nF beside it, J6 pad 4. Keep it a reset pin (option byte) |
| 19 / 20 | PA0 / PA1 | ENUM_IN / ENUM_OUT | GPIO, toward R4/R5 (top right) |

* **J6 is as on v0.2:** pads 2–4 SWD, pads 6/7 the second UART (debug console, or the ESP32 side
  when a spare board acts as an RS-485 bridge). Only the MCU pins behind the pads changed.
* **R17 (10 k) pulls RX up.** DE and /RE are tied, so U3's RO lets go while this node transmits;
  R17 holds the line idle then, and before the firmware has enabled PA3's internal pull-up.
* **Motor PWM on two timers** (TIM1_CH3 + TIM14_CH1): each runs at 20 kHz; one input is held high
  while the other PWMs, as in v0.2's slow-decay drive.
* **No spare pins.** The board revision (DESIGN-1 open item 15) goes in software: it is compiled into
  the bus bootloader (`boot-v03`, revision 3), which is itself flashed once over SWD per board, so no
  separate revision page or provisioning step is needed (decided 2026-12-10; was a revision word in a
  reserved flash page). A later PY32 board revision gets its own bootloader build. A v0.2 (STM32) and a
  v0.3 (PY32) module also report different chip IDs (0x466 and 0x1000).

## Programming

* **SWD** (J6 pads 1–5, wired as for v0.2): needs a CMSIS-DAP probe (WCH-LinkE in ARM/DAP mode, or
  a DAPLink) with pyOCD + Puya's device pack. The ST-Link V2 clone used for v0.2 is not supported by
  Puya's tools (`tinyocd` claims ST-Link support for PY32F0; untested). A WCH-LinkE also has a
  USB-serial port for J6 pads 6/7.
* Updates in the field go over the bus (the planned bus bootloader), as for v0.2.
* Never reassign both the SWD pins and NRST in firmware: the chip can't be recovered then.

## Firmware differences from v0.2 (step 4)

* 16-bit encoder counter: extend to 32 bits in software (signed deltas each loop; the hall ISR
  captures the extended count).
* RS-485 DE by GPIO (PA4): raise before the first byte, drop after transmit-complete.
* Motor: TIM1_CH3 (PB6) and TIM14_CH1 (PF0) instead of one timer's two channels.
* Debug/bridge UART is USART1 on PF1/PB7 (v0.2: USART2 on PA2/PA3).
* Clock: 24 MHz HSI (±2 % over 0–85 °C; fine for 250 kbaud against the host's crystal).
* Flash writes (bootloader): load the erase/program timings for the clock in use from the factory
  area at 0x1FFF0F00 first (reference manual §4.8), as Puya's HAL does.
* Motor outputs: drive both low at start-up, before enabling the timers; TIM1 needs its main-output
  enable (BDTR.MOE) set before PB6 produces PWM.
* Safety: brownout reset on, and a watchdog that stops the motor if the main loop hangs (a stalled
  motor must not stay driven).
* Module identity: read the chip's 96-bit UID (STM32 UID address is different) and re-do any
  address-keyed storage in the PY32's flash.
* No Arduino core: Puya's LL/CMSIS with GCC. `shared/sfbus.h` and `motion.h` carry over.

## Revision 2026-11-30: layout changes before the first order

The first v0.3 fab package (2026-11-28/29) was revised before ordering. Copper DRC clean; the JLC
placement preview was re-checked the same day. Reasons below; script: `scripts/apply_reroute.py`.

| Change | Why | Result |
|---|---|---|
| **R7** (0.33 ohm shunt) moved beside U4 pin 7 | The autorouter had taken U4 ISEN to R7 about 21 mm round the board on B.Cu (v0.1/v0.2: about 11 mm). That copper is in series with the 330 mohm shunt (about 17 mohm at 1 oz, plus two vias), so the real current limit read low, and a long route in the motor-current path picks up switching noise | Motor-current path about 3 mm. R8's sense tap keeps the old route (no current in it) |
| **C10** (100 nF VM bypass) moved beside U4 pin 5 | Both VM capacitors reached U4 through one shared connection with two vias, which adds inductance in front of the bypass | C10 joins the VM stub directly, no vias. C2 keeps its old connection |
| **Silkscreen references** re-placed (`scripts/silk.py`) | Labels were scattered, some stacked or misleading (C6/R9, R17/R2, C1 inside its own outline, hidden once fitted) | Centred above each part, below when above is taken, beside upright parts; none hidden. C1, U1, U4, D1, R1, J1, J2 pinned. Text may sit over tented vias and in courtyard margins, never on pads |
| **J5 JLC rotation** +90 to +270 (`scripts/jlc_cpl.py`) | +90 puts J5's open slot at the bottom edge, 180 degrees from the footprint and from the built v0.1 boards; JLC's engineers had corrected the v0.1 order, so the error never reached hardware | Slot faces the board interior; checked in the preview |
| `fab/README.md` | Still said U2's rotation was unverified | Says it was checked 2026-11-29 |
| **R5** (ENUM_IN pull-down) 10 k to **100 k** (value only; same 0603, same Basic 100 k part as R1/R2, no board change, no new BOM line) | ENUM_IN reaches the MCU pin through R4 (1 k) with R5 pulling the pin down, so the pin sees only 10/11 of the driven level, and a module's input loads the wire with 11 k. Chained module to module (about 30 Ω pin drive + R6 1 k + R4 1 k) the pin gets about 2.74 V against the 0.7 × VCC = 2.31 V input-high threshold. The controller drives one module per row in parallel (about 520 Ω at 21 rows, about 6 mA), where the buffer's guaranteed high level leaves the pin around 2.1-2.2 V in the worst case | With 100 k the chained level is about 3.23 V and the controller's load is under 1 mA at 21 rows. An open input still reads low (leakage across 100 k is about 0.1 V). v0.1/v0.2 modules with 10 k still work on the same wire |

### Considered and left as is

| Item | Why |
|---|---|
| C9 (ADC filter) next to the MCU | R8/C9 are about 30 mm from the ADC pin. The MCU's left side is full of signal routing; moving C9 means re-routing it, for little gain. v0.1 works with the same arrangement |
| Uniform 0.3 mm bus A/B width | Tried: fails clearance at U3 pad 8 and the +3V3 via. Irrelevant at 250 kbps over a few centimetres |
| Second VM capacitor 1-4.7 uF | Optional; C1 (100 uF) is already on the rail |
| R16 (BOOT0 pull-down) | The chip also pulls BOOT0 down internally; the resistor stays as insurance |
| Clamp on the hall input | Only matters if 12 V reaches HALL_RAW by a wiring fault; sensors are wired one way. Add in a later revision if the fault must be survived |
| Lower stand-off TVS than SMAJ18A | It clamps at 29.2 V, above a bare sensor's 28 V maximum. Connection transients on v0.1 boards have caused no damage in bench use, so the risk is low; scope the supply at connection on the final setup to close it |
| U1 (HT7533, SOT-89) heat | The 60 mA budget drops 8.7 V, about 0.52 W, with almost no margin on paper; measured current is far lower. Measure temperature on the first boards |

## Open items

| # | Item |
|---|---|
| 1 | ~~JLC placement preview: U2's rotation for the Puya model~~ **checked 2026-11-29** (JLC upload of this fab package): all 24 BOM lines matched; U1–U4, Q1, D1, DZ1 and the connectors sit correctly with the existing `jlc_cpl.py` corrections, none added |
| 2 | Programmer: buy a WCH-LinkE or DAPLink before boards arrive |
| 3 | The routing script now retries until DRC shows nothing unconnected, and scores Freerouting tries by importing them (its own count was logged before routing ended). v0.2's `scripts/autoroute.py` has the old scoring |
| 3a | Silkscreen references re-placed 2026-11-30 (`scripts/silk.py`): centred above each part, below when above is taken, beside upright parts; none hidden |
| 4 | Motor-driver layout revised 2026-11-30 (`scripts/apply_reroute.py`, applied to the routed board; `gen_board.py` carries the new positions). **R7** moved beside U4 pin 7: the current-sense path U4 ISEN to R7 is about 3 mm instead of 21 mm, R8's sense tap stays on the old route. **C10** moved beside U4 pin 5 on the +12V stub, so the VM bypass has no vias. C9 stays where it was (the MCU's left side has no room). Copper DRC clean. R7 and C10 checked in JLC's placement preview 2026-11-30 (BOM unchanged, all 24 lines matched) |
| 5 | Left as is on purpose. **C9** (ADC filter) stays beside R8, about 30 mm from the ADC pin; moving it means re-routing the MCU's crowded left side, and v0.1 works with the same arrangement. **Bus A/B** stay mixed 0.25/0.30 mm: a uniform 0.3 mm fails clearance at U3 pad 8 and the +3V3 via, and the width is irrelevant at 250 kbps. **R16** stays (the chip's BOOT0 pull-down is also internal; the resistor is insurance) |
| 6 | Not designed in: a clamp on the hall input. A wiring fault that puts 12 V on HALL_RAW is limited only by R14, and the PY32's absolute maximum on a pin is VCC + 0.3 V. Sensors are wired one way, so v0.3 relies on that. Add a clamp in a later revision if the fault must be survived |
| 7 | To measure on the first boards: U1's temperature and 3.3 V under sustained bus traffic and in a warm enclosure (the 60 mA budget drops 8.7 V, 0.52 W, in a SOT-89); +12V_LOCAL on a scope at connection, motor start and stop (SMAJ18A clamps at 29.2 V, above the 28 V absolute maximum of a bare A3144-family sensor). Connection transients on v0.1 boards, with the same protection and sensors, have caused no damage in bench use, which makes this low risk; one scope capture at connection on the final supply and cabling would close it |
| 8 | Before first power: J3 with the new ZH cable (meter 3V3 against GND with no motor attached, check continuity end to end and that reversing the cable does not swap the encoder supplies); the reverse-polarity test (1 kΩ in series, meter on the output) on one board; and **before plugging in a hall cable, check J5's slot faces the board interior, as on a v0.1 board** (a J5 rotated 180° still takes the keyed plug but puts the red +12 V wire on the HALL pad). After ordering, compare JLC's "Corrected Part Placement" panel with the preview, J5 first. v0.1 has only had J3 and J4 continuity-checked, never the motor through the cable |
| 9 | Order-time: re-check stock (D2 `C2286` in particular); JP1 header is DNP and not in the BOM, so fit it, with a shunt, on the one module at the far end of the trunk (120 Ω at the host and at that end only, as in DESIGN-1; not one per row) from stock; look at U2/U3 under a magnifier after assembly |
| 10 | JLC rotation for J5 corrected 2026-11-30: +90 → **+270** (`scripts/jlc_cpl.py`). At +90 the v0.3 preview showed the housing's open slot at the bottom edge, 180° from the footprint and from the v0.1 boards. The v0.1 order (2026-10-19) was uploaded with +90 and JLC's own "Corrected Part Placement" rotated J5; all ten v0.1 boards have the slot up. At +270 the preview (2026-11-30) shows the slot toward the board interior, so +270 is the value to upload |



## Next steps

1. ~~Order 10 single boards~~ **done 2026-11-30** (JLCPCB, LeadFree HASL, Economic PCBA, top side, `fab/`'s
   `split-flap-module-board-v0.3-*` files, no panel). Still to order: C1 from LCSC (hand-soldered), and the
   JP1 header and shunt for the one far-end trunk module.
2. Get a CMSIS-DAP probe (WCH-LinkE in ARM/DAP mode, or a DAPLink).
3. Port the firmware to `firmware/module-py32/` (see "Firmware differences from v0.2" above).
4. Bring-up as v0.2 (DESIGN-1 §14): power, SWD, LED/hall/encoder, motor, ISEN, RS-485, ENUM.
5. If it works: move this folder into `pcb/module-board/`, write RELEASE-NOTES for 0.3, update the v0.3
   entry in `pcb/module-board/README.md` → Revisions, release `pcb/module-board/v0.3`.
