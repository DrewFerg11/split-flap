"""Generate split-flap-controller-direct.kicad_sch per design/DESIGN-1.md.

    python gen_schematic.py

Every pin gets a short stub ending in a net label or a power symbol, so connectivity is
explicit and a symbol can move without re-drawing wires. Pin positions come from KiCad's own
symbol libraries (symlib.py). Symbol UUIDs are computed from the reference, so the PCB's
footprint links survive a regeneration.
"""
import io, math, os, re, uuid
import symlib

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
NAME = "split-flap-controller-direct"
SCH = os.path.join(PROJ, NAME + ".kicad_sch")
LIB = os.path.join(PROJ, NAME + ".kicad_sym")
ROOT_UUID = "3c9d6e2a-41f7-4b8e-9a15-7f0b2d64c8e1"
STOCK_POWER = ("GND", "+3V3", "+5V", "+12V")
CUSTOM_POWER = ("+12V_JACK", "+12V_IN", "+12V_PROT", "+12V_MOD", "+5V_BUCK")
POWER_NETS = set(STOCK_POWER + CUSTOM_POWER)
STUB = 2.54


def uid():
    return str(uuid.uuid4())


def sym_uuid(ref):
    return str(uuid.uuid5(uuid.UUID(ROOT_UUID), "sfcm-symbol:" + ref))


def f(v):
    s = f"{v:.2f}".rstrip('0').rstrip('.')
    return s if s != "-0" else "0"


# ----------------------------------------------------------------------------- project symbols
def pmos_dpak():
    """AOD4185: KiCad's Q_PMOS numbered for TO-252 (DPAK): G = 1, D = 2 (tab), S = 3."""
    s = symlib.flat_symbol("Device:Q_PMOS").replace('(symbol "Device:Q_PMOS"', '(symbol "AOD4185"', 1)
    s = s.replace('(symbol "Q_PMOS_', '(symbol "AOD4185_')
    s = s.replace('(property "Value" "Q_PMOS"', '(property "Value" "AOD4185"', 1)
    s = s.replace('(property "Footprint" ""', '(property "Footprint" "Package_TO_SOT_SMD:TO-252-2"', 1)
    for old, new in (("G", "1"), ("D", "2"), ("S", "3")):
        s = s.replace(f'(number "{old}"', f'(number "{new}"')
    return s


def write_project_lib():
    """split-flap-controller-direct.kicad_sym (library sfcm): power symbols, GM3085E, AOD4185, MMBT3904/3906."""
    base = symlib.raw_symbol("power", "+12V")
    syms = "".join("\n\t" + base.replace("+12V", n) for n in CUSTOM_POWER)
    # GM3085E: KiCad's MAX3485 (same pinout) flattened into a plain symbol, as on the module and controller boards.
    rs = symlib.flat_symbol("Interface_UART:MAX3485").replace('(symbol "Interface_UART:MAX3485"', '(symbol "GM3085E"', 1)
    rs = rs.replace('(symbol "MAX3485_', '(symbol "GM3085E_')
    rs = rs.replace('(property "Value" "MAX3485"', '(property "Value" "GM3085E"', 1)
    rs = rs.replace('(property "Footprint" ""', '(property "Footprint" "Package_SO:SOIC-8_3.9x4.9mm_P1.27mm"', 1)
    syms += "\n\t" + rs + "\n\t" + pmos_dpak()
    # MMBT3904/3906 extend another symbol in KiCad's library: flattened into the project library so ERC compares
    # like with like
    for name in ("MMBT3904", "MMBT3906"):
        syms += "\n\t" + symlib.flat_symbol("Transistor_BJT:" + name).replace(
            f'(symbol "Transistor_BJT:{name}"', f'(symbol "{name}"', 1)
    io.open(LIB, "w", encoding="utf-8").write(
        '(kicad_symbol_lib\n\t(version 20251024)\n\t(generator "gen_schematic.py")\n\t(generator_version "10.0")'
        + syms + "\n)\n")
    symlib.PROJECT_LIBS["sfcm"] = LIB

write_project_lib()


# ----------------------------------------------------------------------------- model
symbols, wires, labels, ncs, texts = [], [], [], [], []
pinpos = {}                  # (ref, pin) -> (x, y, stub dx, stub dy)
npwr = [0]


def xform(px, py, x, y, rot, mirror):
    if mirror:
        px = -px
    return {0: (x + px, y - py), 90: (x - py, y - px), 180: (x - px, y + py), 270: (x + py, y + px)}[rot]


def vec(dx, dy, rot, mirror):
    """Library direction (Y up) -> schematic direction (Y down)."""
    a = xform(dx, dy, 0, 0, rot, mirror)
    return (round(a[0]), round(a[1]))


