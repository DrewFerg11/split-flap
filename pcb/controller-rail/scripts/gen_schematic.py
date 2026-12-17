"""Generate split-flap-controller-rail.kicad_sch per design/DESIGN-1.md.

    python gen_schematic.py

Every pin gets a short stub ending in a net label or a power symbol, so connectivity is
explicit and a symbol can move without re-drawing wires. Pin positions come from KiCad's own
symbol libraries (symlib.py). Symbol UUIDs are computed from the reference, so the PCB's
footprint links survive a regeneration.
"""
import io, math, os, uuid
import symlib

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
NAME = "split-flap-controller-rail"
SCH = os.path.join(PROJ, NAME + ".kicad_sch")
LIB = os.path.join(PROJ, NAME + ".kicad_sym")
ROOT_UUID = "8e3f2b71-6a4d-4c19-b0e2-5d7a91c3f640"
STOCK_POWER = ("GND", "+3V3", "+5V", "+12V")
CUSTOM_POWER = ("+12V_IN", "+12V_FUSED", "+5V_BUCK")
POWER_NETS = set(STOCK_POWER + CUSTOM_POWER)
STUB = 2.54


def uid():
    return str(uuid.uuid4())


def sym_uuid(ref):
    return str(uuid.uuid5(uuid.UUID(ROOT_UUID), "sfct-symbol:" + ref))


def f(v):
    s = f"{v:.2f}".rstrip('0').rstrip('.')
    return s if s != "-0" else "0"


# ----------------------------------------------------------------------------- project symbols
def write_project_lib():
    """split-flap-controller-rail.kicad_sym (library sfct): +12V_IN / +12V_FUSED / +5V_BUCK (from power:+12V) and GM3085E."""
    base = symlib.raw_symbol("power", "+12V")
    syms = "".join("\n\t" + base.replace("+12V", n) for n in CUSTOM_POWER)
    # GM3085E: KiCad's MAX3485 (same pinout) flattened into a plain symbol, as on the module board.
    # The stock MAX3485 symbol comes from the LTC2850xS8 library entry and always trips ERC's lib_symbol_mismatch.
    rs = symlib.flat_symbol("Interface_UART:MAX3485").replace('(symbol "Interface_UART:MAX3485"', '(symbol "GM3085E"', 1)
    rs = rs.replace('(symbol "MAX3485_', '(symbol "GM3085E_')
    rs = rs.replace('(property "Value" "MAX3485"', '(property "Value" "GM3085E"', 1)
    rs = rs.replace('(property "Footprint" ""', '(property "Footprint" "Package_SO:SOIC-8_3.9x4.9mm_P1.27mm"', 1)
    syms += "\n\t" + rs
    io.open(LIB, "w", encoding="utf-8").write(
        '(kicad_symbol_lib\n\t(version 20251024)\n\t(generator "gen_schematic.py")\n\t(generator_version "10.0")'
        + syms + "\n)\n")
    symlib.PROJECT_LIBS["sfct"] = LIB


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
    lib = ("power:" if net in STOCK_POWER else "sfct:") + net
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


def conn(ref, pin, net):
    """Stub from a pin, ending in a label or power symbol. None = no-connect."""
    x, y, dx, dy = pinpos[(ref, str(pin))]
    if net is None:
        ncs.append((x, y))
        return
    e = (x + dx * STUB, y + dy * STUB)
    wires.append(((x, y), e))
    if net in POWER_NETS:
        power(net, e[0], e[1], (dx, dy))
    else:
        rot = 180 if dx < 0 else 0
        labels.append((net, e, rot))


def part(ref, lib, x, y, nets, rot=0, **kw):
    """Place a symbol and connect its pins: nets = {pin: net}."""
    sym(ref, lib, x, y, rot, **kw)
    for pin, net in nets.items():
        conn(ref, pin, net)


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
LCSC = dict(r100k="C25803", r13k="C22797", r10k="C25804", r4k7="C23162", r1k="C21190", r390="C23151",
            r120="C22787", r100="C22775", r10="C22859",
            c100n="C14663", c75p="C1681", c1u="C15849", c10u="C19702", c10u50="C13585", c22u25="C12891")


