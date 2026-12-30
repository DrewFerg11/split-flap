# Split-flap controller-mini v0.1 — Design document

**Ordered 2026-12-23 (5 boards, 2 assembled), not brought up yet; how it was ordered is in §8.**

**Status (2026-12-20): eight review rounds applied (§13): four layers (solid GND and +3V3 planes), the USB ESD array
at the connector, round 6's assembly fixes (no via in or against a pad, thermal reliefs, J2's slots, the stackup in
the files).** DRC clean (0 / 0 / parity 0), fab outputs in `fab/`.
Board 57 × 37 mm with rail grooves and an antenna guard; the module switch is an eFuse (§5.3). The plan and the reasons for a
third board are in [`../../CONTROLLER-LINEUP.md`](../../CONTROLLER-LINEUP.md) (§7 is this board's brief). Ordered
together with controller-direct; each board still runs its own bring-up (§11) before any shared bench work. What the
reviews settled is in §13, the v0.2 list in §14.

## 1. What this board is

The cheapest and smallest controller: **up to 12 modules on one chain**, in any arrangement (one row, ten stacked
single-module rows, anything: every module passes 12 V, GND, A, B and ENUM through its own chain connectors, and the
firmware maps chain positions to the display's cells, §10). **The chain is series: a break anywhere blanks every
module after it**, where direct's separate row outputs limit a break to one row. Module power runs through the board from one 12 V adapter, sized for ~1 A: no INA226,
shunt or input fuse; the output switch is a **TPS259474L eFuse** (soft start, 3 A circuit breaker, fast short trip,
reverse blocking, a current-monitor output). The ESP32-S3 module is soldered to the board by JLC, with its own USB-C port. Same bus,
ENUM scheme, 5-pin order and firmware image as the other two boards.

| | |
|---|---|
| Modules | ≤ 12, one output, daisy-chained module to module |
| Input | 12 V, 5.5 × 2.1 mm jack, centre positive; rated with a **12 V 3 A** adapter (§5.1) |
| MCU | **ESP32-S3-WROOM-1-N16R8** `C2913202`, soldered, JLC-placed; the same `controller` firmware env |
| USB | one USB-C on the board for the computer (flash, console, logs), native USB, no UART bridge; **needs 12 V in** |
| Mounting | no holes: slides into rails in the end cap, one M3 screw through an edge notch (as the module board) |
| Size | **57 × 37 mm** as laid out (§9) |
| Adapter tested | **Mean Well GST36B12-P1J** (12 V 3 A, 5.5 × 2.1 mm): the fault tests (§11.4) run on it, and the README names it |
| Assembly | v0.1 as ordered: JLC places all but the ESP32 module and the terminal; or fully assembled (§8) |

## 2. Decisions

| Decision | Source | Effect |
|---|---|---|
| WROOM-1-N16R8 soldered (not a dev board, not a XIAO) | lineup review 2026-12-16 | smallest; the XIAO's 5 V pin is its USB VBUS (jumper rule); WROOM-1U is the fallback if Wi-Fi in the cap is poor |
| **Small and simple first**: nothing beyond the lineup brief | Drew, 2026-12-17 | no INA226 and no TRIP_SENSE; the eFuse (§5.3) later brought a latch-off breaker and a current reading (IMON) with it |
| **One output terminal**, all modules on one chain | Drew, 2026-12-18 | one 5-way screw terminal and one polyfuse; one straight RS-485 chain (no branches); a jumper lead between rows instead of a lead back to the board |
| **3 A polyfuse** on the output | Drew, 2026-12-18 | §7 |
| **No mounting holes**: rails + one edge-notch screw, at the end away from the antenna | Drew, 2026-12-18 | saves the four corner keep-outs; no metal near the antenna (§9) |
| **One USB-C (computer) + the barrel jack (12 V)**, usable together | Drew, 2026-12-17 | USB never powers the board: flashing needs the adapter in (§5.5) |
| **The builder solders the ESP32 module and the terminal**, JLC the rest (it was JLC for everything until the quote) | Drew, 2026-12-23 | §8 |
| **Output switch = TPS259474L eFuse** (replaces the discrete P-FET switch, its turn-off stage and the reverse-polarity FET) | 2026-12-18, from the ngspice results (§5.3) | a discrete SOT-23/SO-8 switch can't survive enabling into a short; the eFuse also gives a current reading |
| **BOOT and RESET buttons**; EN and GND test pads | Drew, 2026-12-17 (BOOT only); RESET added 2026-12-18 with the larger outline | BOOT rescue = hold BOOT, tap RESET. One opening in the cap reaches both |
| Same GPIOs as controller-direct where the function exists | proposed | one firmware pin map with a few profile differences (§10) |

## 3. Pin map (WROOM-1)

| GPIO | Net | Notes (as on controller-direct unless stated) |
|---|---|---|
| 4 | RS485_DE | DE + /RE, 100 k pull-down |
| 5 | RS485_RX | UART1 RX, RO 10 k pull-up |
| 6 | RS485_TX | UART1 TX |
| 7 | ENUM_GPIO | 1 k series + BAT54S clamp to ENUM, 100 k pull-down |
| 15 | LED_STATUS | 1 k + LED to GND, active high |
| 3 | BOARD_ID | **4.7 k / 4.7 k divider from 3V3**: reads 1.34–1.61 V for any internal pull-down from 10 k to 100 k (typ. ~1.57 V), inside the lineup's mini band (1.2–1.8 V). Read only on the ADC (mid-rail is undefined as a digital input); log the band at boot |
| 2 | MOD_EN | the eFuse's EN/UVLO, driven directly (3.3 V; EN rises at 1.20 V); 100 k pull-down holds the output off through boot. Output only |
| 1 | MOD_SENSE | ADC (6 dB): **+12V_OUT** (after the polyfuse) × 47 k / (470 k + 47 k), 100 nF |
| 8 | IMON | ADC (0 dB): the eFuse's ILM pin through 10 k: **0.2 V per amp** (1.1 k × 182 µA/A typ; TI's limits 165–200 µA/A = −9 / +10 %, calibrate on the bench); 0.6 V at the 3 A limit. A plain ADC input: never a pull or an output (the ILM bias sets the current limit). **C21 1 nF** at the pin (with R5's 10 k: ~16 kHz) filters the long IMON run |
| 10 | VIN_SENSE | ADC (**11 dB**: linear to ~34 V at the input, so a wrong 15–19 V adapter reads as such): +12V_BUCK (after D2) × 47 k / (470 k + 47 k), 100 nF |
| 11 | MINI_ID | **10 k pull-up to 3V3, mini only.** Read only when GPIO3 is in the mini band, with the internal pull-down on: mini is accepted only if it still reads high (positive check; direct leaves GPIO11 open, rail's expansion use of it is never read) |
| 0 | BOOT | SMT button to GND, **10 k pull-up to 3V3** (R14, the strap). Long press after start-up = setup button, as on direct |
| EN | RESET | 10 k pull-up + 1 µF to GND (Espressif's power-up delay); **RESET button (SW2)** to GND; EN and GND test pads |
| 19, 20 | USB D−, D+ | 22 Ω series each, close to the module, then the ESD array, to the USB-C (both orientations' pads joined) |
| 43, 44 | UART0 TX/RX | test pads (ROM log, last-resort recovery), beside the EN/GND pads |

All four ADC inputs (GPIO1, 3, 8, 10) are on **ADC1**, which Wi-Fi doesn't block: keep them there. Unused:
GPIO9 (I²C), GPIO12–14, 16–18, 21, 38–42, 47, 48, the octal-PSRAM pins 35–37, the straps 45/46 (left
open: their defaults are what the module needs).

## 4. Bus and ENUM

As controller-direct §4: GM3085E `C269864`, 120 Ω termination on the board (solder jumper, bridged as shipped),
390 Ω / 390 Ω bias, no termination on any module, no SM712 (all wiring inside one case), ENUM through 1 k with a BAT54S
clamp. One output means one straight daisy chain, the ideal RS-485 topology. v0.3+ module first in the chain. For a long chain (stacked rows with jumper leads), the last module's JP1
(120 Ω) can be closed as a second termination: the idle differential drops from ~0.44 V to ~0.24 V, still valid;
bring-up records the chain length and termination actually tested. The
harness must be **keyed at the module end**: a reversed 5-pin lead puts 12 V on ENUM.

## 5. Power

### 5.1 Budget

From `pcb/module-board/design/current-measurements.md` (33 mm modules): 45 mA moving, 89 mA at full duty, 1.0 A stalled.
A 200 mm module counts ~1.5 (130 mA at full duty).

| Case | 12 V current |
|---|---|
| 12 modules moving | ~0.55 A |
| 12 at full duty | ~1.07 A |
| 11 at full duty + one stall, + the board (~0.2 A peak) | **~2.2 A** |
| two stalls + 10 at full duty + the board | ~3.1 A: over the adapter; rare, and the adapter's limit handles it |
| 12 unramped starts at once (screening estimate) | ~5.3 A: **prevented by the firmware's start stagger** (§10) |

→ a 12 V **3 A** adapter; the eFuse's breaker trips at 3.0 A (±10 %) after ~4 ms (§5.3). With a 2 A adapter the ~2.2 A case rides on the adapter's own current limit; the README says so.

### 5.2 Input

Jack (pin 3, the switch contact, to GND, as on direct) → **+12V_IN** → **SMAJ15CA** `C19077536` (bidirectional, so a
reversed adapter can't drive it) → **C1** 10 µF 50 V 1206 → the eFuse (§5.3) and, through **D2 SS14** `C2480`, the buck
(+12V_BUCK). No reverse-polarity FET: the eFuse withstands −15 V on its input and blocks it on the module path; D2 blocks
it on the buck (~0.4 V drop at the ESP's ~0.2 A, ~0.08 W). No input fuse (lineup).

### 5.3 Module power switch: TPS259474L eFuse (U1)

**Why an eFuse.** The discrete switch of review rounds 1–2 was simulated in ngspice (`../sim/`, KiCad's ngspice driven
from Python; VDMOS fitted to the AO3401A / AO4407A datasheets):

| Case | AO3401A (SOT-23) | AO4407A (SO-8) |
|---|---|---|
| plug-in at 13.2 V, ESP in reset | rail 2 mV, gate kick −0.34 V: OK | same |
| ramp into 12 modules (330 k gate resistors) | peak 3.1 W (4.5 W at 13.2 V, +20 % C) over ~40 ms: ~1× the SOA, fails the 1.5× target | — |
| ramp (680 k) | 1.8 W / 2.5 W over ~75 ms | 1.65 W / 2.4 W over ~80 ms: OK |
| turn-off with the fast stage | 0.03 ms | 0.03 ms |
| **enable into a short at the terminal** (adapter limiting at 4.5 A) | **~50 W, ~2.6 J** before the input even sags below 10.5 V (+162 ms) | **~50 W, ~1.9 J** (+193 ms) |

Neither FET survives enabling into a short, and nothing on the board can see it sooner: with no current sense, a
short looks exactly like the normal turn-on delay for the first ~150 ms. controller-direct avoids this with its INA226
latch and a DPAK. An eFuse does it in one 2 × 2 mm part, and replaces the switch FET, its driver, the turn-off stage,
the reverse-polarity FET, both gate clamps and about ten passives. controller-direct rejected eFuses because one can't
start 48 modules within its thermal limit; 12 modules (~1.2 mF) are well inside it.

**TPS259474L** (`C2864845`, VQFN-HR 2 × 2 mm, 2.7–23 V, 28 mΩ, 5.5 A; circuit-breaker response, **latch-off**,
adjustable OVLO, PG/PGTH):

| Function | Part | Value | Result |
|---|---|---|---|
| Enable | EN/UVLO ← GPIO2 (MOD_EN), R3 100 k to GND | 1.20 V rising | off through boot, reset and with the ESP unpowered |
| Current limit | R4 on ILM: R_ILM = 3334 / I_LIM | **1.1 k** 1 % (`C22764`) | **3.0 A ±10 %**; over it for the blanking time → the breaker opens and **stays off** (latch-off) until EN is toggled |
| Blanking | C4 on ITIMER: t = 1.51 V × C / 1.8 µA | **4.7 nF** ±10 % (`C53987`) | **3.9 ms typ, 2.2–7.5 ms** over TI's timer limits and C4's tolerance (before bias and temperature): motor-start spikes pass |
| Short while running | internal | 2 × I_LIM = 6 A | fast trip (**500 ns typ** above 3 × I_LIM), then the current limit for up to the blanking time, then latch-off (TI Table 7-3) |
| Enabled into a short | internal | — | during start-up the current limit acts **without** the blanking timer (TI §7.3.5): a current-limited start until **thermal shutdown**, then latched off. A different trace from the running short (§11.4) |
| Soft start | C3 on DVDT: C (pF) = 2000 / SR (V/ms) | **10 nF** (`C57112`) | **~0.2 V/ms**: ~60 ms to 12 V, ~0.3 A inrush into ~1.45 mF (the dVdt current's tolerance, 0.8–3.8 µA, spreads it ×2) |
| Overvoltage lockout | R1 / R2 on OVLO: 1.2 V × (R1 + R2) / R2 | **470 k / 39 k** | the output turns off above **~15.7 V** (a 19 V laptop adapter can't reach the modules); R1 ≥ 350 k as TI requires for a reversed input |
| Current monitor | ILM → R5 10 k → GPIO8 | 0.2 V/A | −9 / +10 % (G_IMON 165–200 µA/A); the ILM pin wants < 50 pF and no noise, hence the series resistor: R5 sits under C3, ~2 mm from R4, inside the eFuse's quiet GND island, so ILM is 4.3 mm of top-layer copper with no vias (a locked track under pin 8's GND via); IMON takes the long run |
| Local decoupling | C19 on IN, C20 on OUT | 100 nF; **2.2 µF 50 V X5R 0805** (`C377773`, Basic) | at the bars (TI 8.4.1): C20 keeps more than TI's 1 µF at 12 V bias, where a 1 µF 0603 keeps ~0.6 µF; C1/C5 (10 µF) are the bulk |
| Reverse current | internal | ideal-diode blocking | +12V_MOD can't feed back into +12V_IN (no body-diode path, unlike a discrete P-FET) |
| PG | PG open, PGTH to GND | — | unused |
| Local bulk / discharge | C5 10 µF 50 V 1206, R6 **2.2 k 0805** (`C17520`, 125 mW) | 65 mW at 12 V | 1.2–1.45 mF falls 12 → 2 V in **4.7–5.7 s**: the power-cycle time |

Nets: **+12V_MOD** = the eFuse's OUT; **+12V_OUT** = after the polyfuse, at the terminal; MOD_SENSE reads +12V_OUT.
Layout: IN and OUT are 0.3 × 2.4 mm bars with neighbours 0.2 mm away, so each leaves through a locked 0.3 mm neck at its
free end and widens to 1.0 mm once clear of the package (IN from the left, OUT to the right: the trunks never cross).
Dissipation at 2.2 A: ~0.14–0.22 W (28–45 mΩ); TI's thermal pad-less package spreads through the pins.
**U1's solder mask is 1:1 with the copper** (TI's NSMD window is 0 to +0.05 mm): 0.20 mm mask dams between all its
pads, still 0.10 mm (JLC's 1 oz minimum pad spacing) if JLC's CAM adds 0.05 mm a side; the paste stays inside every
opening (82 % on the bars, 93 % on the other pads). The order notes are in §8.

### 5.4 3.3 V

**TPS54202** buck (direct's part), 12 V → 3.3 V, with TI's 3.3 V values from the datasheet's Table 7-2:
L **10 µH** (direct's FNR4030S `C167879`), **2 × 22 µF** out: direct's Samsung **CL31A226KAHNNNE** `C12891` (25 V
1206; its DC-bias curve keeps roughly three-quarters at 3.3 V, ~33 µF together, plus the WROOM's 22 µF: above the
~30 µF TI's 40 kHz rule needs),
R_upper **100 k**, R_lower **22 k** (`C31850`; 3.305 V with the 0.596 V reference; 3.17–3.44 V over resistor and
reference tolerance), Cff **56 pF** C0G (`C39148`), **fixed for the first article**: a 47–68 pF substitute only after the load-step, Wi-Fi
and row-switching scope checks (§11.1). Plus 22 µF + 100 nF at the
module's 3V3 pin (Espressif). A linear regulator is not an option: ~4 W at the WROOM's Wi-Fi peaks.
Keep the inductor and the switch node ≥ 10 mm from the antenna.

### 5.5 USB and 12 V

**Invariant: VBUS touches nothing except its own TVS.** No power path, no rail-referenced clamp, no divider.

* **VBUS:** a unidirectional TVS to GND with **breakdown ≥ 6 V** (SMF5.0A / PESD5V0S1BA class; USB-C VBUS may sit at
  up to 5.5 V), hot-plug insurance only; the fee-free listing at quote.
* **D+ / D−:** 22 Ω series each at the module, then an **SRV05-4** `C7420376` array **right under the connector's
  data pins**, both lines passing through their clamp pins on the way to the module (so an ESD strike is clamped
  before it travels along the board), its rail pin on **3V3** (the rail pin
  must never see VBUS: through a steering diode it would pump 3V3 to ~4.3 V, past the WROOM's 3.6 V limit); **100 nF
  at the array's rail pin**. The pair runs over the unbroken In1.Cu ground plane (§9).
* **CC1 / CC2:** 5.1 k to GND each (a sink).
* **Connector:** HRO **TYPE-C-31-M-12** `C165948`, 16-pin; shell to GND. The footprint is KiCad's, with the two
  front shell slots widened to HRO's 0.6 × 1.4 mm (KiCad's: 1.2); the rear slots and the pegs match the drawing.
  HRO's recommended layout puts the board edge ~1.3 mm nearer the pins than here (the shell would stand proud of the
  edge); as laid out the shell front sits ~0.35 mm inside the edge. The cap's USB opening follows the board; confirm
  plug seating at the fit check.
* **Flashing needs 12 V in.** Running from USB alone was dropped: the TPS54202 needs 4.5 V minimum, and USB through a
  diode gives ~4.3–4.7 V. Silk beside the port: **"12 V REQUIRED FOR USB"**.
* **Accepted for v0.1 (a prototype compromise):** two data-line paths remain. With 12 V on and the cable to a
  computer that is switched off, the ESP's D+ pull-up can push ~1–2 mA into that computer's port; with the board off
  and a live host driving D+/D−, a little current can reach the unpowered 3V3 through the array's steering diodes.
  Both are tested (§11.2). A VBUS-controlled USB switch with powered-off isolation is the fix if a later version
  needs it.

## 6. Monitoring

MOD_SENSE (+12V_OUT), VIN_SENSE (+12V_BUCK) and **IMON** (the eFuse's current monitor, 0.2 V/A, GPIO8). The firmware:

* refuses to enable the output below ~10.5 V on VIN_SENSE (a weak or wrong adapter);
* switches the output off and reports when MOD_SENSE sags **at any time the output is on** (after a start-up settle
  window), or collapses apart from VIN_SENSE. The difference is for **gross collapse only** (a tripped polyfuse, a
  short): resistor tolerance alone puts ~0.4 V of channel-to-channel error on it, and the 4.3 ms filters hide short
  pulses. Bounded retries with a back-off;
* waits for the rail to discharge (MOD_SENSE below ~2 V) before re-enabling after a power-cycle.

## 7. Output and short circuits

One **DORABO DB125-2.54-5P** `C918123` (direct's part), pin order 1 +12V · 2 GND · 3 A · 4 B · 5 ENUM, behind one
**BSMD1812-300-24V** `C7500481` polyfuse (3 A hold / 6 A trip at 25 °C, ~2.0 A held at 60 °C: direct's row fuse).

**What limits a short:** the eFuse. Above 6 A it trips in 500 ns and then holds the current at its limit for up to the
blanking time (a few ms of limited current on the scope, not a fault); between 3.0 A and 6 A it opens after the
2.2–7.5 ms blanking time; enabled into a short, it limits without the timer until thermal shutdown (§5.3). Either way
it stays off until the firmware toggles EN (latch-off), so retries are the firmware's choice
(bounded, with a back-off, §10). The polyfuse is a second layer for the wiring; on the 3 A adapter it never reaches
its 6 A trip. A short **before** the eFuse (TVS, buck, jack wiring) is limited by the adapter alone. Bring-up checks a
short at the terminal and at the far end of the chain, at enable and while running (§11).

## 8. Ordering and assembly

Two ways to order the mini. The boards and Gerbers are the same; only the parts lists differ.

| | **As ordered 2026-12-23** | **Fully assembled** |
|---|---|---|
| Parts list and placement | `fab/*-bom-jlc.csv`, `*-cpl-jlc.csv` | `fab/*-bom-jlc-full.csv`, `*-cpl-jlc-full.csv` |
| JLC fits | 64 parts, the jack included | all 66 |
| You solder | U3 (ESP32 module) and J3 (terminal): `*-hand-solder.csv` | nothing |
| JLC service | Economic | **Standard**: JLC lists the module (`C2913202`) as Standard-only |
| X-ray | not ordered | required for U3; ask for U1 too |
| 5 boards, 2 assembled, before shipping, duty and tax | $57.26 | $139.67 (quoted the same day, not ordered) |

Most of the difference is Standard's fixed setup and feeder fees, so it shrinks per board on a larger order. Quote both.

**For both** (U1, §5.3):

* `fab/*-gerbers.zip`: **4 layers, 1.6 mm, JLC's standard stackup (JLC04161H-7628), 1 oz outer / 0.5 oz inner, green mask**,
  stated on the order (the 0.10 mm dam rule is JLC's figure for 1 oz green outer copper). Vias plugged. Lead-free HASL was
  used; ENIG is flatter for U1's 0.45 mm pitch and cost about $12 more. Assembly on the top side.
* **PCB Remark:** "U1 (TPS259474L, VQFN-HR 0.45 mm pitch): solder mask openings are drawn 1:1 with the copper by
  design. Please do not enlarge or modify the mask on U1; keep the 0.20 mm mask dams between all U1 pads, in
  particular between the two long IN/OUT pads. Paste apertures for U1 are intentionally reduced (82 % / 93 %); use as
  drawn." (The four L-shaped corner pads are 90 %.)
* **Confirm Production File: Yes**, and check U1's mask dams and paste in JLC's processed Gerbers. JLC goes ahead by
  itself about 48 hours after posting the file.
* **Check the placement preview** (§15, item 1). JLC may also ask by e-mail about U1: pin 1 is top right, beside the "U1" text.
* **Check every board for an IN–OUT short at U1 before first power** (§11.1), X-rayed or not.

**For a fully assembled order**, also:

1. Upload the two `-full` files instead, and choose Standard PCBA when JLC asks.
2. Check that U3 and J3 are in stock and selected, 39 lines in all.
3. In the preview, check that U3 sits on its pads with the antenna to the left, and that J3's wire openings face the
   board's outer edge. Both positions were checked in the preview on 2026-12-23, but no board has been built this way.

**For the order as made**, solder U3 first, then J3: the terminal is in the way of the module's pads. Part numbers for both,
LCSC and DigiKey: [README, Ordering](../README.md#ordering). J3's wire openings
face the board's outer edge.

JLC's production file for this order was compared with ours and approved: U1's mask openings, 0.20 mm dams and paste are as
drawn, and the copper connections, drills and outline match. JLC adds two 1.15 mm tooling holes, clear of all tracks.

## 9. Layout and mechanical

* **No mounting holes.** The board slides into rails in the end cap and one M3 socket-cap screw clamps it through a
  half-round notch in the edge (the module board's notch: R 1.7 mm, copper keep-out R 3.2 mm both layers), at the end
  away from the antenna. The cap design follows the board.
* **Rails:** the top and bottom 1.5 mm are rail grooves (no parts, no tracks or vias; the GND pour runs through), as
  on the module board. The terminal sits on the top edge; the cap's top rail stops short of it.
* **Antenna:** the WROOM-1 at the left end with the board running 1 mm past the antenna tip as a guard (Drew). The
  module footprint carries Espressif's antenna keep-out: no parts, pads, tracks, vias or pour anywhere in the strip
  left of the module (x < 7 mm), full height; silk only (the board name and the button names). No screw, metal shell
  or wire bundle near it. N16R8 is rated −40 to +65 °C
  ambient (octal PSRAM): note it in the README with the stall-test temperatures.
* **Edges:** USB-C and the jack on one edge (the back of the cap), the terminal on the other.
* **BOOT and RESET** (SW1 over SW2, lying flat) sit below the module, just right of the antenna strip, with "BOOT"
  and "RST" on the silk beside them: one opening in the bottom-left of the cap reaches both. BOOT's line runs ~46 mm
  from the module's top-right pin, mostly on the back (a 10 k pulled-up strap, slow); RESET's is short. No washer under the notch screw (R22
  is 0.75 mm from a socket-cap head).
* **Size: 57 × 37 mm** as laid out: the WROOM top left with its antenna over the guard, the terminal on the top
  edge (wires enter from above, pin 1 = 12 V on the right), USB-C / notch / jack down the right (back) edge. Every
  part has a fixed spot in `gen_board.py`, grouped by job on a grid:
  * **ESP support:** one row under the module's bottom pins, each part under its pin (3V3 decoupling, the EN RC, the
    status LED, the USB series resistors).
  * **Right of the module:** one column of horizontal parts beside its pins (BOOT pull-up, the ENUM series resistor,
    pull-down and clamp, the MINI_ID and BOARD_ID resistors, VIN_SENSE's lower half and filter cap).
  * **RS-485** under the terminal: U5 with its RX/DE resistors beside it, C18 above, the bias and termination row
    below.
  * **12 V out:** F1 under the terminal's 12 V pin, the MOD_SENSE divider in a row beneath it, C5/R6 on the OUT trunk.
  * **eFuse:** OVLO/EN resistors in a row above U1, C19 and C20 mirrored on the IN and OUT ends, C3/R4/C4 in a row
    below each under its pin, R5 under C3.
  * **Buck** below the module, as reviewed; R11 (VIN_SENSE's 470 k top) beside it, at its +12 V source, so only the
    divider's low-current output runs up to the ESP.
  * **USB** under the connector.
* **Routing:** the power paths are drawn by `gen_board.py` and locked (the IN and OUT trunks, the eFuse's pin
  escapes, the buck's switching loop, the polyfuse to the divider, the +3V3 drops into the In2 plane at the buck,
  the module, RS-485 and the USB ESD array, and the USB-C corner); MOD_SENSE runs the length of the board on the
  back. Freerouting
  does the rest, and `maze.py` adds any last connection directly to the routed board (a grid router that keeps clear of
  every other net; it also ties isolated GND pour islands to the main plane, and `--join` reconnects a split net);
  `maze_tie.py` routes a GND tie out of a pocket before a route that would otherwise cut it off. Routed lengths on
  this revision (4 layers): USB D− 47.5 mm (2 vias) and D+ 50.8 mm (4 vias) from the connector to the series resistors, D+ in line through U4 pin 1 (in
  from the connector to a via beside the pin, out of the pin down and west under C17); the resistors now sit with their module-side pad up, so the
  module-to-resistor runs are 2.6 / 2.8 mm straight; RS485_RX 33 mm (2 vias); IMON 18 mm (2 vias, C21 at the pin);
  BOOT 48 mm; MOD_EN 44 mm; VIN_SENSE 35 mm (2 vias). Fine at 250 kbaud and USB full speed. ILM 4.3 mm and the
  buck's FB (4.8 mm) and SW (6.9 mm) stay top-layer with no vias.
* **Vias and pads:** no via sits in or within 0.2 mm of any SMD pad (its hole would wick the joint's solder;
  `stitch.py` and `maze.py` both keep the gap, and the drawn vias were checked the same way).
* **Plane and pour connections:** the outer GND pours join the pads with thermal spokes (0.3 mm gap, 0.4 mm spokes),
  so the 0603s reflow evenly and the through-hole ground pins of J1/J3 aren't heat-sunk; U1 and the module are solid
  by their footprints. The inner planes join vias solidly and through-hole pins with spokes.
* **Stackup in the files:** the board file carries JLC04161H-7628 (35 / 15.2 / 15.2 / 35 µm copper; 0.2104 / 1.065 /
  0.2104 mm dielectric), so the Gerber job file matches the order.
* **The USB-C corner is drawn** (`gen_board.py`'s `usb_links`): the data pins are interleaved, so D− (A7/B7) is
  joined right of the pins under the connector body and runs down between the shell tabs into U4 pin 3; D+ (B6/A6)
  is joined left of the pins, crosses under them on the back and comes up beside U4 pin 1 (U4 turned 180°); CC1
  takes a via right of its pin and the back layer down to R21; VBUS keeps its hop left of the pins and runs down
  the back to D4.
* **Silkscreen:** `silk.py` places references block by block (fixed spots, so each row or column reads the same
  way), then searches for the rest. References with no room beside them are left off the silk and stay on the
  assembly drawing and in the iBOM: the buck block (L1, U2, C8, C9, C10, C12, R9, R10), R12, R23, R24, R2, U4;
  SW1/SW2 are named BOOT and RST instead. Component values are left off the assembly drawing (the BOM carries them). "CONTROLLER-MINI v0.1" runs up the left edge in the antenna strip.
* **Fab origin:** the aux and grid origins are the board's top-left corner, so the Gerbers, the drill file and the
  CPL share one frame; `outputs.py` refuses to export otherwise, and refuses unless DRC is 0 / 0 / 0.
* **The committed `.kicad_pcb` is the source:** a re-run of `route_all.py` gives a different (equally checked)
  route.
* **Four layers** (decided 2026-12-19, after review round 5): F.Cu signals and power, **In1.Cu an unbroken GND
  plane**, **In2.Cu a +3V3 plane**, B.Cu signals. Every signal has a solid reference plane next to it, the back
  layer no longer doubles as the ground plane (round 5 found it sliced into strips, with the module's ground pad and
  U5's GND reaching the rest through single vias), and +3V3 reaches every part through a via into its plane instead
  of a back-layer backbone. The antenna keep-out covers all four layers, full height.
* **Copper:** 1 oz outer, 0.5 oz inner; power path ≥ 1.0 mm on F.Cu; copper audit (narrowest cross-section jack →
  eFuse → polyfuse → terminal, and the GND return), as on direct.

## 10. Firmware (with the direct profile)

Board ID ~1.5 V **and** GPIO11 high → **mini profile** (disagreement: output stays off, logged). Output = the
eFuse's EN (GPIO2); after a trip the eFuse stays off until EN goes low and high again; IMON (GPIO8, a plain ADC input) gives the current: output switch on GPIO2, MOD_SENSE on GPIO1, VIN_SENSE on GPIO10, status LED GPIO15,
setup = BOOT long press; no INA226, no TRIP_SENSE. Bus, ENUM and the console as on the other boards.

* **Start stagger** (a small budget, not direct's full one): at most N motors started at once, so 12 unramped starts
  can't reach ~5 A. First article starts conservative (**N = 4**: 4 starting + 8 at full duty + the board ≈ 2.7 A);
  N is then set from measured start envelopes, counting motors already running. Applies to display moves, grouped
  commands, recovery homing and the console's raw-drive commands. As written, it is a 2.5 A budget for the whole board,
  which gives N = 4 for full-duty starts without a ramp; ramped moves all start together.
* **Arrangement mapping:** a build setting, **rows × columns** (default 1 × 12), filled row-major in chain order; the
  chain order is saved by module UID (direct's row-by-UID map becomes chain-order-by-UID: one shared enumeration
  path, two maps, no fork). The console shows each module's chain position and its cell; the web UI's ENUM-position
  advisory understands a folded chain.
* **Sag policy** (§6) with thresholds, hysteresis and a back-off after a sustained fault; ENUM held low and the bus
  quiet while the output is off.
* **Turn-off is not instant at the rail:** after a disable the rail falls over seconds (2.2 k discharge); the firmware
  waits on MOD_SENSE, not a fixed timer. Turn-on: deadline from §5.3's measured delay + ramp.
* A mini that profiles as rail or "unknown" logs a loud console warning (rows never come on otherwise, which looks like
  a dead board).

Written together with the direct profile (lineup §6), on the critical path for both boards' bring-up.

## 11. Bring-up acceptance (first article)

1. **Board only, current-limited supply:** first, with EN held low, **+12V_MOD and +12V_OUT = 0 V at plug-in** (an
   IN–OUT solder bridge under U1 would bypass the eFuse); then VIN − VOUT at 1 A (28–45 mV). Reversed jack blocked
   (test it with the output discharged, **measuring +12V_MOD directly first**: TI's IN limit is max(−15 V, VOUT − 21 V),
   and R6 takes 4.7–5.7 s to bring 12 V down to 2 V);
   3V3 within **3.17–3.44 V**, its ripple and the FB pin scoped; the output stays off through plug-in, boot and a fast replug with the ESP held in reset (EN pad): **+12V_MOD < 1 V**; with the rows
   partly charged: no new conduction, the rail only decays. Record the **enable → rail-moving delay and the 10–90 %
   ramp** (they become firmware constants). A reversed adapter: nothing conducts (eFuse and D2 block, the TVS is
   bidirectional); OVLO swept on a current-limited supply up to 16.5 V, below D1's breakdown: the output turns off at ~15.7 V (a stiff 19 V adapter would hold D1 in avalanche: the "12 V ONLY" risk, as on direct). Buck: load step, Wi-Fi transmit and row switching scoped at the WROOM pads.
2. **USB:** with 12 V on and a cable in, 3V3 changes by no more than a few mV from its own baseline and VBUS is
   untouched; with 12 V off and a live host, 3V3 < 0.5 V, the ESP does not boot and **the host sees no device**; with
   12 V on and the host off, measure D+/D− and the host's VBUS. Flash a blank module, both cable orientations, A-to-C
   and C-to-C; BOOT rescue (hold BOOT, tap RESET). Wi-Fi RSSI in the closed cap (the N20 motors are the nearest
   metal).
3. **Output switch (eFuse):** the ramp into 12 modules (inrush, ~60 ms), cold and after 10 repeats **once the board
   has warmed (30–60 min running)**, the eFuse's temperature; IMON against a meter at 0.5, 1 and 2 A (expect −9 / +10 % of 0.2 V/A); the breaker at
   2.7–3.3 A after 2.2–7.5 ms and the latch-off (re-enabled only by toggling EN); power-cycle timing.
   During the fault tests, probe C19 and C20 against U1 pin 8 with short ground springs.
4. **Faults, on the GST36B12-P1J and on a current-limited bench supply:** a stall emulated with an electronic load on
   top of a full chain for 60 s (eFuse, D2, polyfuse and discharge-resistor temperatures), then an immediate ramp into
   12 modules (hot eFuse) compared with the cold capture; then **three separate captures**, each at the terminal and
   at the far end of the chain:
   * **enabled into a short:** a current-limited start with no blanking timer, ending in thermal shutdown, latched off;
   * **a short while running:** the fast trip, then up to 2.2–7.5 ms of limited current, then latched off;
   * **an overload while running** (3.3–6 A, electronic load): no fast trip; latched off after 2.2–7.5 ms.

   EN low → high, and an ESP reset, clear each one. Then a resistive fault below the adapter's hiccup threshold; the adapter's hiccup sustained with the
   fault left in place, and a firmware reset during it. Record the adapter's behaviour and temperatures along the
   whole path, the first module's chain header included; confirm the firmware switches off and backs off.
5. **Bus, ENUM and the chain:** 12 modules on one chain placed and driven; A−B and ENUM at the far module with motors
   switching; the **far module's 12 V at full duty**; 12 simultaneous raw starts blocked by the stagger; a **folded
   two-row arrangement** mapped, power-cycled, and the saved map verified.

## 12. Parts

| Function | Part | LCSC | Tier (Aug list; confirm at quote) |
|---|---|---|---|
| MCU | ESP32-S3-WROOM-1-N16R8 (confirm a genuine Espressif listing at quote) | `C2913202` | Extended |
| Buck | TPS54202DDCR (direct's) | `C191884` | Extended |
| Inductor | FNR4030S100MT 10 µH (direct's) | `C167879` | Extended |
| RS-485 | GM3085E | `C269864` | Extended |
| Polyfuse | BSMD1812-300-24V (direct's) | `C7500481` | Extended |
| USB-C | HRO TYPE-C-31-M-12 | `C165948` | Extended |
| eFuse | TPS259474LRPWR (VQFN-HR 2 × 2) | `C2864845` | Extended |
| Buck reverse block | SS14 | `C2480` | Basic |
| TVS (12 V) | SMAJ15CA (bidirectional) | `C19077536` | Preferred |
| TVS (VBUS) | SMF5.0A | `C19077497` | Preferred |
| Mini ID | 10 k pull-up on GPIO11 | | Basic |
| ENUM clamp | BAT54S | `C7420333` | Preferred |
| USB ESD | SRV05-4 | `C7420376` | Preferred |
| BOOT, RESET buttons | TS-1088 4 × 3 mm (×2) | `C720477` | Basic |
| Cff | 56 pF C0G, fixed for v0.1 | `C39148` | check at quote (Preferred in August, Extended on JLC's page in December) |
| Passives, LED | 0603 / 1206, as on direct; C21 1 nF `C1588` | | Basic |
| Jack, terminal | DC-005-5A `C381116`, DB125 `C918123` (direct's) | | through-hole; JLC places the jack, the builder solders the terminal (§8) |

About **7 charged Extended lines** (~$21 per order: the eFuse is one). The schematic pass prefers Basic and Preferred parts.


## 13. Review summary (2026-12-18/19)

Settled through the design reviews, so they aren't re-opened without new information:

* **Rounds 1–2 (schematic):** the discrete P-FET module switch was simulated (§5.3) and can't survive enabling into
  a short; replaced by the **TPS259474L eFuse**, which also brings the latch-off breaker and IMON.
* **Round 3 (first routed board):**
  * Outline grown to 57 × 37 mm with rail grooves, the antenna guard and the RESET button (Drew).
  * CPL: only through-hole parts (J1, J3) are centred on their pads; U3 and J2 report their SMD origin.
  * Buck: the FB network, the boot cap and C8 tight at U2, all on the top layer.
  * C19 (100 nF) on U1's IN and C20 on its OUT, at the bars.
  * R14 (BOOT pull-up) back, on the top side.
  * Back legends ENUM and RST.
  * `route_all.py` writes no fab files unless DRC is 0 / 0 / 0.
* **Round 4 (re-laid-out board):**
  * **Fab origin:** the Gerbers and drill were plotted from layout (0, 0) = board (7, 1.5) while the CPL used the
    board corner. All three now share the board corner, and `outputs.py` refuses anything else.
  * **ILM:** R5 sits 1.4 mm from R4 inside the eFuse's quiet ground island; ILM is ~4 mm of top-layer copper, no
    vias.
  * **C20:** 2.2 µF 50 V 0805, so more than TI's 1 µF is left at 12 V bias.
  * **U1's mask 1:1** (Drew), after checking TI's land pattern and JLC's rules (§5.3, §8): NSMD +0.04 mm left a
    0.12 mm dam that a 0.05 mm CAM expansion would erase; −0.03 / −0.05 mm SMD is under JLC's 0.076 mm overlap rule.
  * Blanking 2.2–7.5 ms with C4's tolerance; three separate short/overload captures at bring-up (§11.4); discharge
    4.7–5.7 s.
  * The DRC gate can't be skipped; the rail-groove check covers both sides.
* **Not changed:**
  * No Schottky at U1's OUT: the cable inductance is downstream of C5/F1; C20 covers the ~10 nH to C5.
  * Thermal vias at U1's bar exits: ≤ 16 °C die rise at 2.2 A.
  * The 2.0 mm jack pin mates a 2.1 mm plug (direct's jack); fit check at bring-up.
  * ILM at ~4 mm rather than < 3 mm: the only nearer spot sent ITIMER on a 17 mm detour under U1.
* **Layout clean-up (2026-12-19, Drew), after round 4:** every part on a fixed grid spot by block (§9), BOOT/RESET
  moved below the module with their names on the silk, the silk references placed block by block and the board name
  on the front, then a full re-route. The reviewed power copper is unchanged (IN/OUT trunks and necks, the eFuse
  escapes, the buck loop and FB); ILM is a locked 4.3 mm top-layer track, D1 joins the IN trunk with a 1 mm link.
  The round-4 route measurements are out of date: review round 5 re-checks the routed board.
* **Round 5 (the cleaned-up board), then four layers (Drew):** no blocker from the three reviews. Fixed:
  * **Four layers** (§9): solid In1.Cu GND and In2.Cu +3V3 planes, which settles the back-plane findings (sliced
    plane, the module's ground pad and U5 on single-via islands, the +3V3 backbone cutting the plane).
  * **USB:** the SRV05-4 moved under the connector (§5.5), D4 and the CC resistors below it.
  * **C21 1 nF at GPIO8** (IMON near the buck and USB).
  * U1's corner pads' paste: a ratio on the custom pads (KiCad scales it by the anchor); set to −0.037 in round 8,
    which plots 93 % of the pad as §8 states (−0.025 had given 95 %).
  * The antenna keep-out runs to the bottom edge on every layer (the pour had filled the bottom rail band there).
  * D3's polarity in §15 (cathode up, towards the module); clearer silk around D5, U4 and C7; SW1/SW2 BOM comment.
  * J2's 3D model (`part-models/`), so the STEP shows the USB-C for the cap fit check.
* **Round 6 (the 4-layer board):** no blocker (AI1, AI2). Fixed:
  * Five vias inside pads and nine against pad edges moved (the router's and `maze.py`'s, and four drawn ones);
    both tools now keep vias ≥ 0.2 mm from any SMD pad.
  * Thermal reliefs on the pours and on through-hole pins in the planes (J1/J3 ground pins were solid on three
    layers).
  * U4 pin 1 is south-east after its 180° turn (§15, `jlc_cpl.py`).
  * J2's front shell slots to HRO's 0.6 × 1.4 mm; its STEP registered to the slots (it was 1.05 mm off).
  * The stackup written into the board file (the Gerber job had reported 0.48 mm dielectrics).
  * R19/R20 turned so D+/D− go straight from the module (D− had taken two vias and left an antipad slot in In1).
  * TP6 fed by a via off the terminal trunk (a 25 mm back-layer loop before); D1's ground strapped 1 mm with two
    plane vias; C21's label; §9's backbone text.
* **Round 7 (AI1, AI2; no blocker):**
  * J1/J3's footprints dropped their solid zone override, so their ground pins get the thermal spokes round 6
    meant them to have.
  * U2 pin 1 has its own GND via again (0.5 mm, under the package); U2, C8 and C17 are solid to the pour.
  * D+ through its clamp pin (it had hung on a 15.7 mm stub off the connector-side via).
  * D1's ground: a 1 mm strap straight down to two plane vias (the round-6 strap passed 0.05 mm from J1's pin and
    the router dropped it).
  * JP1 turned 180° and U5 pin 5 given a fixed GND via, which untangled the RS-485 lines around U5.
  * `maze.py` keeps vias 0.25 mm off its own net's pads; labels nudged clear of C7/C14/SW1.
* **Round 8 (AI1, AI2, AI3; no blocker):**
  * U1's corner pads' paste −0.025 → −0.037: 95.3 % → 93.0 % of the pad, matching §8 and the order remark (AI3 S2).
  * U1 pin 4's ground link to C19 and its via widened 0.2 → 0.3 mm (AI2 L5; a via at the pin is blocked by MOD_EN on
    the back); C4's label moved off J1.
  * Not changed: the five vias AI3 S1 lists are ≥ 0.200 mm from the real (rounded) pad outlines; its figures were to
    the pad bounding boxes, and DRC agrees. A second U4 / C17 GND via (AI2 L1) has no room between D+ and CC1 on
    the back without re-routing them; U4.2 keeps its via 1.25 mm from the pad. RS485_DE / VIN_SENSE length, the
    plane slots and F1's label are left for v0.2 (§14).
* **PR review (2026-12-21, scripts only, no copper change):** the net classes moved into `scripts/netclasses.py`,
  shared by `gen_project.py` (the project file) and `widths.py` (the audit), so the two can't drift. The audit now
  holds +12V_OUT at its Module width (1.0 mm, the F1 → J3 trunk) and lists its two 0.4 mm taps (R7's MOD_SENSE
  divider, ~20 µA, and TP6) as an allowed neck, as the eFuse necks are. KiCad's DRC never checks class widths (a
  class width is the router's default; only the board's min_track_width is a DRC limit), which is why the audit
  exists. Stale "2 layers" wording in the script docstrings fixed.
* **Not changed (round 6):** routing USB as a coupled 90 Ω pair over GND end to end (AI1 S2): the IN and OUT trunks
  split the top layer, so the pair must cross on the back (over the +3V3 plane, tied to GND by the decoupling) in any
  case; at full speed with a solid plane under every segment that is fine (AI2 L5).
* **Not changed (round 5):**
  * No 1 nF on OVLO: with USB D± moved off U1's corner and a solid ground plane under it, the 36 k node has nothing
    left to pick up; TI's application circuit has none.
  * No extra cap at GPIO1 (MOD_SENSE): C6 (100 nF) already holds the divider's output at the source, and the run is
    over the ground plane.

### Accepted risks

* **19 V adapter:** a stiff 19 V adapter holds D1 in avalanche (OVLO only protects the modules). Silk and README:
  **12 V ONLY**, as on direct.
* **USB data paths** with one side unpowered (§5.5): tested in §11.2.
* **Long routes** (§9): USB D− 58 mm, RS485_RX 32.5 mm, BOOT 46 mm, fine for what they carry.

## 14. Later (v0.2)

* Fit-check BOOT held + RESET tapped through one opening in the cap.
* Bench-dependent only: scope IMON and the buck at row switching (§11); revisit the buck loop if it rings.
* Layout tidy-ups from review 8: RS485_DE (45 mm, 5 vias) and VIN_SENSE (35 mm) re-routed shorter; a GND via right
  at U4 pin 2 and at C17.2 (needs D+ / CC1 moved on the back); U1 pin 4 its own via; F1's label clear of J3; fewer
  merged via antipads in the planes.

## 15. Open questions and before ordering

1. ~~JLC preview~~ **done 2026-12-23,** after a correction: U3 sat 3.6 mm and J2 1.4 mm off their pads, so
   `jlc_cpl.py` now centres them; the points below all pass with the new CPL. Check again after any re-upload.
   With the placements overlaid on the pads: every part's rotation on this board is new except U2, U5,
   D5 (`jlc_cpl.py`). Check U1 pin 1 (north-east), U4 pin 1 (south-east, after its 180° turn), the polarised diodes **D2 and D4** (cathode
   left), **D3** (LED, cathode up, towards the module), U3's antenna end (left), J1 and J2 facing right, J3's wire
   entry up, SW1 and
   SW2. D1 is bidirectional. The order itself is in §8.
2. The eFuse's thermal behaviour starting 12 modules repeatedly, and its trip time on a real short, on the bench (§11).