def sym(ref, lib, x, y, rot=0, value="", fp="", mirror=False, lcsc=None, dnp=False,
        ref_at=None, val_at=None, hide_ref=False, hide_val=False, justify=None, in_bom=True):
    s = dict(ref=ref, lib=lib, x=x, y=y, rot=rot, value=value, fp=fp, mirror=mirror,
             props={"LCSC": lcsc} if lcsc else {}, dnp=dnp, ref_at=ref_at, val_at=val_at,
             hide_ref=hide_ref, hide_val=hide_val, justify=justify, in_bom=in_bom)
    symbols.append(s)
    for num, (px, py, ang, _, _) in symlib.pins(lib).items():
        cx, cy = xform(px, py, x, y, rot, mirror)
        # a pin's angle points from its tip into the body; the stub goes the other way
        d = vec(-math.cos(math.radians(ang)), -math.sin(math.radians(ang)), rot, mirror)
        pinpos[(ref, num)] = (cx, cy, d[0], d[1])
    return s


def T(txt, x, y, size=1.5, bold=True):
    texts.append((txt, x, y, size, bold))


def power(net, x, y, d):
    """Power symbol whose graphic points along d, pin at (x, y)."""
    npwr[0] += 1
    lib = ("power:" if net in STOCK_POWER else "sfcm:") + net
    if net == "GND":
        rot = {(0, 1): 0, (1, 0): 90, (-1, 0): 270, (0, -1): 180}[d]
    else:
        rot = {(0, -1): 0, (-1, 0): 90, (1, 0): 270, (0, 1): 180}[d]
    if d[1]:            # vertical: value centred beyond the tip
        va, just = (x, y + d[1] * 5.08), None
    else:               # sideways: value reads horizontally beyond the tip
        va, just = (x + d[0] * 5.08, y), ("left" if d[0] > 0 else "right")
        if rot == 90:   # KiCad mirrors field justification on a 90-degree symbol
            just = "right" if just == "left" else "left"
    sym(f"#PWR{npwr[0]:03d}", lib, x, y, rot, value=net, hide_ref=True, val_at=va, justify=just, in_bom=False)


def conn(ref, pin, net, stub=STUB):
    """Stub from a pin, ending in a label or power symbol. None = no-connect. A longer stub staggers
    power symbols on neighbouring pins so they don't sit on each other or on the next pin's label."""
    x, y, dx, dy = pinpos[(ref, str(pin))]
    if net is None:
        ncs.append((x, y))
        return
    e = (x + dx * stub, y + dy * stub)
    wires.append(((x, y), e))
    if net in POWER_NETS:
        power(net, e[0], e[1], (dx, dy))
    else:
        rot = 180 if dx < 0 else 0
        labels.append((net, e, rot))


def part(ref, lib, x, y, nets, rot=0, stubs=None, **kw):
    """Place a symbol and connect its pins: nets = {pin: net}; stubs = {pin: stub length}."""
    sym(ref, lib, x, y, rot, **kw)
    for pin, net in nets.items():
        conn(ref, pin, net, (stubs or {}).get(str(pin), STUB))


def two(ref, lib, x, y, n1, n2, value, fp, lcsc=None, dnp=False, horizontal=False, flip=False):
    """Two-pin part with pin 1 on top (vertical) or on the left (horizontal), whatever the
    library's own orientation (R/C are drawn vertical, diodes horizontal). flip puts pin 2 there."""
    p1 = symlib.pins(lib)["2" if flip else "1"]
    for rot in (0, 90, 180, 270):
        cx, cy = xform(p1[0], p1[1], 0, 0, rot, False)
        if (horizontal and cx < -1 and abs(cy) < 0.01) or (not horizontal and cy < -1 and abs(cx) < 0.01):
            break
    if horizontal:
        part(ref, lib, x, y, {"1": n1, "2": n2}, rot, value=value, fp=fp, lcsc=lcsc, dnp=dnp,
             ref_at=(x, y - 2.54), val_at=(x, y + 2.54))
    else:
        part(ref, lib, x, y, {"1": n1, "2": n2}, rot, value=value, fp=fp, lcsc=lcsc, dnp=dnp,
             ref_at=(x + 2.03, y - 1.27), val_at=(x + 2.03, y + 1.27), justify="left")


R0603, C0603, C1206 = "Resistor_SMD:R_0603_1608Metric", "Capacitor_SMD:C_0603_1608Metric", "Capacitor_SMD:C_1206_3216Metric"
R1206 = "Resistor_SMD:R_1206_3216Metric"
LCSC = dict(r100k="C25803", r470k="C23178", r51k="C23196", r47k="C25819", r13k="C22797", r10k="C25804",
            r4k7="C23162", r1k="C21190", r1k_1206="C4410", r390="C23151", r120="C22787", r10="C22859",
            c100n="C14663", c470n="C1623", c10n="C57112", c75p="C1681", c10u="C19702", c10u50="C13585",
            c22u25="C12891")