def R(ref, x, y, a, b, val, lcsc, **kw):
    two(ref, "Device:R", x, y, a, b, val, R0603, lcsc, **kw)


def C(ref, x, y, a, b, val, lcsc, fp=C0603, **kw):
    two(ref, "Device:C", x, y, a, b, val, fp, lcsc, **kw)


# ============================================================================= A  12 V input + protection
T("A  12 V INPUT + PROTECTION", 20.32, 30.48)
T("J1 = 12 V from the PSU (the controller's own pair of leads). Module power runs on the rail's bus, not through this board.", 20.32, 34.29, 1.0, False)
T("F1 covers the controller and the bench port (J5). Q1: drain to F1, source to +12V (reverse-polarity block).", 20.32, 36.83, 1.0, False)
part("J1", "Connector_Generic:Conn_01x02", 33.02, 55.88, {"1": "+12V_IN", "2": "GND"}, mirror=True,
     value="12V IN  5.08 screw", fp="TerminalBlock_Phoenix:TerminalBlock_Phoenix_MKDS-1,5-2-5.08_1x02_P5.08mm_Horizontal",
     lcsc="C8465", ref_at=(33.02, 48.26), val_at=(33.02, 63.5))
two("F1", "Device:Polyfuse", 58.42, 55.88, "+12V_IN", "+12V_FUSED", "2A hold 33V", "Fuse:Fuse_1812_4532Metric", "C7433877")
part("Q1", "Transistor_FET:AO3401A", 88.9, 55.88, {"3": "+12V_FUSED", "2": "+12V", "1": "Q1_GATE"}, 90,
     value="AO3401A", fp="Package_TO_SOT_SMD:SOT-23", lcsc="C15127", ref_at=(83.82, 48.26), val_at=(92.71, 48.26))
# DZ1 clamps Vgs: cathode on SOURCE (+12V), anode on the gate
two("DZ1", "Device:D_Zener", 116.84, 55.88, "+12V", "Q1_GATE", "MM1Z10 10V", "Diode_SMD:D_SOD-123", "C107591")
R("R1", 116.84, 76.2, "Q1_GATE", "GND", "100k", LCSC["r100k"])
two("D1", "Diode:SMAJ15A", 134.62, 55.88, "+12V", "GND", "SMAJ15A", "Diode_SMD:D_SMA", "C19077535")
C("C1", 152.4, 55.88, "+12V", "GND", "10u 50V", LCSC["c10u50"], fp=C1206)
C("C2", 167.64, 55.88, "+12V", "GND", "100n 50V", LCSC["c100n"])

# ============================================================================= B  5 V buck
T("B  5 V BUCK  TPS54202 (4.5-28 V in, 2 A, 500 kHz, internal compensation)", 187.96, 30.48)
T("VOUT = 0.596 x (1 + R2/R3) = 0.596 x (1 + 100k/13k) = 5.18 V; about 4.8 V at the dev board after D2. C12 75 pF across R2 = TI's feedforward for ceramic output caps.", 187.96, 34.29, 1.0, False)
T("EN floats = enabled (internal pull-up). D2 stops USB 5 V from the dev board back-feeding the buck.", 187.96, 36.83, 1.0, False)
part("U1", "Regulator_Switching:TPS54202DDC", 218.44, 58.42, {
    "1": "GND", "2": "BUCK_SW", "3": "+12V", "4": "BUCK_FB", "5": None, "6": "BUCK_BOOT"},
    value="TPS54202DDCR", fp="Package_TO_SOT_SMD:SOT-23-6", lcsc="C191884",
    ref_at=(220.98, 45.72), val_at=(220.98, 48.26), justify="left")
