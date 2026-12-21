"""Generate split-flap-controller-mini.kicad_pcb (4 layers: F.Cu and B.Cu signals over an In1.Cu GND plane and an
In2.Cu +3V3 plane) from the schematic netlist.

    "C:/Program Files/KiCad/10.0/bin/python.exe" gen_board.py

Deterministic: outline (no mounting holes: an edge notch for one M3 screw), footprint placement, the locked
module-power copper, the antenna and notch keep-outs, GND pours. The rest of the routing is a later step
(autoroute.py). Re-running this script discards all routing.

Board 57 x 37 mm. Two frames: the BOARD frame (origin at the board's top-left corner, +x right, +y down; what KiCad
and the other scripts see) and the LAYOUT frame used for every coordinate in this file, which is the board frame
shifted by (OX, OY): its origin is where the antenna ends and the top rail band ends. Left of x = 0 (layout) is the
antenna guard: plain board under the antenna, no copper, and quiet parts only lower down; above y = 0 and below
y = LH are the 1.5 mm rail grooves (no parts, no tracks; the GND pour runs through). V(), pad_xy(), crtyd(), zone()
and keepout() convert. The WROOM-1 sits top left with its antenna over the guard; the output terminal on the top edge
(wires enter from above; the top rail stops short of it); USB-C, the notch and the barrel jack on the right (back)
edge; the eFuse, buck and USB protection between them; RS-485 and the ESP's support parts under the module's bus pins.
"""
import math, os, re, subprocess, sys, tempfile
import pcbnew

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sexpr  # noqa: E402

NAME = "split-flap-controller-mini"
PROJ = os.path.dirname(HERE)
PCB = os.path.join(PROJ, NAME + ".kicad_pcb")
SCH = os.path.join(PROJ, NAME + ".kicad_sch")
CLI = r"C:/Program Files/KiCad/10.0/bin/kicad-cli.exe"
FPDIR = r"C:/Program Files/KiCad/10.0/share/kicad/footprints"
PROJ_FP = os.path.join(PROJ, NAME + ".pretty")

W, H, CORNER = 57.0, 37.0, 1.5             # the board
RAIL = 1.5                                 # rail grooves along the top and bottom edges
OX, OY = 7.0, RAIL                         # layout frame -> board frame
LW, LH = W - OX, H - 2 * RAIL              # the layout frame's right edge and the bottom rail band's top
# WROOM-1 (rot 90: antenna to -x). Its antenna starts 6.75 mm from the module centre (layout x 0) and ends at -6.0;
# the board runs on to -7.0 as a guard.
MOD_X, MOD_Y = 6.75, 10.05
MOD_X1 = MOD_X + 13.5                     # the module's right end (courtyard)
MOD_Y1 = MOD_Y + 9.75                     # its bottom edge (courtyard)
# output terminal on the top edge, rotated 180: wire entry up, pin 1 (+12V) the right-hand pin; it sits in the top
# rail band (the rail stops short of it), its body 0.1 mm over the board edge
TERM_PIN1 = (38.2, 3.5 - RAIL)
# right (back) edge: USB-C top (mouth 0.2 mm past the edge), the notch, the barrel jack bottom (face 0.2 mm past)
USB_X, USB_Y = LW + 0.2 - 4.2, 5.75
JACK_PIN1 = (LW + 0.2 - 13.7, LH - 4.9)
NOTCH = (LW, 16.7)                         # half-round R 1.7 in the right edge (the module board's notch)
NOTCH_R, NOTCH_KEEPOUT = 1.7, 3.2

# The buck's input loop (U2's GND pin, C8's GND pad): solid to the pour, not spokes
SOLID = {"U2", "C8", "C17"}        # C17: D+ runs beside its GND pad, no room for two spokes

# Parts allowed past the board edge (connector faces, the antenna)
OVERHANG = {"J1", "J2", "J3"}


def mm(v):
    return pcbnew.FromMM(v)


def V(x, y):
    """Layout frame -> KiCad (board frame)."""
    return pcbnew.VECTOR2I(mm(x + OX), mm(y + OY))


# ============================================================================ placement
PLACE = {}


def place(ref, x, y, rot=0, side="F", anchor=None):
    PLACE[ref] = (x, y, rot, side, anchor)