def R(ref, x, y, a, b, val, lcsc, fp=R0603, **kw):
    two(ref, "Device:R", x, y, a, b, val, fp, lcsc, **kw)


def C(ref, x, y, a, b, val, lcsc, fp=C0603, **kw):
    two(ref, "Device:C", x, y, a, b, val, fp, lcsc, **kw)


# ============================================================================= A  12 V input, protection, shunt
T("A  12 V INPUT  -  FUSE, REVERSE BLOCK, TVS, CURRENT SHUNT", 20.32, 30.48)
T("J1 = 12 V ONLY adapter, 5.5 x 2.1 mm, centre positive, 5 A (DC-005-5A). F5 7 A fast fuse clears faults upstream of the shunt; the 5 A", 20.32, 34.29, 1.0, False)
T("rating is held by the firmware budget and the INA226 latch (F). Q1 AOD4185 = reverse block (drain = tab to the fuse, source to +12V_PROT),", 20.32, 36.83, 1.0, False)
T("DZ1 clamps Vgs. D1 SMAJ15A within a few mm of Q1's source. RS1 2 mOhm measures the whole board; Kelvin pads 2/3 go to the INA226.", 20.32, 39.37, 1.0, False)
part("J1", "Connector:Barrel_Jack_Switch", 33.02, 63.5, {"1": "+12V_JACK", "2": "GND", "3": "GND"}, stubs={"2": 12.7, "3": 7.62},
     value="12V IN  5.5x2.1 5A", fp="sfcm:BarrelJack_DC-005-5A", lcsc="C381116",
     ref_at=(30.48, 55.88), val_at=(30.48, 71.12))
two("F5", "Device:Fuse", 63.5, 50.8, "+12V_JACK", "+12V_IN", "7A fast 2410", "sfcm:Fuse_2410_NANO2-451", "C99548",
    horizontal=True)
part("Q1", "sfcm:AOD4185", 99.06, 60.96, {"2": "+12V_IN", "3": "+12V_PROT", "1": "Q1_GATE"}, 90,
     value="AOD4185", fp="Package_TO_SOT_SMD:TO-252-2", lcsc="C400894", ref_at=(93.98, 53.34), val_at=(102.87, 53.34))
two("DZ1", "Device:D_Zener", 124.46, 60.96, "+12V_PROT", "Q1_GATE", "MMSZ5240B 10V", "Diode_SMD:D_SOD-123", "C19077425")
R("R1", 124.46, 81.28, "Q1_GATE", "GND", "100k", LCSC["r100k"])
two("D1", "Diode:SMAJ15A", 142.24, 60.96, "+12V_PROT", "GND", "SMAJ15A", "Diode_SMD:D_SMA", "C19077535")
part("RS1", "Device:R_Shunt", 162.56, 66.04, {"1": "+12V_PROT", "4": "+12V", "2": "SH_P", "3": "SH_N"},
     value="2m 2W 1%", fp="sfcm:R_2512_Kelvin", lcsc="C160926", ref_at=(166.37, 58.42), val_at=(166.37, 73.66), justify="left")
C("C13", 185.42, 66.04, "+12V", "GND", "10u 50V", LCSC["c10u50"], fp=C1206)

# ============================================================================= B  5 V buck
T("B  5 V BUCK  TPS54202 (as on controller-rail)", 205.74, 30.48)
T("VOUT = 0.596 x (1 + 100k/13k) = 5.18 V (4.96-5.41 V at tolerance); ~4.5-5.0 V at the dev board's 5V pin after D2. C4 75 pF feedforward.", 205.74, 34.29, 1.0, False)
T("EN floats = enabled. D2 keeps a USB cable from back-feeding the buck while the 12 V is off.", 205.74, 36.83, 1.0, False)
part("U1", "Regulator_Switching:TPS54202DDC", 228.6, 63.5, {
    "1": "GND", "2": "BUCK_SW", "3": "+12V", "4": "BUCK_FB", "5": None, "6": "BUCK_BOOT"},
    value="TPS54202DDCR", fp="Package_TO_SOT_SMD:SOT-23-6", lcsc="C191884",
    ref_at=(231.14, 50.8), val_at=(231.14, 53.34), justify="left")
