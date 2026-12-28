# Split-flap controller-rail v0.2

The controller for large wall displays: a mains PSU and the rail feed the rows, and this board drives the bus and ENUM up the rail. One of three controller boards; which one to use: [`../CONTROLLER-LINEUP.md`](../CONTROLLER-LINEUP.md).

**Versions.** v0.1 was released as `pcb/controller` ([`pcb/controller/v0.1`](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/controller/v0.1)). **v0.2** is the same board renamed controller-rail: silkscreen only ("CONTROLLER RAIL v0.2"), copper, drill, BOM and placement identical to v0.1, so a v0.1 board is a v0.2 board; order v0.2 ([`pcb/controller-rail/v0.2`](https://github.com/DrewFerg11/split-flap/releases/tag/pcb/controller-rail/v0.2)). **v1.0** follows once a full display has run on it: the open bring-up items (ENUM at the far module's MCU pin with a full row and at 30 rows, fan PWM) closed.

**Status: v0.1 ordered from the fabrication package on `main`; board #1 brought up on the bench 2026-12-10.**
Power, USB back-feed, Wi-Fi, the 12 V monitor, RS-485 and ENUM pass, with an STM32 and a PY32 module each placed
and answering on the bench port. It now runs the bench display through the trunk connector (J4): three rows, nine modules (6 STM32, 3 PY32). Procedure and measurements: [`design/BRINGUP-1.md`](design/BRINGUP-1.md). ERC 0; DRC 0 errors /
0 unconnected. The fabrication package is in `fab/`. Tracking issue: #28.

![top](fab/images/split-flap-controller-rail-v0.2-top.png)

Start with [`design/DESIGN-1.md`](design/DESIGN-1.md). For a display of up to 48 modules without a rail or PSU, see [controller-direct](../controller-direct/) ([lineup](../CONTROLLER-LINEUP.md)).

The display's controller: a carrier for an ESP32-S3 dev board (WROOM-1 N16R8, pin rows 25.4 mm apart) that plugs into two 1×22 sockets.
It is the master and one end of the RS-485 trunk (termination and fail-safe bias), drives the shared ENUM
wire through a buffer, takes 12 V from the PSU on its own leads (fuse, reverse-polarity block, TVS, 5 V
buck for the dev board), and monitors the 12 V supply with an INA226 (whole-display current with an
optional external shunt). A bench port (dupont leads to a module or row), a status LED, a setup button, a
front-panel header (OLED, NEXT/DO/RESET buttons, three LEDs on a ribbon) and a PWM fan header complete it. Module power runs on the rail, not through this board.

## Dev board: which ESP32-S3 board to buy

The carrier takes an **ESP32-S3 dev board in the DevKitC-1 pin layout, with its two pin rows 25.4 mm (1.00") apart**. Boards sold
under the DevKitC-1 name are not all the same, so check before you buy:

| Needs | Why |
|---|---|
| Module **ESP32-S3-WROOM-1-N16R8** (16 MB flash, 8 MB octal PSRAM) | the design and firmware plan target it: the `s3` PlatformIO environment is to be set to octal PSRAM (`qio_opi`) and 16 MB flash (still a to-do, see DESIGN-1 §10). N8R2, N16 and the other variants need their own mechanical and electrical check and different firmware settings, so avoid them |
| Pin rows **25.4 mm apart**, 22 pins per row, 2.54 mm pitch; PCB about 57 × 28 mm (about 63 mm overall with the module's antenna sticking out past one end), two USB-C ports | the sockets J2 and J3 are 25.4 mm apart |
| USB ports at the end of the board where the pin rows end, antenna at the other end | the antenna overhangs the right edge of the carrier, the USB ports sit at the left edge |
| Pin order as in the table below (the dev board's printed labels) | each socket pin is wired to the pin with that label |

**The official Espressif ESP32-S3-DevKitC-1 does not fit:** its rows are 22.86 mm apart (Espressif's v1.1 drawing: a
25.40 mm wide board with the hole rows 1.27 mm in from each long edge). Many clones copy the 25.4 mm spacing,
and some copy the official one, so measure.

**60-second check:** measure from the centre of one pin hole in the left row to the centre of the matching hole in
the right row: **25.4 mm, ±0.2**. Check that the module itself is marked **ESP32-S3-WROOM-1, N16R8** (the right-shaped board can carry another variant). Then check that the printed labels run in this order, starting at the antenna end:

* left row (J2): 3V3, 3V3, RST, 4, 5, 6, 7, 15, 16, 17, 18, 8, 3, 46, 9, 10, 11, 12, 13, 14, 5V, G
* right row (J3): G, TX, RX, 1, 2, 42, 41, 40, 39, 38, 37, 36, 35, 0, 45, 48, 47, 21, 20, 19, G, G

**Family name:** boards of this layout are commonly sold as the YD-ESP32-S3 (VCC-GND Studio), with pin tables and revision notes at [github.com/vcc-gnd/YD-ESP32-S3](https://github.com/vcc-gnd/YD-ESP32-S3). Listings come and go; the family name lasts longer.

**Where the prototype's board came from:** a 3-pack of ESP32-S3 boards in the DevKitC-1 pin layout, bought on Amazon in July 2026
(listing [B0DB1WK3CW](https://www.amazon.com/dp/B0DB1WK3CW), brand SANXIXING, "N16R8", 3 boards plus a 50 cm USB-C
cable). The 25.4 mm row spacing was measured on that board, and the pin order above matches its silkscreen. Listings come and go: if it is
gone, a similar 3-pack that looked identical in its photos is
[B0CKXJLP4B](https://www.amazon.com/dp/B0CKXJLP4B) (DORHEA, choose the **3pcsN16R8** option, not N8R2 or N16). **That
second listing has not been measured**, so run the 60-second check on one board before building around it. Neither
listing states the board's dimensions. The boards may arrive with loose pin strips to solder on, pointing down, so
they plug into the sockets.

Boards of this kind typically carry a CH343 USB-serial chip, an AMS1117 regulator, a WS2812 RGB LED and two
USB-C ports (the details were not checked against each listing). On Windows a CH343 chip may need WCH's driver; the other USB-C port is the S3's own USB. Keep one spare board labelled as verified to fit the sockets. **Do not connect USB to a computer while the carrier is powered from 12 V** until the USB back-feed check has passed on your board (VBUS reads 0 V at both USB connectors with 12 V on and no cable). The bring-up procedure, with the back-feed check in stage 4, is in
[`design/BRINGUP-1.md`](design/BRINGUP-1.md). The back of the PCB carries a reminder: a dimension mark between the socket rows reading "ESP32-S3 DEV KIT, 25.4 mm".

```
design/
  DESIGN-1.md          requirements, decisions, parts, pin map, power, open questions  <- read this
  BRINGUP-1.md         bench bring-up procedure and board #1 measurements
(project root)
  split-flap-controller-rail.kicad_pro/_sch    KiCad 10 project (generated by scripts/)
  split-flap-controller-rail-schematic.pdf
  split-flap-controller-rail.kicad_sym  project symbols (library sfct:) (+12V_IN/FUSED, +5V_BUCK, GM3085E)
  split-flap-controller-rail.kicad_pcb    57.5 x 66.2 mm, 2 layers (generated by scripts/)
  fab/                 JLC package: gerbers/ + zip, BOM, CPL, STEP, layers PDF, iBOM, check reports
    images/            top / bottom / 3D renders and review images
  scripts/             build.py: schematic + ERC + PDF + netlist (gen_project, gen_schematic, symlib)
                       route_all.py: placement -> GND fan-out -> Freerouting -> stitch/fill -> silk ->
                       width audit -> DRC -> fab outputs (gen_board, check_place, stitch, autoroute,
                       silk, widths, outputs, jlc_cpl, ibom, snap)
```

```
python scripts/build.py        # schematic (seconds)
python scripts/route_all.py    # board + fab package (~8 min, Freerouting)
```

`route_all.py` re-routes the board from scratch, so its copper would differ from the ordered v0.1/v0.2. v0.2 was made from the routed v0.1 board by changing the silk text only (the same text is in `silk.py`), then `outputs.py`; its Gerbers match v0.1 on every layer except the two silkscreens. Make further silk-only changes the same way.