EFUSE = (28.4, 24.6)                       # U1, rot 270
place("U3", MOD_X, MOD_Y, 90)
place("J3", *TERM_PIN1, 180, anchor="1")
place("J2", USB_X, USB_Y, 90)
place("J1", *JACK_PIN1, 180, anchor="1")
# BOOT over RESET, lying flat just right of the antenna keep-out strip (the WROOM footprint's keep-out covers x < 0,
# full height); one opening in the cap reaches both, and their names sit in the bare strip beside them (silk.py)
place("SW1", 3.50, 27.25, 0)
place("SW2", 3.50, 30.85, 0)
# buck under the terminal; D2 from +12V_IN; F1 under the terminal's pin 1 (pad 2 up into it)
place("U2", 16.6, 28.6, 0)
place("L1", 12.1, 28.6, 180)             # pad 1 (SW) right, facing U2's pin 2
place("D2", 21.2, 32.2, 0)
place("C8", 16.08, 31.15, 0)               # VIN 100 nF under U2: pad 1 straight below pin 3 (VIN), pad 2 to GND
place("C9", 16.6, 26.05, 180)               # boot cap above U2: pad 1 (BOOT) by pin 6, pad 2 (SW) over to L1's pad 1
# feedback network right of U2, on a column at the FB pin (x 19.475 = the pads holding BUCK_FB)
place("R10", 20.25, 29.55, 0)               # FB -> GND: pad 1 (FB) level with pin 4
place("R9", 20.25, 28.0, 180)               # 3V3 -> FB: pad 2 (FB) on the left
place("C10", 20.25, 26.45, 180)             # feed-forward, across R9
place("F1", 37.00, 9.10, 0)                # pad 1 on the OUT trunk, pad 2 under the terminal's pin 1
# RS-485 under the bus pins; the eFuse between it and the jack (rot 270: IN end +x, OUT end -x)
place("U5", 30.20, 11.10, 0)
place("U1", *EFUSE, 270)
place("D1", 30.4, 31.8, 0)
place("U4", 43.60, 13.10, 180)              # SRV05-4 ESD array right under the USB-C, data pins (1, 3) on the right
place("D4", 44.20, 17.65, 0)                # SMF5.0A on VBUS, below it
_ex, _ey = EFUSE
place("R2", _ex + 0.225, _ey - 3.4, 90)       # OVLO bottom: pad 1 (OVLO) at the bottom, straight above pin 2
place("R1", _ex - 1.4, _ey - 3.4, 270)        # OVLO top: pad 2 (OVLO) at the bottom, beside R2
place("R3", _ex + 1.85, _ey - 3.4, 90)       # EN pull-down: upright in R1/R2's row, pad 1 (MOD_EN) at the bottom
place("C3", _ex - 2.35, _ey + 2.5, 180)        # DVDT: pad 1 on the right
place("R4", _ex + 0.6, _ey + 3.2, 270)       # ILM: upright right of pin 8's GND track, pad 1 at the top
place("C4", _ex + 3.0, _ey + 2.5, 0)         # ITIMER: in C3's row, pad 1 on the left
place("R5", _ex - 2.35, _ey + 4.1, 180)      # ILM -> IMON 10 k under C3: pad 1 (ILM) on the right, ~2 mm from R4.1, inside the quiet GND island
place("C19", 25.35, 23.125, 90)              # IN 100 nF: pad 1 (bottom) on the IN neck/trunk 1.6 mm from the bar, pad 2 = pin 4's GND
place("C20", 32.40, 23.10, 90)               # OUT 2.2 uF 0805 standing on the OUT trunk (pad 1 at the bottom), mirroring C19
place("C5", 36.10, 20.90, 0)                 # +12V_MOD bulk: pad 1 overlaps the OUT trunk
place("R6", 36.10, 18.30, 0)                 # discharge 2.2 k 0805 above C5: pad 1 overlaps the OUT trunk
# MOD_SENSE divider in a row under F1: R7 pad 1 (+12V_OUT) up; the MOD_SENSE pads all along the bottom
place("R7", 37.10, 14.10, 270)
place("R8", 38.70, 14.10, 90)
place("C6", 40.30, 14.10, 90)
place("C11", 8.5, 28.6, 270)              # 3V3 output caps: C11 left of L1 (pad 1 at the top), C12 lying above L1
place("C12", 11.0, 25.0, 0)                # (pad 1 = 3V3 on the left, over L1's 3V3 pad), clear of the buttons
place("C7", 12.15, 32.7, 180)               # VIN bulk under L1, pad 1 (+12V_BUCK) on the right
place("C1", 22.0, _ey - 1.5, 270)             # +12V_IN bulk, 2 mm left of the IN trunk (IN_X 24.0), level with C19/C20

# ESP support: one row under the module's bottom pins, each part under its pin, all upright (pad 1 up)
place("C14", 1.40, 22.40, 270)
place("C15", 3.50, 22.25, 270)
place("R13", 5.10, 22.25, 270)
place("C16", 6.70, 22.25, 270)
place("R15", 10.40, 22.25, 270)
place("D3", 12.00, 22.25, 270)
place("C21", 15.15, 22.25, 270)             # 1 nF at GPIO8 (IMON): filters the long IMON run at the ADC pin
place("R20", 16.73, 22.25, 90)             # pad 2 (USB_DN) up, at the module pin
place("R19", 18.33, 22.25, 90)
# right of the module: one column, all horizontal: BOOT pull-up, ENUM (R26 series, R25 pull-down, D5 clamp),
# then the VIN, MINI_ID and BOARD_ID parts beside their pins
place("R14", 22.60, 1.70, 0)
place("R26", 22.60, 3.30, 0)
place("R25", 22.60, 4.90, 0)
place("D5", 22.60, 7.50, 0)
place("R11", 22.55, 27.50, 90)              # VIN_SENSE 470 k top beside the buck, at its +12 V source (pad 1 down)
place("R18", 22.60, 12.10, 0)
place("R12", 22.60, 13.70, 0)
place("C13", 22.60, 15.30, 0)
place("R16", 22.60, 16.90, 0)
place("R17", 22.60, 18.50, 0)
# RS-485: RX pull-up and DE pull-down beside U5's pins, C18 above its supply pin, bias/termination in a row below
place("R24", 25.45, 9.40, 90)
place("R23", 25.45, 12.60, 90)
place("C18", 32.40, 7.00, 0)
place("R27", 28.00, 15.70, 90)
place("R28", 29.60, 15.70, 90)
place("R29", 31.20, 15.70, 90)
place("JP1", 33.30, 15.60, 270)             # TERM_B pad up beside R29's, the B pad down, away from U5
# USB: CC resistors and the ESD array (with its rail cap) under the connector
place("R21", 42.60, 20.40, 90)             # CC pull-downs below the TVS
place("R22", 44.20, 20.40, 90)
place("C17", 42.80, 15.65, 0)               # the ESD array's rail cap, under it

AUTO = []                                  # every part has a fixed spot (above)
AUTO_GAP = 0.08
# Module-power trunks (locked, 1.0 mm): the eFuse's bars are 0.3 mm wide with neighbours 0.2 mm away, so each is
# left through a 0.3 mm neck at its free end and widens once clear of the package. IN comes in from the left
# (jack -> along the bottom over the TVS -> up -> IN's left end); OUT leaves to the right and up to F1.
TRUNK_W = 1.0
IN_X = 24.0                                # the IN trunk's vertical run
OUT_X = 34.86                              # the OUT trunk's vertical run, straight up into F1's pad 1
BOT_Y = 30.0                               # the IN trunk's bottom run, just above the TVS
# corridors kept free of small parts (x0, y0, x1, y1)
ANT_Y1 = MOD_Y + 9.75 + 5.0                # the antenna keep-out runs 5 mm below the module's lower edge
CORRIDORS = [(IN_X - 0.6, EFUSE[1] - 0.8, 27.2, EFUSE[1] + 0.3), (IN_X - 0.6, EFUSE[1] - 0.8, IN_X + 0.6, BOT_Y + 0.6), (IN_X - 0.6, BOT_Y - 0.6, 36.6, BOT_Y + 0.6),
             (29.6, EFUSE[1] - 0.3, OUT_X + 0.6, EFUSE[1] + 0.8), (OUT_X - 0.6, 8.6, OUT_X + 0.6, EFUSE[1] + 0.8), (OUT_X - 0.6, 8.6, 35.0, 9.8),
             # routing channels: under the module's bottom pin row (bus, LED, 3V3, EN, USB escape downward), and a ring
             # round the eFuse for its 0.25 mm pins to escape straight out of the package
             (0.3, MOD_Y1 - 0.1, MOD_X1, MOD_Y1 + 1.6),
             (EFUSE[0] - 2.9, EFUSE[1] - 4.6, EFUSE[0] + 3.6, EFUSE[1] + 3.8),   # the eFuse's hand-routed cluster
             (37.0, 12.8, 38.8, 14.4),                  # MOD_SENSE's via beside R7
             (IN_X + 0.1, 19.8, IN_X + 1.1, EFUSE[1]),     # R1's link down to the IN trunk
             (2.0, 2.0, 3.5, 3.6),
             (39.6, 2.6, 41.0, 9.0),                   # the VBUS hop beside the USB-C
             (-OX, -OY, 0.3, ANT_Y1),                  # under and beside the antenna (copper keep-out)
             (9.0, 25.6, 10.4, 26.8), (32.6, 7.2, 34.0, 8.6), (45.0, 16.8, 46.6, 18.4)]   # +3V3 backbone vias                     # and under the module's pin 39