C("C1", 195.58, 63.5, "+12V", "GND", "10u 50V", LCSC["c10u50"], fp=C1206)
C("C2", 205.74, 63.5, "+12V", "GND", "100n", LCSC["c100n"])
C("C3", 256.54, 55.88, "BUCK_BOOT", "BUCK_SW", "100n", LCSC["c100n"])
two("L1", "Device:L", 271.78, 76.2, "BUCK_SW", "+5V_BUCK", "10u 2.4A", "Inductor_SMD:L_Changjiang_FNR4030S", "C167879", horizontal=True)
R("R2", 294.64, 58.42, "+5V_BUCK", "BUCK_FB", "100k 1%", LCSC["r100k"])
R("R3", 294.64, 78.74, "BUCK_FB", "GND", "13k 1%", LCSC["r13k"])
C("C4", 280.67, 58.42, "+5V_BUCK", "BUCK_FB", "75p C0G", LCSC["c75p"])
C("C5", 314.96, 68.58, "+5V_BUCK", "GND", "22u 25V", LCSC["c22u25"], fp=C1206)
C("C6", 330.2, 68.58, "+5V_BUCK", "GND", "22u 25V", LCSC["c22u25"], fp=C1206)
two("D2", "Device:D_Schottky", 355.6, 60.96, "+5V", "+5V_BUCK", "SS34", "Diode_SMD:D_SMA", "C8678", horizontal=True)
C("C7", 378.46, 68.58, "+5V", "GND", "10u 10V", LCSC["c10u"])

# ============================================================================= C  ESP32-S3 dev board
T("C  ESP32-S3 DEV BOARD  (DevKitC-1 pin layout, N16R8, rows 25.4 mm: controller-rail's board)", 20.32, 106.68)
T("In two 1x22 female sockets (8.5 mm; low parts fit under it). Pin 1 at the antenna end. The dev board's 1117 regulator makes +3V3;", 20.32, 110.49, 1.0, False)
T("this board feeds its 5V pin. Bus, ENUM, I2C and status LED on controller-rail's pins. Console = native USB; UART0 (43/44) = flashing.", 20.32, 113.03, 1.0, False)
T("GPIO1 MOD_SENSE (ADC), GPIO2 MOD_EN_REQ (output only), GPIO3 BOARD_ID, GPIO10 TRIP_SENSE (ADC), GPIO0 = BOOT = setup (long press after start-up).", 20.32, 115.57, 1.0, False)
left = {1: "+3V3", 2: "+3V3", 3: None, 4: "RS485_DE", 5: "RS485_RX", 6: "RS485_TX", 7: "ENUM_GPIO",
        8: "LED_STATUS", 9: None, 10: None, 11: None, 12: "I2C_SDA", 13: "BOARD_ID", 14: None,
        15: "I2C_SCL", 16: "TRIP_SENSE", 17: None, 18: None, 19: None, 20: None, 21: "+5V", 22: "GND"}
right = {1: "GND", 4: "MOD_SENSE", 5: "MOD_EN_REQ", 21: "GND", 22: "GND"}
part("J8", "Connector_Generic:Conn_01x22", 63.5, 157.48, {str(k): v for k, v in left.items()},
     value="DEV BOARD LEFT  1x22 socket", fp="sfcm:PinSocket_1x22_P2.54mm_DevBoard", lcsc="C7499337",
     ref_at=(63.5, 127), val_at=(63.5, 129.54))
part("J9", "Connector_Generic:Conn_01x22", 121.92, 157.48, {str(k): right.get(k) for k in range(1, 23)}, mirror=True,
     value="DEV BOARD RIGHT  1x22 socket", fp="sfcm:PinSocket_1x22_P2.54mm_DevBoard", lcsc="C7499337",
     ref_at=(121.92, 127), val_at=(121.92, 129.54))
lnames = ["3V3", "3V3", "RST", "4", "5", "6", "7", "15", "16", "17", "18", "8", "3", "46", "9", "10", "11", "12", "13", "14", "5V", "G"]
rnames = ["G", "TX/43", "RX/44", "1", "2", "42", "41", "40", "39", "38", "37", "36", "35", "0", "45", "48", "47", "21", "20", "19", "G", "G"]
for i, (a, b) in enumerate(zip(lnames, rnames)):
    y = 132.08 + i * 2.54
    T(a, 68.58, y + 0.5, 1.0, False)
    T(b, 109.22, y + 0.5, 1.0, False)

# ============================================================================= D  RS-485
T("D  RS-485  GM3085E", 160.02, 106.68)
T("Rows meet at the controller: one short bus. One 120R termination here (JP1 bridged), none on the modules.", 160.02, 110.49, 1.0, False)
T("Fail-safe bias R6/R7: idle A-B = 3.3 x 120 / (390 + 390 + 120) = 0.44 V.", 160.02, 113.03, 1.0, False)
part("U3", "sfcm:GM3085E", 190.5, 142.24, {
    "1": "RS485_RX", "2": "RS485_DE", "3": "RS485_DE", "4": "RS485_TX", "5": "GND",
    "6": "RS485_A", "7": "RS485_B", "8": "+3V3"},
    value="GM3085E", fp="Package_SO:SOIC-8_3.9x4.9mm_P1.27mm", lcsc="C269864",
    ref_at=(193.04, 124.46), val_at=(193.04, 127), justify="left")