C("C3", 246.38, 50.8, "BUCK_BOOT", "BUCK_SW", "100n", LCSC["c100n"])
two("L1", "Device:L", 261.62, 71.12, "BUCK_SW", "+5V_BUCK", "10u 2.4A", "Inductor_SMD:L_Changjiang_FNR4030S", "C167879", horizontal=True)
R("R2", 284.48, 53.34, "+5V_BUCK", "BUCK_FB", "100k 1%", LCSC["r100k"])
R("R3", 284.48, 73.66, "BUCK_FB", "GND", "13k 1%", LCSC["r13k"])
C("C12", 270.51, 53.34, "+5V_BUCK", "BUCK_FB", "75p C0G", LCSC["c75p"])      # feedforward across R2 (TI 5 V reference design)
C("C4", 304.8, 63.5, "+5V_BUCK", "GND", "22u 25V", LCSC["c22u25"], fp=C1206)
C("C5", 322.58, 63.5, "+5V_BUCK", "GND", "22u 25V", LCSC["c22u25"], fp=C1206)
two("D2", "Device:D_Schottky", 347.98, 55.88, "+5V", "+5V_BUCK", "SS34", "Diode_SMD:D_SMA", "C8678", horizontal=True)
C("C6", 370.84, 63.5, "+5V", "GND", "10u 10V", LCSC["c10u"])

# ============================================================================= C  ESP32-S3 dev board
T("C  ESP32-S3-DevKitC-1 (N16R8) in two 1x22 sockets", 20.32, 106.68)
T("Pin names as printed on the DevKitC-1 (USB ports at the pin 22 end). The dev board's own LDO makes +3V3; this board feeds its 5V pin.", 20.32, 110.49, 1.0, False)
T("Bus pins match firmware/controller env s3: UART1 RX GPIO5, TX GPIO6, DE+RE GPIO4, ENUM GPIO7. I2C on GPIO8/9. Panel: NEXT GPIO16, DO GPIO18, LED1 GPIO1, LED2 GPIO14, spare GPIO2/21, RESET = EN.", 20.32, 113.03, 1.0, False)
T("Not used: GPIO35-37 (octal PSRAM on N16R8), GPIO19/20 (USB), GPIO43/44 (USB-UART), straps GPIO0/3/45/46.", 20.32, 115.57, 1.0, False)
left = {1: "+3V3", 2: "+3V3", 3: "ESP_EN", 4: "RS485_DE", 5: "RS485_RX", 6: "RS485_TX", 7: "ENUM_GPIO",
        8: "LED_STATUS", 9: "BTN_SETUP", 10: "INA_ALERT", 11: "BTN_2", 12: "I2C_SDA", 13: None, 14: None,
        15: "I2C_SCL", 16: "EXP_IO10", 17: "EXP_IO11", 18: "EXP_IO12", 19: "EXP_IO13", 20: "PANEL_LED2_GPIO", 21: "+5V", 22: "GND"}
right = {1: "GND", 4: "PANEL_LED1_GPIO", 5: "PANEL_SPARE1", 6: "FAN_GPIO", 7: "EXP_IO41", 8: "EXP_IO40", 9: "EXP_IO39",
         10: "EXP_IO38", 16: "EXP_IO48", 17: "EXP_IO47", 18: "PANEL_SPARE2", 21: "GND", 22: "GND"}
part("J2", "Connector_Generic:Conn_01x22", 63.5, 157.48, {str(k): v for k, v in left.items()},
     value="DevKit LEFT  1x22 socket", fp="Connector_PinSocket_2.54mm:PinSocket_1x22_P2.54mm_Vertical",
     lcsc="C7499337", ref_at=(63.5, 127), val_at=(63.5, 129.54))
part("J3", "Connector_Generic:Conn_01x22", 116.84, 157.48, {str(k): right.get(k) for k in range(1, 23)}, mirror=True,
     value="DevKit RIGHT  1x22 socket", fp="Connector_PinSocket_2.54mm:PinSocket_1x22_P2.54mm_Vertical",
     lcsc="C7499337", ref_at=(116.84, 127), val_at=(116.84, 129.54))