NO_ROOM = []
WIDE_GAP = set()   # room to route the buck                            # extra courtyard-to-courtyard gap

# test pads on the back, under the module and by F1 (net names on the back silk)
TP_POS = {"TP1": (4.0, 16.2), "TP2": (6.6, 16.2), "TP3": (5.3, 4.2), "TP4": (8.0, 4.2), "TP5": (2.6, 13.4),
          "TP6": (36.8, 4.5)}
for _r, (_x, _y) in TP_POS.items():
    place(_r, _x, _y, side="B")

def mm2(v):
    return v


# ============================================================================ build helpers
# KiCad 10 ships no model for these (part-models/README.md): footprint name -> z rotation of the EasyEDA model
LOCAL_3D = {"Fuse_1812_4532Metric": None, "USB_C_HRO_TYPE-C-31-M-12": (180.0, -1.05)}   # (z rotation, y offset)


def set_local_model(m, name):
    old = list(m.Models())
    new = pcbnew.FP_3DMODEL()
    new.m_Filename = f"${{KIPRJMOD}}/part-models/{name}.step"
    if old:
        new.m_Offset, new.m_Scale, new.m_Rotation = old[0].m_Offset, old[0].m_Scale, old[0].m_Rotation
    if LOCAL_3D[name] is not None:            # registered to the shell slots (the model's tabs in the slots)
        rz, oy = LOCAL_3D[name]
        new.m_Offset, new.m_Rotation = pcbnew.VECTOR3D(0, oy, 0), pcbnew.VECTOR3D(0, 0, rz)
    new.m_Show = True
    m.Models().clear()
    m.Add3DModel(new)


def load_fp(fpid):
    lib, name = fpid.split(":")
    path = PROJ_FP if lib == "sfmn" else f"{FPDIR}/{lib}.pretty"
    m = pcbnew.FootprintLoad(path, name)
    assert m is not None, fpid
    m.SetFPID(pcbnew.LIB_ID(lib, name))
    if name in LOCAL_3D:
        set_local_model(m, name)
    return m


def zone(board, netinfo, net, layer, pts, prio=0, full=False, name=None):
    z = pcbnew.ZONE(board)
    z.SetLayer(layer); z.SetNet(netinfo[net]); z.SetAssignedPriority(prio)
    z.SetMinThickness(mm(0.2)); z.SetLocalClearance(mm(0.25)); z.SetThermalReliefGap(mm(0.3))
    z.SetThermalReliefSpokeWidth(mm(0.4))
    z.SetPadConnection(pcbnew.ZONE_CONNECTION_FULL if full else pcbnew.ZONE_CONNECTION_THERMAL)
    z.SetIslandRemovalMode(pcbnew.ISLAND_REMOVAL_MODE_ALWAYS)
    if name:
        z.SetZoneName(name)
    ol = z.Outline(); ol.NewOutline()
    for x, y in pts:
        ol.Append(mm(x + OX), mm(y + OY))
    board.Add(z)
    return z