C("C8", 218.44, 129.54, "+3V3", "GND", "100n", LCSC["c100n"])
R("R4", 149.86, 165.1, "RS485_DE", "GND", "100k", LCSC["r100k"])
R("R5", 149.86, 129.54, "+3V3", "RS485_RX", "10k", LCSC["r10k"])
R("R6", 236.22, 132.08, "+3V3", "RS485_A", "390R", LCSC["r390"])
R("R7", 236.22, 162.56, "RS485_B", "GND", "390R", LCSC["r390"])
R("R8", 251.46, 142.24, "RS485_A", "TERM_B", "120R", LCSC["r120"])
part("JP1", "Jumper:SolderJumper_2_Bridged", 266.7, 157.48, {"1": "TERM_B", "2": "RS485_B"},
     value="TERM (cut = off)", fp="Jumper:SolderJumper-2_P1.3mm_Bridged_RoundedPad1.0x1.5mm",
     ref_at=(266.7, 152.4), val_at=(266.7, 162.56), in_bom=False)

# ============================================================================= E  ENUM
T("E  ENUM", 289.56, 106.68)
T("GPIO7 drives the shared ENUM wire to pin 5 of every row through R10.", 289.56, 110.49, 1.0, False)
T("D6 clamps the GPIO side: 12 V on a reversed lead puts ~8.4 mA into it.", 289.56, 113.03, 1.0, False)
T("R9 holds ENUM low through boot. v0.3+ modules at the row heads.", 289.56, 115.57, 1.0, False)
R("R9", 294.64, 142.24, "ENUM_GPIO", "GND", "100k", LCSC["r100k"])
R("R10", 320.04, 132.08, "ENUM_GPIO", "ENUM", "1k", LCSC["r1k"], horizontal=True)
part("D6", "Diode:BAT54S", 340.36, 147.32, {"1": "GND", "2": "+3V3", "3": "ENUM_GPIO"},
     value="BAT54S", fp="Package_TO_SOT_SMD:SOT-23", lcsc="C7420333", ref_at=(345.44, 142.24), val_at=(345.44, 144.78),
     justify="left")

# ============================================================================= F  module power switch
T("F  MODULE POWER SWITCH  (soft start, fast turn-off, over-current latch)", 20.32, 200.66)
T("MOD_EN_REQ (GPIO2, output only) drives the enable node MOD_EN through R18; R13 holds the rows off through boot. Q3 on pulls Q2's gate down", 20.32, 204.47, 1.0, False)
T("through R12: Vgs ~ -6 V; C9 (gate-drain) sets the Miller ramp, C12 holds the gate at the source on plug-in. Q3 off: X (Q3_D) rises to ~2.5 V,", 20.32, 207.01, 1.0, False)
T("Q5 then Q4 turn on and clamp Q2's gate to its source within ~1-3 ms (non-regenerative). The INA226 ALERT (G) pulls MOD_EN low on over-current.", 20.32, 209.55, 1.0, False)
T("TRIP_SENSE reads X through R27: high while GPIO2 requests power = tripped. Any setting of GPIO10 can only push the switch toward off.", 20.32, 212.09, 1.0, False)
part("Q2", "sfcm:AOD4185", 45.72, 238.76, {"3": "+12V", "2": "+12V_MOD", "1": "Q2_GATE"}, 270,
     value="AOD4185", fp="Package_TO_SOT_SMD:TO-252-2", lcsc="C400894", ref_at=(40.64, 248.92), val_at=(49.53, 248.92))
R("R11", 71.12, 238.76, "+12V", "Q2_GATE", "100k", LCSC["r100k"])
C("C12", 83.82, 238.76, "+12V", "Q2_GATE", "10u 50V", LCSC["c10u50"], fp=C1206)
C("C9", 99.06, 238.76, "Q2_GATE", "+12V_MOD", "470n 25V", LCSC["c470n"])
R("R12", 71.12, 264.16, "Q2_GATE", "Q3_D", "100k", LCSC["r100k"])
part("Q3", "Transistor_FET:AO3400A", 96.52, 274.32, {"3": "Q3_D", "2": "GND", "1": "MOD_EN"},
     value="AO3400A", fp="Package_TO_SOT_SMD:SOT-23", lcsc="C20917", ref_at=(101.6, 269.24), val_at=(101.6, 271.78), justify="left")