lnames = ["3V3", "3V3", "RST", "4", "5", "6", "7", "15", "16", "17", "18", "8", "3", "46", "9", "10", "11", "12", "13", "14", "5V", "G"]
rnames = ["G", "TX/43", "RX/44", "1", "2", "42", "41", "40", "39", "38", "37", "36", "35", "0", "45", "48", "47", "21", "20", "19", "G", "G"]
for i, (a, b) in enumerate(zip(lnames, rnames)):
    y = 132.08 + i * 2.54
    T(a, 68.58, y + 0.5, 1.0, False)
    T(b, 104.14, y + 0.5, 1.0, False)

# ============================================================================= D  RS-485
T("D  RS-485  GM3085E (same transceiver as the module board)", 160.02, 106.68)
T("The controller is one end of the trunk: 120R termination (JP1, bridged; cut to remove) and the bus's only fail-safe bias (R6/R7).", 160.02, 110.49, 1.0, False)
T("Idle A-B with both ends terminated: 3.3 x 60 / (390 + 390 + 60) = 0.24 V (receivers need 0.2 V). D3 SM712 clamps -7/+12 V.", 160.02, 113.03, 1.0, False)
part("U3", "sfct:GM3085E", 193.04, 142.24, {
    "1": "RS485_RX", "2": "RS485_DE", "3": "RS485_DE", "4": "RS485_TX", "5": "GND",
    "6": "RS485_A", "7": "RS485_B", "8": "+3V3"},
    value="GM3085E", fp="Package_SO:SOIC-8_3.9x4.9mm_P1.27mm", lcsc="C269864",
    ref_at=(195.58, 124.46), val_at=(195.58, 127), justify="left")
C("C7", 220.98, 129.54, "+3V3", "GND", "100n", LCSC["c100n"])
R("R4", 167.64, 165.1, "RS485_DE", "GND", "100k", LCSC["r100k"])
R("R5", 167.64, 129.54, "+3V3", "RS485_RX", "10k", LCSC["r10k"])
R("R6", 238.76, 132.08, "+3V3", "RS485_A", "390R", LCSC["r390"])
R("R7", 238.76, 162.56, "RS485_B", "GND", "390R", LCSC["r390"])
R("R8", 256.54, 142.24, "RS485_A", "TERM_B", "120R", LCSC["r120"])
part("JP1", "Jumper:SolderJumper_2_Bridged", 271.78, 157.48, {"1": "TERM_B", "2": "RS485_B"},
     value="TERM (cut = off)", fp="Jumper:SolderJumper-2_P1.3mm_Bridged_RoundedPad1.0x1.5mm",
     ref_at=(271.78, 152.4), val_at=(271.78, 162.56), in_bom=False)
part("D3", "Diode:SM712_SOT23", 294.64, 142.24, {"1": "RS485_A", "2": "RS485_B", "3": "GND"},
     value="SM712", fp="Package_TO_SOT_SMD:SOT-23", lcsc="C7420375", ref_at=(299.72, 132.08), val_at=(299.72, 134.62),
     justify="left")

# ============================================================================= F  trunk + bench connectors
T("F  TRUNK + BENCH", 320.04, 106.68)
T("J4 -> the rail: GND, A, B, ENUM (rail order without 12 V).", 320.04, 110.49, 1.0, False)
T("J5 = bench port, same pinout as a module's J2 socket: dupont leads to a module or a row (12 V via F1).", 320.04, 113.03, 1.0, False)
part("J4", "Connector_Generic:Conn_01x04", 340.36, 132.08, {"1": "GND", "2": "RS485_A", "3": "RS485_B", "4": "ENUM"},
     mirror=True, value="TRUNK  3.5 screw", fp="TerminalBlock_Phoenix:TerminalBlock_Phoenix_PT-1,5-4-3.5-H_1x04_P3.50mm_Horizontal",
     lcsc="C2757925", ref_at=(340.36, 124.46), val_at=(340.36, 142.24))
part("J5", "Connector_Generic:Conn_01x05", 340.36, 165.1, {"1": "+12V", "2": "GND", "3": "RS485_A", "4": "RS485_B", "5": "ENUM"},
     mirror=True, value="BENCH  5p socket", fp="Connector_PinSocket_2.54mm:PinSocket_1x05_P2.54mm_Vertical",
     lcsc="C7499325", ref_at=(340.36, 154.94), val_at=(340.36, 175.26))