def box(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def keepout(board, name, pts, fills=False, layers=None, pads=False):
    k = pcbnew.ZONE(board)
    k.SetIsRuleArea(True); k.SetZoneName(name)
    k.SetLayerSet(layers or pcbnew.LSET.AllCuMask())
    k.SetDoNotAllowTracks(True); k.SetDoNotAllowVias(True); k.SetDoNotAllowPads(pads)
    k.SetDoNotAllowZoneFills(not fills); k.SetDoNotAllowFootprints(False)
    ol = k.Outline(); ol.NewOutline()
    for x, y in pts:
        ol.Append(mm(x + OX), mm(y + OY))
    board.Add(k)


def seg(board, a, b, layer=pcbnew.Edge_Cuts, w=0.05):
    s = pcbnew.PCB_SHAPE(board)
    s.SetShape(pcbnew.SHAPE_T_SEGMENT)
    s.SetStart(V(*a)); s.SetEnd(V(*b)); s.SetLayer(layer); s.SetWidth(mm(w))
    board.Add(s)


def arc(board, a, mid, b):
    s = pcbnew.PCB_SHAPE(board)
    s.SetShape(pcbnew.SHAPE_T_ARC); s.SetLayer(pcbnew.Edge_Cuts); s.SetWidth(mm(0.05))
    s.SetArcGeometry(V(*a), V(*mid), V(*b))
    board.Add(s)


def outline(board):
    """The board (layout frame: x -OX..LW, y -OY..LH+OY) with rounded corners and the half-round screw notch in the
    right edge."""
    r, k = CORNER, CORNER * (1 - 0.70710678)
    nx, ny = NOTCH
    x0, y0, x1, y1 = -OX, -OY, LW, LH + OY
    seg(board, (x0 + r, y0), (x1 - r, y0)); arc(board, (x1 - r, y0), (x1 - k, y0 + k), (x1, y0 + r))
    seg(board, (x1, y0 + r), (x1, ny - NOTCH_R))
    arc(board, (x1, ny - NOTCH_R), (x1 - NOTCH_R, ny), (x1, ny + NOTCH_R))
    seg(board, (x1, ny + NOTCH_R), (x1, y1 - r)); arc(board, (x1, y1 - r), (x1 - k, y1 - k), (x1 - r, y1))
    seg(board, (x1 - r, y1), (x0 + r, y1)); arc(board, (x0 + r, y1), (x0 + k, y1 - k), (x0, y1 - r))
    seg(board, (x0, y1 - r), (x0, y0 + r)); arc(board, (x0, y0 + r), (x0 + k, y0 + k), (x0 + r, y0))


def pad_xy(board, ref, num):
    """A pad's centre, layout frame."""
    fp = board.FindFootprintByReference(ref)
    p = [q for q in fp.Pads() if q.GetNumber() == num][0].GetPosition()
    return pcbnew.ToMM(p.x) - OX, pcbnew.ToMM(p.y) - OY


def trunk(board, netinfo, net, pts, w, layer=pcbnew.F_Cu):
    for a, b in zip(pts, pts[1:]):
        t = pcbnew.PCB_TRACK(board)
        t.SetStart(V(*a)); t.SetEnd(V(*b)); t.SetWidth(mm(w)); t.SetLayer(layer)
        t.SetNet(netinfo[net]); t.SetLocked(True); board.Add(t)


def via(board, netinfo, net, x, y, d=0.6, drill=0.3):
    v = pcbnew.PCB_VIA(board)
    v.SetPosition(V(x, y)); v.SetWidth(mm(d)); v.SetDrill(mm(drill)); v.SetNet(netinfo[net]); v.SetLocked(True)
    board.Add(v)


def circle(cx, cy, r, n=24):
    return [(cx + r * math.cos(2 * math.pi * k / n), cy + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


def crtyd(m):
    side = pcbnew.B_CrtYd if m.IsFlipped() else pcbnew.F_CrtYd
    bb = m.GetCourtyard(side).BBox()
    x0, y0, x1, y1 = (pcbnew.ToMM(v) for v in (bb.GetX(), bb.GetY(), bb.GetRight(), bb.GetBottom()))
    x0, x1, y0, y1 = x0 - OX, x1 - OX, y0 - OY, y1 - OY
    if m.GetReference() == "U3":     # courtyard includes the antenna keep-out: the body only
        x0, y0, x1, y1 = 0.0, MOD_Y - 9.75, MOD_X + 13.49, MOD_Y + 9.75
    return x0, y0, x1, y1


def autoplace(board):
    """Each AUTO part at the free spot nearest its target pad: courtyard clear of every placed front-side courtyard
    (+AUTO_GAP), inside the board (0.3 mm), out of the notch keep-out."""
    fps = {m.GetReference(): m for m in board.GetFootprints()}
    auto = {r for r, _, _ in AUTO}
    taken = [crtyd(m) for r, m in fps.items() if r not in auto and not m.IsFlipped()] + list(CORRIDORS)
    for ref, tgt, rots in AUTO:
        m = fps[ref]
        tx, ty = pad_xy(board, *tgt) if isinstance(tgt[0], str) else tgt
        best = None
        for rot in rots:
            m.SetOrientationDegrees(rot); m.SetPosition(V(0, 0))
            cx0, cy0, cx1, cy1 = crtyd(m)
            for r in [k * 0.2 for k in range(0, 300)]:
                n = max(1, int(2 * math.pi * r / 0.2))
                for k in range(n):
                    a = 2 * math.pi * k / n
                    x, y = tx + r * math.cos(a), ty + r * math.sin(a)
                    g = 0.35 if ref in WIDE_GAP else AUTO_GAP
                    bx = (x + cx0 - g, y + cy0 - g, x + cx1 + g, y + cy1 + g)
                    if bx[0] < -OX + 0.3 or bx[1] < 0.0 or bx[2] > LW - 0.3 or bx[3] > LH:
                        continue
                    if math.hypot(max(bx[0] - NOTCH[0], 0, NOTCH[0] - bx[2]), max(bx[1] - NOTCH[1], 0, NOTCH[1] - bx[3])) < NOTCH_KEEPOUT:
                        continue
                    if any(bx[0] < t[2] and t[0] < bx[2] and bx[1] < t[3] and t[1] < bx[3] for t in taken):
                        continue
                    if best is None or r < best[0] - 1e-6:
                        best = (r, rot, x, y)
                    break
                if best is not None and best[0] <= r:
                    break
        if not best:
            NO_ROOM.append(ref)
            m.SetPosition(V(60 + 5 * len(NO_ROOM), 10))
            continue
        _, rot, x, y = best
        m.SetOrientationDegrees(rot); m.SetPosition(V(x, y))
        PLACE[ref] = (round(x, 2), round(y, 2), rot, "F", None)
        taken.append(crtyd(m))


def power_trunks(board, netinfo):
    F = pcbnew.F_Cu
    fp = board.FindFootprintByReference("U1")
    bars = {p.GetNumber(): p.GetBoundingBox() for p in fp.Pads() if p.GetNumber() in ("5", "6")}
    to = lambda v: pcbnew.ToMM(v)
    in_y = to(bars["5"].GetCenter().y) - OY; in_x0 = to(bars["5"].GetX()) - OX          # layout frame
    out_y = to(bars["6"].GetCenter().y) - OY; out_x1 = to(bars["6"].GetRight()) - OX
    # necks: 0.3 mm, from 0.2 inside the bar's end to 0.7 past it (a 1.0 mm track's edge then clears the neighbours)
    trunk(board, netinfo, "+12V_IN", [(in_x0 + 0.2, in_y), (in_x0 - 0.7, in_y)], 0.3)
    trunk(board, netinfo, "+12V_MOD", [(out_x1 - 0.2, out_y), (out_x1 + 1.0, out_y)], 0.3)
    j1 = pad_xy(board, "J1", "1")
    trunk(board, netinfo, "+12V_IN", [(in_x0 - 0.7, in_y), (IN_X, in_y), (IN_X, BOT_Y), (j1[0], BOT_Y), j1], TRUNK_W)
    f1 = pad_xy(board, "F1", "1")
    trunk(board, netinfo, "+12V_MOD", [(out_x1 + 1.0, out_y), (OUT_X, out_y), (OUT_X, f1[1]), f1], TRUNK_W)
    d1 = pad_xy(board, "D1", "1")
    trunk(board, netinfo, "+12V_IN", [d1, (d1[0], BOT_Y)], TRUNK_W)          # the input TVS straight onto the trunk
    d1k = pad_xy(board, "D1", "2")                                             # its ground: 1 mm and two plane vias
    s_end = (d1k[0], d1k[1] + 1.55)                  # straight down, away from J1's 12 V pin, to two plane vias
    trunk(board, netinfo, "GND", [d1k, s_end], TRUNK_W)
    for dx in (-0.65, 0.65):
        trunk(board, netinfo, "GND", [s_end, (s_end[0] + dx, s_end[1])], 0.6)
        via(board, netinfo, "GND", s_end[0] + dx, s_end[1])
    c1 = pad_xy(board, "C1", "1")
    trunk(board, netinfo, "+12V_IN", [c1, (IN_X, c1[1]), (IN_X, in_y)], TRUNK_W)   # C1 sits above the IN run
    efuse_escapes(board, netinfo)
    hand_links(board, netinfo)
    f2, j3 = pad_xy(board, "F1", "2"), pad_xy(board, "J3", "1")
    trunk(board, netinfo, "+12V_OUT", [f2, (j3[0], f2[1]), j3], TRUNK_W)


def efuse_escapes(board, netinfo):
    """The eFuse's small pins (0.25 mm, 0.2 mm gaps) leave the package on 0.2 mm tracks drawn here; the autorouter
    can't get out of them. Rot 270: pins 1-4 run right-to-left along the top edge, 7-10 left-to-right along the
    bottom. The corner pins are L-shaped: a 0.3 x 0.6 foot (x +/-0.55..0.85 from the centre) and a leg along the
    side edge (y +/-0.6..0.85). Paths checked by hand against the neighbouring pads, the necks and the trunks."""
    ex, ey = EFUSE
    top, bot = ey - 1.2, ey + 1.2              # the package's top and bottom edges
    w = 0.2
    # OVLO (pin 2): straight up into R2's pad 1; R1's pad 2 beside it at the same height
    r2, r1 = pad_xy(board, "R2", "1"), pad_xy(board, "R1", "2")
    trunk(board, netinfo, "/OVLO", [(ex + 0.225, top + 0.3), r2], w)
    trunk(board, netinfo, "/OVLO", [r1, r2], w)
    # EN (pin 1, top-right corner): out along its leg (y top+0.475), right, into R3's pad 1
    r3 = pad_xy(board, "R3", "1")
    trunk(board, netinfo, "/MOD_EN", [(ex + 1.0, top + 0.475), (ex + 1.6, top + 0.475), r3], w)
    # GND (pin 4, top-left corner): up from its foot, left to a via clear of R1 and the IN trunk
    c19 = pad_xy(board, "C19", "2")
    trunk(board, netinfo, "GND", [(ex - 0.7, top + 0.3), (ex - 0.7, top - 0.4), (ex - 2.1, top - 0.4), c19], 0.3)
    trunk(board, netinfo, "GND", [c19, (c19[0], c19[1] - 0.95)], 0.3)
    via(board, netinfo, "GND", c19[0], c19[1] - 0.95)
    # DVDT (pin 7, bottom-left corner): down from its foot, then into C3's pad 1
    c3 = pad_xy(board, "C3", "1")
    trunk(board, netinfo, "/DVDT", [(ex - 0.7, bot - 0.3), (ex - 0.7, bot + 0.4), c3], w)
    # GND (pin 8): down past R4's left side to a via just below the package, so ILM can pass under it to R5
    trunk(board, netinfo, "GND", [(ex - 0.225, bot - 0.3), (ex - 0.225, bot + 0.8), (ex - 0.45, bot + 1.1)], w)
    via(board, netinfo, "GND", ex - 0.45, bot + 1.1)
    # ILM (pin 9): down, then into R4's pad 1 (R4 sits right of pin 8's GND track)
    r4 = pad_xy(board, "R4", "1")
    trunk(board, netinfo, "/ILM", [(ex + 0.225, bot - 0.3), (ex + 0.225, bot + 0.3), r4], w)
    # ILM on to R5 (the IMON series resistor) under C3: top layer, no vias, under pin 8's GND via
    r5 = pad_xy(board, "R5", "1")
    trunk(board, netinfo, "/ILM", [r4, (r4[0] - 0.7, r4[1] + 0.73), r5], w)
    # ITIMER (pin 10, bottom-right corner): out along its leg (y bot-0.475), right, down into C4's pad 1
    c4 = pad_xy(board, "C4", "1")
    trunk(board, netinfo, "/ITIMER", [(ex + 1.0, bot - 0.475), (ex + 1.5, bot - 0.475), (ex + 1.5, c4[1]), c4], w)


def hand_links(board, netinfo):
    """Short power links the autorouter kept missing, and MOD_SENSE's long run (module top-left pin -> the divider
    under F1) on the back layer, which is nearly empty under the module."""
    # +12V_OUT: F1's pad 2 down into R7's pad 1. A 0.4 mm tap off the 1.0 mm trunk (F1 -> J3): it feeds only the
    # MOD_SENSE divider (~20 uA). widths.py allows it as a +12V_OUT neck; the trunk itself is held at 1.0 mm.
    f2, r7a, r7b, r8a, c6a = (pad_xy(board, *rp) for rp in (("F1", "2"), ("R7", "1"), ("R7", "2"), ("R8", "1"), ("C6", "1")))
    trunk(board, netinfo, "+12V_OUT", [(f2[0], f2[1] + 1.5), r7a], 0.4)
    trunk(board, netinfo, "/MOD_SENSE", [r7b, r8a, c6a], 0.25)
    # +12V_IN: R1's top pad left and down onto the IN trunk
    r1 = pad_xy(board, "R1", "1")
    trunk(board, netinfo, "+12V_IN", [r1, (IN_X + 0.3, r1[1]), (IN_X + 0.3, EFUSE[1] - 0.25)], 0.4)
    # MOD_SENSE: module pin 39 (top row, x 2.76) down to a via, along the top on B.Cu under the module and under the
    # terminal's body (clear of its pins at y 3.5), down to a via beside R7's pad 2
    p39 = pad_xy(board, "U3", "39")
    va, vb = (p39[0], 2.85), (r7b[0] - 1.0, r7b[1])       # vb: beside R7's MOD_SENSE pad, right of the OUT trunk
    trunk(board, netinfo, "/MOD_SENSE", [p39, va], 0.25)
    via(board, netinfo, "/MOD_SENSE", *va)
    trunk(board, netinfo, "/MOD_SENSE", [va, (19.0, 2.85), (22.55, 6.4), (vb[0], 6.4), vb], 0.25, pcbnew.B_Cu)
    via(board, netinfo, "/MOD_SENSE", *vb)
    trunk(board, netinfo, "/MOD_SENSE", [vb, r7b], 0.25)
    # buck power loop (TPS54202, U2 rot 0: SW = pin 2 and VIN = pin 3 on the left)
    sw, l1a, l1b = pad_xy(board, "U2", "2"), pad_xy(board, "L1", "1"), pad_xy(board, "L1", "2")
    trunk(board, netinfo, "/BUCK_SW", [(sw[0] - 0.3, sw[1]), (l1a[0] + 0.3, sw[1])], 0.6)
    c11, c12 = pad_xy(board, "C11", "1"), pad_xy(board, "C12", "1")
    trunk(board, netinfo, "+3V3", [(l1b[0], c11[1]), c11], 0.6)
    trunk(board, netinfo, "+3V3", [(l1b[0], c11[1]), (l1b[0], c12[1]), c12], 0.6)
    vin, c7, d2k = pad_xy(board, "U2", "3"), pad_xy(board, "C7", "1"), pad_xy(board, "D2", "1")
    trunk(board, netinfo, "+12V_BUCK", [vin, (vin[0], vin[1] + 1.6), (c7[0], vin[1] + 1.6), c7], 0.4)   # through C8's pad 1
    trunk(board, netinfo, "+12V_BUCK", [d2k, (c7[0], d2k[1])], 0.4)
    # C9 (boot cap) pad 2 over the top of U2 to L1's pad 1 (SW), clear of pin 1 (GND); pad 1 to pin 6 (BOOT)
    c9a, c9b, bt = pad_xy(board, "C9", "1"), pad_xy(board, "C9", "2"), pad_xy(board, "U2", "6")
    trunk(board, netinfo, "/BUCK_SW", [c9b, (l1a[0], c9b[1]), (l1a[0], l1a[1] - 1.2)], 0.6)
    trunk(board, netinfo, "/BUCK_BOOT", [bt, (c9a[0], bt[1]), c9a], 0.25)
    g1 = pad_xy(board, "U2", "1")                    # GND pin: its own plane via under the package, beside the pin
    trunk(board, netinfo, "GND", [g1, (g1[0] + 1.14, g1[1])], 0.4)
    via(board, netinfo, "GND", g1[0] + 1.14, g1[1], d=0.5)      # 0.5 mm: 0.2 mm clear of pins 1 and 6
    # feedback: R10/R9/C10's FB pads on one short column, joined to pin 4; their 3V3 ends on a column on the right
    fb, r10, r9, c10 = pad_xy(board, "U2", "4"), pad_xy(board, "R10", "1"), pad_xy(board, "R9", "2"), pad_xy(board, "C10", "2")
    trunk(board, netinfo, "/BUCK_FB", [fb, r10, r9, c10], 0.25)
    trunk(board, netinfo, "+3V3", [pad_xy(board, "R9", "1"), pad_xy(board, "C10", "1")], 0.4)
    c10a = pad_xy(board, "C10", "1")                 # their own drop into the +3V3 plane, above C10 (left of C1)
    trunk(board, netinfo, "+3V3", [c10a, (c10a[0] - 0.475, c10a[1] - 0.95)], 0.4)
    via(board, netinfo, "+3V3", c10a[0] - 0.475, c10a[1] - 0.95)
    # +3V3: the buck output, the module's supply pin, the RS-485 chip and the USB ESD array each drop straight into
    # the In2.Cu +3V3 plane through a via beside the pad (the router does the small parts' 3V3 the same way)
    v1, v2, v3, v4 = (6.9, c11[1]), (2.76, 17.3), (33.4, 8.0), (41.30, 13.1)
    trunk(board, netinfo, "+3V3", [c11, v1], 0.6)
    p2 = pad_xy(board, "U3", "2")
    trunk(board, netinfo, "+3V3", [p2, v2], 0.5)
    u5, u4 = pad_xy(board, "U5", "8"), pad_xy(board, "U4", "5")
    trunk(board, netinfo, "+3V3", [u5, v3], 0.4)
    g5 = pad_xy(board, "U5", "5")                    # U5's GND pin: its plane via just below the pin, clear of JP1
    trunk(board, netinfo, "GND", [g5, (g5[0] + 0.43, g5[1] + 0.9)], 0.3)
    via(board, netinfo, "GND", g5[0] + 0.43, g5[1] + 0.9)
    trunk(board, netinfo, "+3V3", [u4, v4], 0.4)
    c17 = pad_xy(board, "C17", "1")                  # the array's rail cap, up beside U4 to the same via
    trunk(board, netinfo, "+3V3", [c17, (v4[0], c17[1] - 0.75), v4], 0.4)
    for v in (v1, v2, v3, v4):
        via(board, netinfo, "+3V3", *v)
    trunk(board, netinfo, "+3V3", [v2, pad_xy(board, "TP5", "1")], 0.5, pcbnew.B_Cu)
    # TP6 (+12V_OUT, back): a via on the terminal feed and a short back-layer stub
    tp6 = pad_xy(board, "TP6", "1")
    j31 = pad_xy(board, "J3", "1")
    via(board, netinfo, "+12V_OUT", j31[0], tp6[1])
    trunk(board, netinfo, "+12V_OUT", [(j31[0], tp6[1]), tp6], 0.4, pcbnew.B_Cu)
    usb_links(board, netinfo)


def usb_links(board, netinfo):
    """The USB-C corner, drawn. The data pins are interleaved at 0.5 mm (B6 D+, A7 D-, A6 D+, B7 D-), and the pins
    below them (CC1, VBUS, GND) all leave to the left, so nothing can run down on the left. D- (A7/B7) is joined
    right of the pins, under the connector body, and runs down the top layer between the shell tabs into U4 pin 3;
    D+ (B6/A6) is joined left of the pins, crosses under them on the back, runs down between the tabs and comes up
    beside U4 pin 1 (U4 turned 180 so both sit on its right). VBUS keeps its hop left of the pins (both pad pairs
    joined on the back round D+'s via) and runs down the back to its TVS (D4)."""
    B, w = pcbnew.B_Cu, 0.2                  # 0.2 mm between the 0.3 mm pins
    a6, a7, b6, b7 = (pad_xy(board, "J2", n) for n in ("A6", "A7", "B6", "B7"))
    xl, xr = a7[0] - 1.025, a7[0] + 1.145        # 0.2 / 0.32 mm clear of the pin ends, left and right
    # D-: A7 / B7 joined on the right, down the top layer between the shell tabs into U4 pin 3
    u43 = pad_xy(board, "U4", "3")
    trunk(board, netinfo, "/USB_CDN", [a7, (xr, a7[1]), (xr, b7[1]), b7], w)
    trunk(board, netinfo, "/USB_CDN", [(xr, a7[1]), (u43[0] - 0.44, a7[1]), (u43[0] - 0.44, u43[1] - 0.1)], 0.25)  # ends in the pad
    # D+: B6 / A6 joined on the left, a via beside the join, the back layer under the pins and down between the tabs,
    # a via below U4 pin 1
    u41 = pad_xy(board, "U4", "1")
    trunk(board, netinfo, "/USB_CDP", [b6, (xl, b6[1]), (xl, a6[1]), a6], w)
    p_via = (xl - 0.6, a7[1])
    trunk(board, netinfo, "/USB_CDP", [(xl, p_via[1]), p_via], w)
    via(board, netinfo, "/USB_CDP", *p_via)
    p_drop = (u41[0] + 1.26, u41[1])             # right of pin 1, 0.3 mm clear of it
    trunk(board, netinfo, "/USB_CDP", [p_via, (p_drop[0] - 0.3, p_via[1]), (p_drop[0] - 0.3, p_drop[1] - 0.55), p_drop],
          0.25, B)                                 # x 52.7: clear of the front shell slot
    via(board, netinfo, "/USB_CDP", *p_drop)
    trunk(board, netinfo, "/USB_CDP", [p_drop, u41], 0.25)
    # ... and on from pin 1 towards the module (the clamp in line): down, west under C17, to a via clear of VBUS
    p_out = (u41[0] - 8.44, u41[1] + 2.4)
    trunk(board, netinfo, "/USB_CDP", [u41, (u41[0], p_out[1]), p_out], 0.25)
    via(board, netinfo, "/USB_CDP", *p_out)
    # CC1 (A5, under D-'s join): a via just right of the pin, then down the back between D- and D+ to R21
    a5, r21 = pad_xy(board, "J2", "A5"), pad_xy(board, "R21", "1")
    c_via, c_end = (xr + 0.45, a5[1]), (r21[0], r21[1] + 1.025)
    trunk(board, netinfo, "/USB_CC1", [a5, c_via], w)
    via(board, netinfo, "/USB_CC1", *c_via)
    trunk(board, netinfo, "/USB_CC1", [c_via, (xr + 1.15, c_via[1] + 0.7), (xr + 1.15, r21[1] - 1.3), c_end], 0.25, B)
    via(board, netinfo, "/USB_CC1", *c_end)
    trunk(board, netinfo, "/USB_CC1", [c_end, r21], 0.25)
    # VBUS: the two pad pairs (A4/B9 and A9/B4) joined on the back left of D+'s via, then down the back to D4
    va1, va2 = pad_xy(board, "J2", "A4"), pad_xy(board, "J2", "B4")
    xv = va1[0] - 1.7
    for p_ in (va1, va2):
        trunk(board, netinfo, "VBUS", [p_, (xv, p_[1])], 0.3)
        via(board, netinfo, "VBUS", xv, p_[1])
    trunk(board, netinfo, "VBUS", [(xv, va2[1]), (xv - 0.655, va2[1] + 0.65), (xv - 0.655, va1[1] - 0.65),
                                   (xv, va1[1])], 0.3, B)
    d4 = pad_xy(board, "D4", "1")
    v_up = (xv, d4[1] - 0.45)                    # below D+'s run west to the module
    trunk(board, netinfo, "VBUS", [(xv, va1[1]), v_up], 0.3, B)
    via(board, netinfo, "VBUS", *v_up)
    trunk(board, netinfo, "VBUS", [v_up, d4], 0.3)


# ---- board-frame copies of the layout constants, for check_place.py, silk.py and stitch.py
def to_board(x, y):
    return x + OX, y + OY


B_NOTCH = to_board(*NOTCH)
B_TERM_PIN1 = to_board(*TERM_PIN1)
B_TP_POS = {r: to_board(*p) for r, p in TP_POS.items()}
B_MOD = to_board(MOD_X, MOD_Y)
# no vias here: the antenna guard and the rail grooves (board frame, x0, y0, x1, y1)
B_NO_VIA = [(0.0, 0.0, OX, ANT_Y1 + OY), (0.0, 0.0, W, RAIL), (0.0, H - RAIL, W, H)]


def build():
    net_file = os.path.join(tempfile.gettempdir(), "sfmn-board.net")
    subprocess.run([CLI, "sch", "export", "netlist", "--format", "kicadsexpr", "-o", net_file, SCH],
                   check=True, capture_output=True)
    comps, nets = sexpr.read_netlist(net_file)
    fp_cache = {ref: load_fp(c["footprint"]) for ref, c in comps.items()}

    board = pcbnew.BOARD()
    board.SetCopperLayerCount(4)               # F signal / In1 GND plane / In2 +3V3 plane / B signal
    tb = board.GetTitleBlock()
    tb.SetTitle("Split-flap controller-mini v0.1"); tb.SetRevision("0.1"); tb.SetDate("2026-12-18")
    tb.SetCompany("Split-Flap Display")
    tb.SetComment(0, "Generated by scripts/gen_board.py per design/DESIGN-1.md")

    netinfo = {}
    for name in sorted(nets):
        ni = pcbnew.NETINFO_ITEM(board, name)
        board.Add(ni)
        netinfo[name] = ni
    pin_net = {(r, p): n for n, pins in nets.items() for r, p in pins}

    auto = {r for r, _, _ in AUTO}
    missing = sorted(set(comps) - set(PLACE) - auto)
    assert not missing, f"unplaced: {missing}"
    for ref, c in sorted(comps.items(), key=lambda kv: kv[0] in auto):
        m = fp_cache[ref]
        m.SetReference(ref)
        m.SetValue(c["value"])
        for k, v in c["fields"].items():
            if k in ("Footprint", "Datasheet", "Description") or not v:
                continue
            m.SetField(k, v)
            m.GetField(k).SetVisible(False)
        m.SetPath(pcbnew.KIID_PATH("/" + c["uuid"]))
        if c["dnp"]:
            m.SetDNP(True)
        for pad in m.Pads():
            n = pin_net.get((ref, pad.GetNumber()))
            if n:
                pad.SetNet(netinfo[n])
        if ref.startswith("TP"):
            m.SetLocalZoneConnection(pcbnew.ZONE_CONNECTION_FULL)
        board.Add(m)
        if ref in auto:
            continue
        x, y, rot, side, anchor = PLACE[ref]
        m.SetPosition(pcbnew.VECTOR2I(0, 0))
        m.SetOrientationDegrees(rot)
        if side == "B":
            m.Flip(V(0, 0), pcbnew.FLIP_DIRECTION_LEFT_RIGHT)
        if anchor is not None:
            p = [pd for pd in m.Pads() if pd.GetNumber() == anchor][0].GetPosition()
            m.SetPosition(pcbnew.VECTOR2I(mm(x + OX) - p.x, mm(y + OY) - p.y))
        else:
            m.SetPosition(V(x, y))
        m.Value().SetLayer(pcbnew.B_Fab if side == "B" else pcbnew.F_Fab)
        if ref in SOLID:
            m.SetLocalZoneConnection(pcbnew.ZONE_CONNECTION_FULL)

    autoplace(board)
    power_trunks(board, netinfo)
    outline(board)
    keepout(board, "M3 notch", circle(NOTCH[0], NOTCH[1], NOTCH_KEEPOUT), fills=False)
    # antenna guard: no copper anywhere in the strip left of the module (layout x -7..0), full height, every layer
    keepout(board, "antenna", box(-OX, -OY, 0.0, LH + OY), fills=False, pads=True)
    # rail grooves: no tracks or vias (the GND pour may run through)
    keepout(board, "top rail", box(-OX, -OY, LW, 0.0), fills=True)
    keepout(board, "bottom rail", box(-OX, LH, LW, LH + OY), fills=True)
    rect = box(-OX + 0.3, -OY + 0.3, LW - 0.3, LH + OY - 0.3)
    # outer pours: thermal spokes (no tombstoning on the 0603s, no heat-sunk through-hole pins); U1 and the module
    # are solid by their footprints. Inner planes: solid to SMD-free vias, spokes on through-hole pins.
    for layer in (pcbnew.B_Cu, pcbnew.F_Cu):
        zone(board, netinfo, "GND", layer, rect).SetMinThickness(mm(0.25))
    for net, layer, nm in (("GND", pcbnew.In1_Cu, "GND plane"), ("+3V3", pcbnew.In2_Cu, "3V3 plane")):
        zone(board, netinfo, net, layer, rect, name=nm).SetPadConnection(pcbnew.ZONE_CONNECTION_THT_THERMAL)
    board.GetDesignSettings().SetAuxOrigin(pcbnew.VECTOR2I(0, 0))   # board corner: Gerbers, drill and CPL share one frame
    board.GetDesignSettings().SetGridOrigin(pcbnew.VECTOR2I(0, 0))
    pcbnew.SaveBoard(PCB, board)
    write_stackup(PCB)
    subprocess.run(["python", os.path.join(HERE, "gen_project.py")], check=False, capture_output=True)
    return board


STACKUP = """\t\t(stackup
\t\t\t(layer "F.SilkS" (type "Top Silk Screen"))
\t\t\t(layer "F.Paste" (type "Top Solder Paste"))
\t\t\t(layer "F.Mask" (type "Top Solder Mask") (thickness 0.01))
\t\t\t(layer "F.Cu" (type "copper") (thickness 0.035))
\t\t\t(layer "dielectric 1" (type "prepreg") (thickness 0.2104) (material "7628") (epsilon_r 4.4) (loss_tangent 0.02))
\t\t\t(layer "In1.Cu" (type "copper") (thickness 0.0152))
\t\t\t(layer "dielectric 2" (type "core") (thickness 1.065) (material "FR4") (epsilon_r 4.6) (loss_tangent 0.02))
\t\t\t(layer "In2.Cu" (type "copper") (thickness 0.0152))
\t\t\t(layer "dielectric 3" (type "prepreg") (thickness 0.2104) (material "7628") (epsilon_r 4.4) (loss_tangent 0.02))
\t\t\t(layer "B.Cu" (type "copper") (thickness 0.035))
\t\t\t(layer "B.Mask" (type "Bottom Solder Mask") (thickness 0.01))
\t\t\t(layer "B.Paste" (type "Bottom Solder Paste"))
\t\t\t(layer "B.SilkS" (type "Bottom Silk Screen"))
\t\t\t(copper_finish "HAL lead-free")
\t\t\t(dielectric_constraints no)
\t\t)
"""


def write_stackup(path):
    """JLC04161H-7628 (1.6 mm: 1 oz outer, 0.5 oz inner, 0.2104 mm prepreg, 1.065 mm core) into the board file's
    setup, and the inner layers typed as power planes, so the Gerber job file and the DSN export carry them."""
    t = open(path, encoding="utf-8").read()
    t = re.sub(r"\t\t\(stackup\n.*?\n\t\t\)\n", "", t, flags=re.S)
    t = t.replace("\t(setup\n", "\t(setup\n" + STACKUP, 1)
    t = t.replace('(4 "In1.Cu" signal)', '(4 "In1.Cu" power)').replace('(6 "In2.Cu" signal)', '(6 "In2.Cu" power)')
    open(path, "w", encoding="utf-8").write(t)


if __name__ == "__main__":
    b = build()
    print("wrote", PCB, len(b.GetFootprints()), "footprints")
    if NO_ROOM:
        sys.exit(f"NO ROOM for {NO_ROOM}")