R("R13", 76.2, 287.02, "MOD_EN", "GND", "100k", LCSC["r100k"])
R("R18", 50.8, 274.32, "MOD_EN_REQ", "MOD_EN", "4.7k", LCSC["r4k7"], horizontal=True)
R("R23", 121.92, 238.76, "+12V", "Q3_D", "51k", LCSC["r51k"])
R("R24", 121.92, 264.16, "Q3_D", "GND", "10k", LCSC["r10k"])
R("R26", 142.24, 251.46, "Q3_D", "Q5_B", "51k", LCSC["r51k"], horizontal=True)
part("Q5", "sfcm:MMBT3904", 162.56, 261.62, {"1": "Q5_B", "2": "GND", "3": "Q4_B"},
     value="MMBT3904", fp="Package_TO_SOT_SMD:SOT-23", lcsc="C20526", ref_at=(167.64, 256.54), val_at=(167.64, 259.08), justify="left")
R("R25", 180.34, 228.6, "+12V", "Q4_B", "51k", LCSC["r51k"])
part("Q4", "sfcm:MMBT3906", 198.12, 241.3, {"1": "Q4_B", "2": "+12V", "3": "Q2_GATE"},
     value="MMBT3906", fp="Package_TO_SOT_SMD:SOT-23", lcsc="C7420354", ref_at=(203.2, 236.22), val_at=(203.2, 238.76), justify="left")
R("R27", 142.24, 279.4, "Q3_D", "TRIP_SENSE", "100k", LCSC["r100k"], horizontal=True)
C("C16", 162.56, 287.02, "TRIP_SENSE", "GND", "10n", LCSC["c10n"])
C("C10", 223.52, 238.76, "+12V_MOD", "GND", "10u 50V", LCSC["c10u50"], fp=C1206)
R("R28", 238.76, 238.76, "+12V_MOD", "GND", "1k 1206", LCSC["r1k_1206"], fp=R1206)
R("R14", 254.0, 238.76, "+12V_MOD", "MOD_LED_A", "10k", LCSC["r10k"])
two("D3", "Device:LED", 266.7, 261.62, "GND", "MOD_LED_A", "LED red MOD", "LED_SMD:LED_0603_1608Metric", "C2286", horizontal=True, flip=True)
R("R15", 223.52, 269.24, "+12V_MOD", "MOD_SENSE", "470k", LCSC["r470k"])
R("R16", 223.52, 289.56, "MOD_SENSE", "GND", "47k", LCSC["r47k"])
C("C11", 238.76, 289.56, "MOD_SENSE", "GND", "100n", LCSC["c100n"])
T("MOD_SENSE = +12V_MOD x 47k / 517k: 1.09 V at 12 V (ADC 6 dB)", 210.82, 304.8, 1.0, False)

# ============================================================================= G  INA226 current monitor + latch
T("G  CURRENT MONITOR + OVER-CURRENT LATCH  INA226 (I2C 0x40)", 289.56, 200.66)
T("Shunt over-limit alert, latched, active low: limit 4.9 A (3920 counts at 2.5 uV), averaging 4. ALERT (open drain) pulls MOD_EN low", 289.56, 204.47, 1.0, False)
T("against R18 and the switch turns off; it stays latched until the firmware clears it (GPIO2 low first). Vbus = +12V_PROT (shunt input side).", 289.56, 207.01, 1.0, False)
R("R29", 304.8, 236.22, "SH_P", "INA_INP", "10R", LCSC["r10"], horizontal=True)
R("R30", 304.8, 251.46, "SH_N", "INA_INN", "10R", LCSC["r10"], horizontal=True)
C("C15", 322.58, 243.84, "INA_INP", "INA_INN", "100n", LCSC["c100n"])
R("R31", 304.8, 266.7, "+12V_PROT", "INA_VBUS", "10R", LCSC["r10"], horizontal=True)
part("U2", "Sensor_Energy:INA226", 355.6, 243.84, {
    "1": "GND", "2": "GND", "3": "MOD_EN", "4": "I2C_SDA", "5": "I2C_SCL", "6": "+3V3", "7": "GND",
    "8": "INA_VBUS", "9": "INA_INN", "10": "INA_INP"},
    value="INA226AIDGSR", fp="sfcm:MSOP-10_3x3mm_P0.5mm_Pad0.30", lcsc="C49851",
    ref_at=(360.68, 226.06), val_at=(360.68, 228.6), justify="left")
C("C14", 383.54, 231.14, "+3V3", "GND", "100n", LCSC["c100n"])