T("Pinout: 1 +12V  2 GND  3 A  4 B  5 ENUM", 320.04, 182.88, 1.0, False)

# ============================================================================= E  ENUM driver
T("E  ENUM DRIVER  74LVC1G125", 20.32, 205.74)
T("One shared ENUM wire to pin 5 of every row (3.3 V logic).", 20.32, 209.55, 1.0, False)
T("U4 takes the long wire's faults instead of the ESP32. R9 holds", 20.32, 212.09, 1.0, False)
T("ENUM low while the ESP32 boots. Each row loads ~101k (1k +", 20.32, 214.63, 1.0, False)
T("100k on the module): 21 rows ~ 4.8k, ENUM ~3.2 V at the module pin.", 20.32, 217.17, 1.0, False)
part("U4", "74xGxx:74LVC1G125", 50.8, 238.76, {"1": "GND", "2": "ENUM_GPIO", "3": "GND", "4": "ENUM_BUF", "5": "+3V3"},
     value="74LVC1G125", fp="Package_TO_SOT_SMD:SOT-353_SC-70-5", lcsc="C12519",
     ref_at=(53.34, 226.06), val_at=(53.34, 228.6), justify="left")
R("R9", 25.4, 248.92, "ENUM_GPIO", "GND", "100k", LCSC["r100k"])
R("R10", 96.52, 238.76, "ENUM_BUF", "ENUM", "100R", LCSC["r100"], horizontal=True)
C("C8", 106.68, 228.6, "+3V3", "GND", "100n", LCSC["c100n"])

# ============================================================================= G  12 V monitor
T("G  12 V MONITOR  INA226 (I2C 0x40)", 111.76, 205.74)
T("Vbus = the controller's own +12V (R19: a thin net into the 0.5 mm-pitch pin). J6 takes the two sense leads of an optional shunt in the PSU's main 12 V lead", 111.76, 209.55, 1.0, False)
T("(e.g. 75 mV / 50 A): whole-display current. R11/R12 + C9 filter. Nothing on J6 = the inputs float: ignore the current.", 111.76, 212.09, 1.0, False)
part("J6", "Connector_Generic:Conn_01x02", 121.92, 236.22, {"1": "SHUNT_P", "2": "SHUNT_N"}, mirror=True,
     value="SHUNT  3.5 screw", fp="TerminalBlock_Phoenix:TerminalBlock_Phoenix_PT-1,5-2-3.5-H_1x02_P3.50mm_Horizontal",
     lcsc="C466970", ref_at=(121.92, 228.6), val_at=(121.92, 243.84))
R("R11", 142.24, 231.14, "SHUNT_P", "INA_INP", "10R", LCSC["r10"], horizontal=True)
R("R12", 142.24, 246.38, "SHUNT_N", "INA_INN", "10R", LCSC["r10"], horizontal=True)
C("C9", 160.02, 238.76, "INA_INP", "INA_INN", "100n", LCSC["c100n"])
part("U5", "Sensor_Energy:INA226", 193.04, 238.76, {
    "1": "GND", "2": "GND", "3": "INA_ALERT", "4": "I2C_SDA", "5": "I2C_SCL", "6": "+3V3", "7": "GND",
    "8": "INA_VBUS", "9": "INA_INN", "10": "INA_INP"},
    value="INA226AIDGSR", fp="Package_SO:MSOP-10_3x3mm_P0.5mm", lcsc="C49851",
    ref_at=(198.12, 220.98), val_at=(198.12, 223.52), justify="left")
C("C10", 220.98, 226.06, "+3V3", "GND", "100n", LCSC["c100n"])
R("R13", 220.98, 248.92, "+3V3", "INA_ALERT", "10k", LCSC["r10k"])
R("R19", 167.64, 254, "+12V", "INA_VBUS", "10R", LCSC["r10"], horizontal=True)

