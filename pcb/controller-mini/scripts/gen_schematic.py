"""Generate split-flap-controller-mini.kicad_sch per design/DESIGN-1.md.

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
NAME = "split-flap-controller-mini"
SCH = os.path.join(PROJ, NAME + ".kicad_sch")
LIB = os.path.join(PROJ, NAME + ".kicad_sym")
ROOT_UUID = "8d2f4a61-7c3e-4b9a-a0d5-1e6c9b7f3a24"
STOCK_POWER = ("GND", "+3V3", "VBUS")
CUSTOM_POWER = ("+12V_IN", "+12V_MOD", "+12V_OUT", "+12V_BUCK")
POWER_NETS = set(STOCK_POWER + CUSTOM_POWER)
STUB = 2.54
EFUSE_FP = "sfmn:Texas_RPW0010A_VQFN-HR-10_2x2mm_P0.45mm"


def uid():
    return str(uuid.uuid4())


def sym_uuid(ref):
    return str(uuid.uuid5(uuid.UUID(ROOT_UUID), "sfmn-symbol:" + ref))


def f(v):
    s = f"{v:.2f}".rstrip('0').rstrip('.')
    return s if s != "-0" else "0"


# ----------------------------------------------------------------------------- project symbols
def _pin(kind, x, y, ang, name, num):
    return (f'\n\t\t\t(pin {kind} line\n\t\t\t\t(at {f(x)} {f(y)} {ang})\n\t\t\t\t(length 2.54)'
            f'\n\t\t\t\t(name "{name}"\n\t\t\t\t\t(effects\n\t\t\t\t\t\t(font\n\t\t\t\t\t\t\t(size 1.27 1.27)\n\t\t\t\t\t\t)\n\t\t\t\t\t)\n\t\t\t\t)'
            f'\n\t\t\t\t(number "{num}"\n\t\t\t\t\t(effects\n\t\t\t\t\t\t(font\n\t\t\t\t\t\t\t(size 1.27 1.27)\n\t\t\t\t\t\t)\n\t\t\t\t\t)\n\t\t\t\t)\n\t\t\t)')


def _prop(name, val, y, hide=False):
    h = "\n\t\t\t(hide yes)" if hide else ""
    return (f'\n\t\t(property "{name}" "{val}"\n\t\t\t(at 0 {f(y)} 0){h}\n\t\t\t(effects\n\t\t\t\t(font\n\t\t\t\t\t(size 1.27 1.27)'
            f'\n\t\t\t\t)\n\t\t\t)\n\t\t)')


def efuse_symbol():
    """TPS259474L (eFuse, circuit breaker, latch-off, adjustable OVLO, PG/PGTH), RPW0010A pin numbers."""
    pins = [("power_in", -10.16, 7.62, 0, "IN", "5"), ("input", -10.16, 2.54, 0, "EN/UVLO", "1"),
            ("input", -10.16, 0, 0, "OVLO", "2"),
            ("power_out", 10.16, 7.62, 180, "OUT", "6"), ("open_collector", 10.16, 2.54, 180, "PG", "3"),
            ("input", 10.16, 0, 180, "PGTH", "4"), ("passive", 10.16, -2.54, 180, "DVDT", "7"),
            ("passive", 10.16, -5.08, 180, "ILM", "9"), ("passive", 10.16, -7.62, 180, "ITIMER", "10"),
            ("power_in", 0, -12.7, 90, "GND", "8")]
    s = ('(symbol "TPS259474L"\n\t\t(pin_names\n\t\t\t(offset 1.016)\n\t\t)\n\t\t(exclude_from_sim no)\n\t\t(in_bom yes)\n\t\t(on_board yes)'
         + _prop("Reference", "U", 11.43) + _prop("Value", "TPS259474L", -15.24)
         + _prop("Footprint", EFUSE_FP, -17.78, True) + _prop("Datasheet", "https://www.ti.com/lit/ds/symlink/tps25947.pdf", -20.32, True)
         + _prop("Description", "eFuse 2.7-23 V 5.5 A, circuit breaker, latch-off, adjustable OVLO, current monitor", -22.86, True)
         + '\n\t\t(symbol "TPS259474L_0_1"\n\t\t\t(rectangle\n\t\t\t\t(start -7.62 10.16)\n\t\t\t\t(end 7.62 -10.16)'
           '\n\t\t\t\t(stroke\n\t\t\t\t\t(width 0.254)\n\t\t\t\t\t(type default)\n\t\t\t\t)\n\t\t\t\t(fill\n\t\t\t\t\t(type background)\n\t\t\t\t)\n\t\t\t)\n\t\t)'
         + '\n\t\t(symbol "TPS259474L_1_1"' + "".join(_pin(*p) for p in pins) + '\n\t\t)\n\t\t(embedded_fonts no)\n\t)')
    return s


def write_project_lib():
    """split-flap-controller-mini.kicad_sym (library sfmn): power symbols, GM3085E, TPS259474L."""
    base = symlib.raw_symbol("power", "+12V")
    syms = "".join("\n\t" + base.replace("+12V", n) for n in CUSTOM_POWER)
    rs = symlib.flat_symbol("Interface_UART:MAX3485").replace('(symbol "Interface_UART:MAX3485"', '(symbol "GM3085E"', 1)
    rs = rs.replace('(symbol "MAX3485_', '(symbol "GM3085E_')
    rs = rs.replace('(property "Value" "MAX3485"', '(property "Value" "GM3085E"', 1)
    rs = rs.replace('(property "Footprint" ""', '(property "Footprint" "Package_SO:SOIC-8_3.9x4.9mm_P1.27mm"', 1)
    syms += "\n\t" + rs + "\n\t" + efuse_symbol()
    io.open(LIB, "w", encoding="utf-8").write(
        '(kicad_symbol_lib\n\t(version 20251024)\n\t(generator "gen_schematic.py")\n\t(generator_version "10.0")'
        + syms + "\n)\n")
    symlib.PROJECT_LIBS["sfmn"] = LIB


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
        d = vec(-math.cos(math.radians(ang)), -math.sin(math.radians(ang)), rot, mirror)
        pinpos[(ref, num)] = (cx, cy, d[0], d[1])
    return s


def T(txt, x, y, size=1.5, bold=True):
    texts.append((txt, x, y, size, bold))


def power(net, x, y, d):
    npwr[0] += 1
    lib = ("power:" if net in STOCK_POWER else "sfmn:") + net
    if net == "GND":
        rot = {(0, 1): 0, (1, 0): 90, (-1, 0): 270, (0, -1): 180}[d]
    else:
        rot = {(0, -1): 0, (-1, 0): 90, (1, 0): 270, (0, 1): 180}[d]
    if d[1]:
        va, just = (x, y + d[1] * 5.08), None
    else:
        va, just = (x + d[0] * 5.08, y), ("left" if d[0] > 0 else "right")
        if rot == 90:
            just = "right" if just == "left" else "left"
    sym(f"#PWR{npwr[0]:03d}", lib, x, y, rot, value=net, hide_ref=True, val_at=va, justify=just, in_bom=False)


def conn(ref, pin, net, stub=STUB):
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
    sym(ref, lib, x, y, rot, **kw)
    for pin, net in nets.items():
        conn(ref, pin, net, (stubs or {}).get(str(pin), STUB))


def two(ref, lib, x, y, n1, n2, value, fp, lcsc=None, dnp=False, horizontal=False, flip=False):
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


R0603, R0805, C0603, C1206 = ("Resistor_SMD:R_0603_1608Metric", "Resistor_SMD:R_0805_2012Metric",
                             "Capacitor_SMD:C_0603_1608Metric", "Capacitor_SMD:C_1206_3216Metric")
C0805 = "Capacitor_SMD:C_0805_2012Metric"
LCSC = dict(r100k="C25803", r470k="C23178", r47k="C25819", r39k="C23153", r22k="C31850", r10k="C25804",
            r5k1="C23186", r4k7="C23162", r2k2_0805="C17520", r1k1="C22764", r1k="C21190", r390="C23151",
            r120="C22787", r22="C23345",
            c100n="C14663", c10n="C57112", c4n7="C53987", c56p="C39148", c1n="C1588", c1u="C15849", c2u2_50="C377773", c10u50="C13585",
            c22u25="C12891")


def R(ref, x, y, a, b, val, lcsc, fp=R0603, **kw):
    two(ref, "Device:R", x, y, a, b, val, fp, lcsc, **kw)


def C(ref, x, y, a, b, val, lcsc, fp=C0603, **kw):
    two(ref, "Device:C", x, y, a, b, val, fp, lcsc, **kw)


# ============================================================================= A  12 V input
T("A  12 V INPUT", 20.32, 30.48)
T("J1 = 12 V ONLY adapter, 5.5 x 2.1 mm, centre positive (tested: Mean Well GST36B12-P1J, 12 V 3 A). No fuse, no FET: the eFuse (B)", 20.32, 34.29, 1.0, False)
T("blocks a reversed input on the module path and D2 (C) on the buck. D1 SMAJ15CA is bidirectional, so a reversed adapter can't drive it.", 20.32, 36.83, 1.0, False)
part("J1", "Connector:Barrel_Jack_Switch", 33.02, 63.5, {"1": "+12V_IN", "2": "GND", "3": "GND"}, stubs={"2": 12.7, "3": 7.62},
     value="12V IN  5.5x2.1", fp="sfmn:BarrelJack_DC-005-5A", lcsc="C381116", ref_at=(30.48, 55.88), val_at=(30.48, 71.12))
two("D1", "Diode:SMAJ15CA", 60.96, 63.5, "+12V_IN", "GND", "SMAJ15CA", "Diode_SMD:D_SMA", "C19077536")
C("C1", 76.2, 63.5, "+12V_IN", "GND", "10u 50V", LCSC["c10u50"], fp=C1206)

# ============================================================================= B  eFuse: module power switch
T("B  MODULE POWER  eFuse TPS259474L (circuit breaker, latch-off)", 109.22, 30.48)
T("EN = GPIO2 (MOD_EN), R3 holds it off through boot. ILIM = 3334 / R4 = 3.0 A (+/-10 %), hard trip at 2 x ILIM in 500 ns; C4 = ~4 ms blanking", 109.22, 34.29, 1.0, False)
T("before the breaker opens. C3 sets ~0.2 V/ms (~60 ms ramp into 12 modules). OVLO at 1.2 x (470k + 39k) / 39k = 15.7 V. Blocks reverse", 109.22, 36.83, 1.0, False)
T("current and a reversed input. ILM = 0.2 V/A (IMON to GPIO8). Latch-off: the firmware re-enables after a fault. PG unused (PGTH to GND). C19/C20 at the IN/OUT bars.", 109.22, 39.37, 1.0, False)
part("U1", "sfmn:TPS259474L", 139.7, 66.04, {
    "5": "+12V_IN", "6": "+12V_MOD", "1": "MOD_EN", "2": "OVLO", "3": None, "4": "GND",
    "7": "DVDT", "9": "ILM", "10": "ITIMER", "8": "GND"},
    value="TPS259474LRPWR", fp=EFUSE_FP, lcsc="C2864845", ref_at=(139.7, 52.07), val_at=(139.7, 82.55))
R("R1", 109.22, 73.66, "+12V_IN", "OVLO", "470k", LCSC["r470k"])
R("R2", 109.22, 88.9, "OVLO", "GND", "39k", LCSC["r39k"])
R("R3", 121.92, 88.9, "MOD_EN", "GND", "100k", LCSC["r100k"])
C("C3", 165.1, 81.28, "DVDT", "GND", "10n", LCSC["c10n"])
R("R4", 177.8, 81.28, "ILM", "GND", "1.1k 1%", LCSC["r1k1"])
R("R5", 190.5, 68.58, "ILM", "IMON", "10k", LCSC["r10k"], horizontal=True)
C("C4", 203.2, 81.28, "ITIMER", "GND", "4.7n", LCSC["c4n7"])
C("C21", 210.82, 71.12, "IMON", "GND", "1n", LCSC["c1n"])      # at GPIO8: filters the long IMON run at the ADC pin
C("C5", 165.1, 55.88, "+12V_MOD", "GND", "10u 50V", LCSC["c10u50"], fp=C1206)
C("C19", 88.9, 63.5, "+12V_IN", "GND", "100n", LCSC["c100n"])        # at U1's IN bar (TI 8.4.1)
C("C20", 190.5, 86.36, "+12V_MOD", "GND", "2.2u 50V", LCSC["c2u2_50"], fp=C0805)   # at U1's OUT bar (TI 8.4.1): > 1 uF left at 12 V bias
R("R6", 177.8, 55.88, "+12V_MOD", "GND", "2.2k", LCSC["r2k2_0805"], fp=R0805)
two("F1", "Device:Polyfuse", 203.2, 50.8, "+12V_MOD", "+12V_OUT", "3A hold 24V", "Fuse:Fuse_1812_4532Metric", "C7500481",
    horizontal=True)
R("R7", 223.52, 58.42, "+12V_OUT", "MOD_SENSE", "470k", LCSC["r470k"])
R("R8", 223.52, 73.66, "MOD_SENSE", "GND", "47k", LCSC["r47k"])
C("C6", 236.22, 73.66, "MOD_SENSE", "GND", "100n", LCSC["c100n"])

# ============================================================================= C  3.3 V buck
T("C  3.3 V BUCK  TPS54202 (TI Table 7-2, 3.3 V)", 259.08, 30.48)
T("D2 SS14 blocks a reversed input. VOUT = 0.596 x (1 + 100k/22k) = 3.305 V (3.17-3.44 V at tolerance); C10 56 pF feedforward.", 259.08, 34.29, 1.0, False)
T("VIN_SENSE = +12V_BUCK x 47k / 517k (ADC 11 dB): 1.06 V at 12 V. EN floats = enabled.", 259.08, 36.83, 1.0, False)
two("D2", "Device:D_Schottky", 269.24, 50.8, "+12V_BUCK", "+12V_IN", "SS14", "Diode_SMD:D_SMA", "C2480", horizontal=True, flip=True)
part("U2", "Regulator_Switching:TPS54202DDC", 304.8, 66.04, {
    "1": "GND", "2": "BUCK_SW", "3": "+12V_BUCK", "4": "BUCK_FB", "5": None, "6": "BUCK_BOOT"},
    value="TPS54202DDCR", fp="Package_TO_SOT_SMD:SOT-23-6", lcsc="C191884",
    ref_at=(307.34, 53.34), val_at=(307.34, 55.88), justify="left")
C("C7", 279.4, 68.58, "+12V_BUCK", "GND", "10u 50V", LCSC["c10u50"], fp=C1206)
C("C8", 289.56, 68.58, "+12V_BUCK", "GND", "100n", LCSC["c100n"])
C("C9", 332.74, 58.42, "BUCK_BOOT", "BUCK_SW", "100n", LCSC["c100n"])
two("L1", "Device:L", 347.98, 78.74, "BUCK_SW", "+3V3", "10u 2.4A", "Inductor_SMD:L_Changjiang_FNR4030S", "C167879", horizontal=True)
R("R9", 370.84, 60.96, "+3V3", "BUCK_FB", "100k 1%", LCSC["r100k"])
R("R10", 370.84, 81.28, "BUCK_FB", "GND", "22k 1%", LCSC["r22k"])
C("C10", 358.14, 60.96, "+3V3", "BUCK_FB", "56p C0G", LCSC["c56p"])
C("C11", 388.62, 71.12, "+3V3", "GND", "22u 25V", LCSC["c22u25"], fp=C1206)
C("C12", 401.32, 71.12, "+3V3", "GND", "22u 25V", LCSC["c22u25"], fp=C1206)
R("R11", 254.0, 68.58, "+12V_BUCK", "VIN_SENSE", "470k", LCSC["r470k"])
R("R12", 254.0, 83.82, "VIN_SENSE", "GND", "47k", LCSC["r47k"])
C("C13", 241.3, 83.82, "VIN_SENSE", "GND", "100n", LCSC["c100n"])

# ============================================================================= D  ESP32-S3-WROOM-1
T("D  ESP32-S3-WROOM-1-N16R8 (soldered; the same 'controller' firmware image)", 20.32, 106.68)
T("Pins as on controller-direct: bus 4/5/6, ENUM 7, status LED 15, BOARD_ID 3, MOD_EN 2, MOD_SENSE 1. New: VIN_SENSE 10, IMON 8, MINI_ID 11.", 20.32, 110.49, 1.0, False)
T("ADC inputs (1, 3, 8, 10) all on ADC1. EN: 10k + 1 uF (Espressif). GPIO0 = BOOT (10k pull-up; long press after start-up = setup). SW2 = RESET (EN to GND).", 20.32, 113.03, 1.0, False)
esp = {"1": "GND", "2": "+3V3", "3": "ESP_EN", "4": "RS485_DE", "5": "RS485_RX", "6": "RS485_TX", "7": "ENUM_GPIO",
       "8": "LED_STATUS", "12": "IMON", "13": "USB_DN", "14": "USB_DP", "15": "BOARD_ID", "18": "VIN_SENSE",
       "19": "MINI_ID", "27": "BOOT", "36": "RXD0", "37": "TXD0", "38": "MOD_EN", "39": "MOD_SENSE",
       "40": "GND", "41": "GND"}
for p in symlib.pins("RF_Module:ESP32-S3-WROOM-1"):
    esp.setdefault(p, None)
part("U3", "RF_Module:ESP32-S3-WROOM-1", 63.5, 160.02, esp, value="ESP32-S3-WROOM-1-N16R8",
     fp="sfmn:ESP32-S3-WROOM-1_Via0.3", lcsc="C2913202", ref_at=(78.74, 124.46), val_at=(78.74, 127), justify="left")
C("C14", 106.68, 129.54, "+3V3", "GND", "22u 25V", LCSC["c22u25"], fp=C1206)
C("C15", 119.38, 129.54, "+3V3", "GND", "100n", LCSC["c100n"])
R("R13", 106.68, 152.4, "+3V3", "ESP_EN", "10k", LCSC["r10k"])
C("C16", 119.38, 165.1, "ESP_EN", "GND", "1u", LCSC["c1u"])
R("R14", 132.08, 152.4, "+3V3", "BOOT", "10k", LCSC["r10k"])
part("SW1", "Switch:SW_Push", 144.78, 167.64, {"1": "BOOT", "2": "GND"}, 90, value="BOOT TS-1088",
     fp="Button_Switch_SMD:SW_SPST_TS-1088-xR020", lcsc="C720477", ref_at=(148.59, 165.1), val_at=(148.59, 170.18))
part("SW2", "Switch:SW_Push", 93.98, 167.64, {"1": "ESP_EN", "2": "GND"}, 90, value="RESET TS-1088",
     fp="Button_Switch_SMD:SW_SPST_TS-1088-xR020", lcsc="C720477", ref_at=(97.79, 165.1), val_at=(97.79, 170.18))
R("R15", 106.68, 190.5, "LED_STATUS", "LED_STATUS_A", "1k", LCSC["r1k"], horizontal=True)
two("D3", "Device:LED", 127.0, 190.5, "GND", "LED_STATUS_A", "LED red STATUS", "LED_SMD:LED_0603_1608Metric", "C2286",
    horizontal=True, flip=True)
R("R16", 160.02, 177.8, "+3V3", "BOARD_ID", "4.7k", LCSC["r4k7"])
R("R17", 160.02, 195.58, "BOARD_ID", "GND", "4.7k", LCSC["r4k7"])
R("R18", 175.26, 177.8, "+3V3", "MINI_ID", "10k", LCSC["r10k"])
for i, net in enumerate(("ESP_EN", "GND", "TXD0", "RXD0", "+3V3", "+12V_OUT")):
    x = 106.68 + i * 10.16
    part(f"TP{i + 1}", "Connector:TestPoint", x, 210.82, {"1": net}, value=net,
         fp="TestPoint:TestPoint_Pad_D1.5mm", ref_at=(x + 1.27, 205.74), hide_val=True, justify="left", in_bom=False)

# ============================================================================= E  USB-C
T("E  USB-C  (computer: flash, console, logs; native USB on GPIO19/20)", 205.74, 106.68)
T("VBUS touches nothing but D4: USB never powers the board (12 V required for USB). D+/D-: 22R near the module, then the SRV05-4", 205.74, 110.49, 1.0, False)
T("(rail pin on 3V3, 100 nF there). CC1/CC2 5.1k each to GND (sink). Both orientations' D+ and D- pads joined.", 205.74, 113.03, 1.0, False)
part("J2", "Connector:USB_C_Receptacle_USB2.0_16P", 228.6, 157.48, {
    "A1": "GND", "A12": "GND", "B1": "GND", "B12": "GND", "A4": "VBUS", "A9": "VBUS", "B4": "VBUS", "B9": "VBUS",
    "A5": "USB_CC1", "B5": "USB_CC2", "A6": "USB_CDP", "B6": "USB_CDP", "A7": "USB_CDN", "B7": "USB_CDN",
    "A8": None, "B8": None, "SH": "GND"},
    value="USB-C  TYPE-C-31-M-12", fp="sfmn:USB_C_HRO_TYPE-C-31-M-12", lcsc="C165948",
    ref_at=(218.44, 127), val_at=(218.44, 129.54))
two("D4", "Device:D_Zener", 264.16, 139.7, "VBUS", "GND", "SMF5.0A", "Diode_SMD:D_SOD-123F", "C19077497")
R("R19", 279.4, 152.4, "USB_CDP", "USB_DP", "22R", LCSC["r22"], horizontal=True)
R("R20", 279.4, 165.1, "USB_CDN", "USB_DN", "22R", LCSC["r22"], horizontal=True)
part("U4", "Power_Protection:SRV05-4", 309.88, 160.02, {"1": "USB_CDP", "3": "USB_CDN", "2": "GND", "5": "+3V3",
                                                       "4": None, "6": None},
     value="SRV05-4", fp="Package_TO_SOT_SMD:SOT-23-6", lcsc="C7420376", ref_at=(317.5, 144.78), val_at=(317.5, 147.32),
     justify="left")
C("C17", 330.2, 142.24, "+3V3", "GND", "100n", LCSC["c100n"])
R("R21", 264.16, 182.88, "USB_CC1", "GND", "5.1k", LCSC["r5k1"])
R("R22", 276.86, 182.88, "USB_CC2", "GND", "5.1k", LCSC["r5k1"])

# ============================================================================= F  RS-485 + ENUM
T("F  RS-485  GM3085E, ENUM", 20.32, 228.6)
T("One straight chain from the terminal; one 120R termination here (JP1 bridged), bias 390R/390R: idle A-B = 0.44 V.", 20.32, 232.41, 1.0, False)
T("ENUM: GPIO7 through R26 1k, D5 clamps the GPIO side (a reversed lead's 12 V puts ~8.4 mA into it), R25 holds it low.", 20.32, 234.95, 1.0, False)
part("U5", "sfmn:GM3085E", 50.8, 264.16, {
    "1": "RS485_RX", "2": "RS485_DE", "3": "RS485_DE", "4": "RS485_TX", "5": "GND",
    "6": "RS485_A", "7": "RS485_B", "8": "+3V3"},
    value="GM3085E", fp="Package_SO:SOIC-8_3.9x4.9mm_P1.27mm", lcsc="C269864",
    ref_at=(53.34, 246.38), val_at=(53.34, 248.92), justify="left")
C("C18", 78.74, 251.46, "+3V3", "GND", "100n", LCSC["c100n"])
R("R23", 25.4, 287.02, "RS485_DE", "GND", "100k", LCSC["r100k"])
R("R24", 25.4, 251.46, "+3V3", "RS485_RX", "10k", LCSC["r10k"])
R("R27", 96.52, 254.0, "+3V3", "RS485_A", "390R", LCSC["r390"])
R("R28", 96.52, 284.48, "RS485_B", "GND", "390R", LCSC["r390"])
R("R29", 111.76, 264.16, "RS485_A", "TERM_B", "120R", LCSC["r120"])
part("JP1", "Jumper:SolderJumper_2_Bridged", 127.0, 279.4, {"1": "TERM_B", "2": "RS485_B"},
     value="TERM (cut = off)", fp="Jumper:SolderJumper-2_P1.3mm_Bridged_RoundedPad1.0x1.5mm",
     ref_at=(127.0, 274.32), val_at=(127.0, 284.48), in_bom=False)
R("R25", 154.94, 264.16, "ENUM_GPIO", "GND", "100k", LCSC["r100k"])
R("R26", 175.26, 254.0, "ENUM_GPIO", "ENUM", "1k", LCSC["r1k"], horizontal=True)
part("D5", "Diode:BAT54S", 195.58, 269.24, {"1": "GND", "2": "+3V3", "3": "ENUM_GPIO"},
     value="BAT54S", fp="Package_TO_SOT_SMD:SOT-23", lcsc="C7420333", ref_at=(200.66, 264.16), val_at=(200.66, 266.7),
     justify="left")

# ============================================================================= G  output
T("G  OUTPUT  (up to 12 modules on one chain, any arrangement)", 228.6, 228.6)
T("Pinout = the module's J1: 1 +12V  2 GND  3 A  4 B  5 ENUM. One lead to the first module; the chain carries on module to module.", 228.6, 232.41, 1.0, False)
part("J3", "Connector_Generic:Conn_01x05", 254.0, 264.16,
     {"1": "+12V_OUT", "2": "GND", "3": "RS485_A", "4": "RS485_B", "5": "ENUM"}, mirror=True, stubs={"2": 15.24},
     value="OUT  2.54 screw", fp="sfmn:TerminalBlock_DB125-2.54-5P", lcsc="C918123",
     ref_at=(254.0, 251.46), val_at=(254.0, 276.86))

# ============================================================================= power flags
T("PWR_FLAG", 304.8, 264.16, 1.2, False)
for i, net in enumerate(("+12V_IN", "+12V_BUCK", "+12V_OUT", "+3V3", "VBUS", "GND")):
    x = 304.8 + i * 12.7
    part(f"#FLG{i + 1:02d}", "power:PWR_FLAG", x, 279.4, {"1": net}, value="PWR_FLAG", hide_ref=True,
         val_at=(x, 274.32), in_bom=False)

T("Split-flap controller-mini v0.1  -  per design/DESIGN-1.md  -  generated by scripts/gen_schematic.py, do not hand-edit", 20.32, 20.32, 2.0)
T("Up to 12 modules on one chain, one 12 V barrel input, ESP32-S3-WROOM-1 soldered, USB-C. Single sheet; power symbols are global rails, labels are sheet-local.", 20.32, 24.13, 1.2, False)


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
    ang = 90 if s["rot"] in (90, 270) else 0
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
    out.write('\t(title_block\n\t\t(title "Split-flap controller-mini v0.1")\n\t\t(date "2026-12-18")\n\t\t(rev "0.1")\n'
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