# ============================================================================= H  row outputs
T("H  ROW OUTPUTS  (up to 48 x 33 mm modules, any split up to 16 per row)", 20.32, 312.42)
T("All four carry the same bus and ENUM; +12V_MOD is fused per row (3 A hold / 6 A trip, resets when cool). Unused outputs stay empty.", 20.32, 316.23, 1.0, False)
T("Pinout = the module's J1: 1 +12V  2 GND  3 A  4 B  5 ENUM. Each lead goes to the row's first module (keyed harness).", 20.32, 318.77, 1.0, False)
for i in range(4):
    x = 30.48 + i * 50.8
    two(f"F{i + 1}", "Device:Polyfuse", x, 340.36, "+12V_MOD", f"ROW{i + 1}_12V", "3A hold 24V", "Fuse:Fuse_1812_4532Metric", "C7500481")
    part(f"J{i + 2}", "Connector_Generic:Conn_01x05", x + 22.86, 353.06,
         {"1": f"ROW{i + 1}_12V", "2": "GND", "3": "RS485_A", "4": "RS485_B", "5": "ENUM"}, mirror=True, stubs={"2": 15.24},
         value=f"ROW {i + 1}  2.54 screw", fp="sfcm:TerminalBlock_DB125-2.54-5P",
         lcsc="C918123", ref_at=(x + 22.86, 342.9), val_at=(x + 22.86, 363.22))

# ============================================================================= I  board ID, LEDs, I2C, expansion, test points
T("I  BOARD ID / STATUS LED / I2C PULL-UPS / TEST POINTS", 238.76, 312.42)
T("BOARD_ID: R17 pulls GPIO3 high = controller-direct (left open on controller-rail). Status LED on GPIO15 as on controller-rail;", 238.76, 316.23, 1.0, False)
T("the dev board's own LED shows 3V3. Test points are bare pads on the back of the board.", 238.76, 318.77, 1.0, False)
R("R17", 243.84, 337.82, "+3V3", "BOARD_ID", "4.7k", LCSC["r4k7"])
R("R19", 264.16, 335.28, "LED_STATUS", "LED_STATUS_A", "1k", LCSC["r1k"], horizontal=True)
two("D4", "Device:LED", 304.8, 335.28, "GND", "LED_STATUS_A", "LED red STATUS", "LED_SMD:LED_0603_1608Metric", "C2286", horizontal=True, flip=True)
R("R21", 325.12, 337.82, "+3V3", "I2C_SDA", "4.7k", LCSC["r4k7"])
R("R22", 337.82, 337.82, "+3V3", "I2C_SCL", "4.7k", LCSC["r4k7"])
for i, net in enumerate(("+12V", "+12V_MOD", "+5V", "+3V3", "GND", "+12V_PROT", "MOD_EN", "Q2_GATE")):
    x = 386.08 + i * 10.16
    part(f"TP{i + 1}", "Connector:TestPoint", x, 337.82, {"1": net}, value=net,
         fp="TestPoint:TestPoint_Pad_D1.5mm", ref_at=(x + 1.27, 332.74), hide_val=True, justify="left", in_bom=False)
for i in range(4):                                   # four M3 holes (gen_board.HOLES)
    x = 386.08 + i * 10.16
    part(f"H{i + 1}", "Mechanical:MountingHole", x, 360.68, {}, value="M3", fp="sfcm:MountingHole_M3_Head5.5",
         ref_at=(x, 356.87), hide_val=True, in_bom=False)

# ============================================================================= power flags
T("PWR_FLAG", 467.36, 350.52, 1.2, False)
for i, net in enumerate(("+12V_JACK", "+12V_IN", "+12V_PROT", "+12V", "+12V_MOD", "+5V_BUCK", "+5V", "+3V3", "GND")):
    x = 467.36 + i * 12.7
    npwr[0] += 1
    part(f"#FLG{i + 1:02d}", "power:PWR_FLAG", x, 365.76, {"1": net}, value="PWR_FLAG", hide_ref=True,
         val_at=(x, 360.68), in_bom=False)

T("Split-flap controller-direct v0.1  -  per design/DESIGN-1.md  -  generated by scripts/gen_schematic.py, do not hand-edit", 20.32, 20.32, 2.0)
T("Up to 48 x 33 mm modules on four fused row outputs, one 12 V barrel input, ESP32-S3 dev board. Single sheet; power symbols are global rails, labels are sheet-local.", 20.32, 24.13, 1.2, False)


# ============================================================================= emit
def prop(name, value, at, hide=False, justify=None, size=1.27, angle=0):
    j = f"\n\t\t\t\t(justify {justify})" if justify else ""
    h = "\n\t\t\t(hide yes)" if hide else ""
    return (f'\n\t\t(property "{name}" "{value}"\n\t\t\t(at {f(at[0])} {f(at[1])} {angle}){h}\n\t\t\t(show_name no)'
            f'\n\t\t\t(do_not_autoplace no)\n\t\t\t(effects\n\t\t\t\t(font\n\t\t\t\t\t(size {size} {size})\n\t\t\t\t){j}\n\t\t\t)\n\t\t)')