# ============================================================================= H  status, button, display, expansion
T("H  STATUS LED / SETUP BUTTON / FRONT PANEL / EXPANSION", 238.76, 205.74)
T("J7 PANEL (2x7 shrouded, ribbon to the enclosure's side panel, all optional): I2C OLED, NEXT (= SETUP, with SW1), DO and RESET", 238.76, 209.55, 1.0, False)
T("buttons to GND; LED1 alive, LED2 Wi-Fi (GPIO), LED3 12 V (hardware); resistors here. J8/J10: DNP pads under the dev board.", 238.76, 212.09, 1.0, False)
R("R14", 241.3, 220.98, "LED_STATUS", "LED_STATUS_A", "1k", LCSC["r1k"], horizontal=True)
two("D4", "Device:LED", 281.94, 220.98, "GND", "LED_STATUS_A", "LED red STATUS", "LED_SMD:LED_0603_1608Metric", "C2286", horizontal=True, flip=True)
R("R15", 241.3, 231.14, "+3V3", "PWR_LED_A", "1k", LCSC["r1k"], horizontal=True)
two("D5", "Device:LED", 281.94, 231.14, "GND", "PWR_LED_A", "LED red 3V3", "LED_SMD:LED_0603_1608Metric", "C2286", horizontal=True, flip=True)
two("SW1", "Switch:SW_Push", 320.04, 220.98, "BTN_SETUP", "GND", "SETUP", "Button_Switch_SMD:SW_Push_1P1T_XKB_TS-1187A", "C318884", horizontal=True)
R("R16", 340.36, 218.44, "+3V3", "BTN_SETUP", "10k", LCSC["r10k"])
C("C11", 353.06, 218.44, "BTN_SETUP", "GND", "100n", LCSC["c100n"])
R("R17", 368.3, 218.44, "+3V3", "I2C_SDA", "4.7k", LCSC["r4k7"])
R("R18", 381, 218.44, "+3V3", "I2C_SCL", "4.7k", LCSC["r4k7"])
part("J7", "Connector_Generic:Conn_02x07_Odd_Even", 312.42, 243.84, {
    "1": "+3V3", "2": "GND", "3": "I2C_SDA", "4": "I2C_SCL", "5": "PANEL_NEXT", "6": "PANEL_DO", "7": "PANEL_RESET",
    "8": "GND", "9": "PANEL_LED1", "10": "PANEL_LED2", "11": "PANEL_LED3", "12": "PANEL_SPARE1", "13": "PANEL_SPARE2",
    "14": "GND"},
    value="PANEL  2x7 shrouded", fp="Connector_IDC:IDC-Header_2x07_P2.54mm_Vertical", lcsc="C11215",
    ref_at=(312.42, 231.14), val_at=(312.42, 259.08))
T("J7: 1 3V3  2 GND  3 SDA  4 SCL  5 NEXT  6 DO  7 RESET  8 GND  9 LED1  10 LED2  11 LED3  12/13 spare  14 GND", 238.76, 214.63, 1.0, False)
R("R20", 337.82, 233.68, "+3V3", "BTN_2", "10k", LCSC["r10k"])
R("R23", 345.44, 243.84, "ESP_EN", "PANEL_RESET", "100R", LCSC["r100"], horizontal=True)
R("R27", 345.44, 251.46, "BTN_SETUP", "PANEL_NEXT", "100R", LCSC["r100"], horizontal=True)
R("R28", 345.44, 259.08, "BTN_2", "PANEL_DO", "100R", LCSC["r100"], horizontal=True)
R("R22", 398.78, 233.68, "PANEL_LED1_GPIO", "PANEL_LED1", "2.2k", "C4190", horizontal=True)
R("R21", 398.78, 243.84, "PANEL_LED2_GPIO", "PANEL_LED2", "2.2k", "C4190", horizontal=True)
R("R24", 398.78, 254.0, "+12V", "PANEL_LED3", "22k", "C31850", horizontal=True)
part("J8", "Connector_Generic:Conn_01x08", 241.3, 256.54, {"1": "+3V3", "2": "EXP_IO10", "3": "EXP_IO11", "4": "EXP_IO12",
                                                           "5": "EXP_IO13", "6": "EXP_IO48", "7": "+5V", "8": "GND"},
     mirror=True, value="EXP L (DNP pads)", fp="Connector_PinHeader_2.54mm:PinHeader_1x08_P2.54mm_Vertical", dnp=True,
     ref_at=(241.3, 243.84), val_at=(241.3, 269.24))