def emit_symbol(s):
    x, y = s["x"], s["y"]
    mirror = "\n\t\t(mirror y)" if s["mirror"] else ""
    ra = s["ref_at"] or (x, y - 2.54)
    va = s["val_at"] or (x, y + 2.54)
    out = (f'\n\t(symbol\n\t\t(lib_id "{s["lib"]}")\n\t\t(at {f(x)} {f(y)} {s["rot"]}){mirror}\n\t\t(unit 1)\n\t\t(body_style 1)'
           f'\n\t\t(exclude_from_sim no)\n\t\t(in_bom {"yes" if s["in_bom"] else "no"})\n\t\t(on_board yes)\n\t\t(in_pos_files yes)'
           f'\n\t\t(dnp {"yes" if s["dnp"] else "no"})\n\t\t(uuid "{sym_uuid(s["ref"])}")')
    ang = 90 if s["rot"] in (90, 270) else 0      # keeps the text horizontal on a rotated symbol
    out += prop("Reference", s["ref"], ra, hide=s["hide_ref"], justify=s["justify"], angle=ang)
    out += prop("Value", s["value"], va, hide=s["hide_val"], justify=s["justify"], angle=ang)
    out += prop("Footprint", s["fp"], (x, y), hide=True)
    out += prop("Datasheet", "", (x, y), hide=True)
    for k, v in s["props"].items():
        out += prop(k, v, (x, y), hide=True)
    for num in symlib.pins(s["lib"]):
        out += f'\n\t\t(pin "{num}"\n\t\t\t(uuid "{uid()}")\n\t\t)'
    out += (f'\n\t\t(instances\n\t\t\t(project "{NAME}"\n\t\t\t\t(path "/{ROOT_UUID}"\n\t\t\t\t\t(reference "{s["ref"]}")'
            f'\n\t\t\t\t\t(unit 1)\n\t\t\t\t)\n\t\t\t)\n\t\t)\n\t)')
    return out


def main():
    used = sorted({s["lib"] for s in symbols})
    libblk = "(lib_symbols" + "".join("\n\t\t" + symlib.flat_symbol(l) for l in used) + "\n\t)"
    out = io.StringIO()
    out.write('(kicad_sch\n\t(version 20260101)\n\t(generator "eeschema")\n\t(generator_version "10.0")\n')
    out.write(f'\t(uuid "{ROOT_UUID}")\n\t(paper "A2")\n')
    out.write('\t(title_block\n\t\t(title "Split-flap controller-direct v0.1")\n\t\t(date "2026-12-14")\n\t\t(rev "0.1")\n'
              '\t\t(company "Split-Flap Display")\n\t\t(comment 1 "Per design/DESIGN-1.md; generated by scripts/gen_schematic.py")\n\t)\n')
    out.write("\t" + libblk + "\n")
    for p in ncs:
        out.write(f'\t(no_connect\n\t\t(at {f(p[0])} {f(p[1])})\n\t\t(uuid "{uid()}")\n\t)\n')
    for a, b in wires:
        out.write(f'\t(wire\n\t\t(pts\n\t\t\t(xy {f(a[0])} {f(a[1])}) (xy {f(b[0])} {f(b[1])})\n\t\t)\n\t\t(stroke\n\t\t\t(width 0)\n\t\t\t(type default)\n\t\t)\n\t\t(uuid "{uid()}")\n\t)\n')
    for txt, x, y, size, bold in texts:
        b = " bold" if bold else ""
        out.write(f'\t(text "{txt}"\n\t\t(exclude_from_sim no)\n\t\t(at {f(x)} {f(y)} 0)\n\t\t(effects\n\t\t\t(font\n\t\t\t\t(size {size} {size}){b}\n\t\t\t)\n\t\t\t(justify left bottom)\n\t\t)\n\t\t(uuid "{uid()}")\n\t)\n')
    for name, p, rot in labels:
        j = "right bottom" if rot == 180 else "left bottom"
        out.write(f'\t(label "{name}"\n\t\t(at {f(p[0])} {f(p[1])} {rot})\n\t\t(effects\n\t\t\t(font\n\t\t\t\t(size 1.27 1.27)\n\t\t\t)\n\t\t\t(justify {j})\n\t\t)\n\t\t(uuid "{uid()}")\n\t)\n')
    for s in symbols:
        out.write(emit_symbol(s) + "\n")
    out.write('\t(sheet_instances\n\t\t(path "/"\n\t\t\t(page "1")\n\t\t)\n\t)\n\t(embedded_fonts no)\n)\n')
    io.open(SCH, "w", encoding="utf-8").write(out.getvalue())
    nets = {}
    for n, _, _ in labels:
        nets[n] = nets.get(n, 0) + 1
    lonely = [n for n, c in nets.items() if c < 2]
    print(f"wrote {SCH}: {len([s for s in symbols if not s['ref'].startswith('#')])} parts, "
          f"{len(wires)} stubs, {len(labels)} labels, {len(ncs)} NC")
    if lonely:
        print("WARNING labels used once:", lonely)


if __name__ == "__main__":
    main()