part("J10", "Connector_Generic:Conn_01x08", 274.32, 256.54, {"1": "+3V3", "2": "EXP_IO39", "3": "EXP_IO40", "4": "EXP_IO41",
                                                            "5": "EXP_IO47", "6": "EXP_IO38", "7": "+5V", "8": "GND"},
     mirror=True, value="EXP R (DNP pads)", fp="Connector_PinHeader_2.54mm:PinHeader_1x08_P2.54mm_Vertical", dnp=True,
     ref_at=(274.32, 243.84), val_at=(274.32, 269.24))
for i, net in enumerate(("+12V", "+5V", "+3V3", "RS485_A", "RS485_B", "ENUM", "GND")):
    x = 228.6 + i * 10.16
    part(f"TP{i + 1}", "Connector:TestPoint", x, 190.5, {"1": net}, value=net,
         fp="TestPoint:TestPoint_Pad_D1.5mm", ref_at=(x + 1.27, 185.42), hide_val=True, justify="left", in_bom=False)

# ============================================================================= fan
T("FAN  J9: optional 12 V fan (2-wire, <= 150 mA), low side switched, PWM from GPIO42", 127.0, 264.16, 1.0, True)
part("J9", "Connector_Generic:Conn_01x02", 132.08, 274.32, {"1": "+12V", "2": "FAN_N"}, mirror=True,
     value="FAN 12V", fp="Connector_PinHeader_2.54mm:PinHeader_1x02_P2.54mm_Vertical", lcsc="C492401",
     ref_at=(132.08, 269.24), val_at=(132.08, 279.4))
two("D6", "Device:D_Schottky", 149.86, 274.32, "+12V", "FAN_N", "SS34", "Diode_SMD:D_SMA", "C8678")
part("Q2", "Transistor_FET:AO3400A", 180.34, 274.32, {"3": "FAN_N", "2": "GND", "1": "FAN_G"},
     value="AO3400A", fp="Package_TO_SOT_SMD:SOT-23", lcsc="C20917", ref_at=(185.42, 269.24), val_at=(185.42, 271.78), justify="left")
R("R25", 165.1, 281.94, "FAN_GPIO", "FAN_G", "100R", LCSC["r100"], horizontal=True)
R("R26", 198.12, 279.4, "FAN_G", "GND", "100k", LCSC["r100k"])

# ============================================================================= mounting holes
for i in range(4):
    x = 337.82 + i * 10.16
    part(f"H{i + 1}", "Mechanical:MountingHole", x, 190.5, {}, value="M3", fp="MountingHole:MountingHole_3.2mm_M3",
         ref_at=(x, 186.69), hide_val=True, in_bom=False)

# ============================================================================= power flags
T("PWR_FLAG", 20.32, 264.16, 1.2, False)
for i, net in enumerate(("+12V_IN", "+12V_FUSED", "+12V", "+5V_BUCK", "+5V", "+3V3", "GND")):
    x = 22.86 + i * 15.24
    npwr[0] += 1
    part(f"#FLG{i + 1:02d}", "power:PWR_FLAG", x, 274.32, {"1": net}, value="PWR_FLAG", hide_ref=True,
         val_at=(x, 269.24), in_bom=False)

T("Split-flap controller-rail v0.2  -  per design/DESIGN-1.md  -  generated by scripts/gen_schematic.py, do not hand-edit", 20.32, 20.32, 2.0)
T("ESP32-S3 dev board carrier: RS-485 trunk end, ENUM driver, 12 V in, 12 V monitor. Single sheet; power symbols are global rails, labels are sheet-local.", 20.32, 24.13, 1.2, False)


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
    out.write('\t(title_block\n\t\t(title "Split-flap controller-rail v0.2")\n\t\t(date "2026-12-16")\n\t\t(rev "0.2")\n'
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
