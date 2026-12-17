"""Generate split-flap-controller-direct.kicad_pcb (60 x 56.5 mm, 2 layers) from the schematic netlist.

    "C:/Program Files/KiCad/10.0/bin/python.exe" gen_board.py

Deterministic: outline, mounting holes, footprint placement, the locked power copper (trunks and islands), the
dev-board antenna keep-out, hole keep-outs, GND pours. The rest of the routing is a later step (autoroute.py).
Re-running this script discards all routing.

Board frame: mm, origin at the top-left corner, +x right, +y down, seen from outside the display's right-hand end
cap (DESIGN-1 s9): the display's front is the left edge, its back the right edge. Top to bottom: the row terminals
(wires enter from above) and their fuses on the +12V_MOD bus; the power band (jack at the back edge -> F5 -> Q1 ->
shunt -> Q2, whose drain tab sits on the bus; buck; switch control; INA226); the ESP32-S3 dev board, USB at the back
edge, antenna overhanging the front edge.
"""
import math, os, subprocess, sys, tempfile
import pcbnew

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sexpr  # noqa: E402

NAME = "split-flap-controller-direct"
PROJ = os.path.dirname(HERE)
PCB = os.path.join(PROJ, NAME + ".kicad_pcb")
SCH = os.path.join(PROJ, NAME + ".kicad_sch")
CLI = r"C:/Program Files/KiCad/10.0/bin/kicad-cli.exe"
FPDIR = r"C:/Program Files/KiCad/10.0/share/kicad/footprints"
PROJ_FP = os.path.join(PROJ, NAME + ".pretty")

W, H, CORNER = 60.0, 56.5, 2.0
HOLES = [(3.5, 10.1), (56.5, 10.1),                    # M3, a 53 x 34.5 mm rectangle: top corners beside F1 / F4,
         (3.5, 44.6), (56.5, 44.6)]                     # bottom pair under the dev board (sockets: pull it to reach
#                                                         them). The front one sits under the antenna end: if Wi-Fi in
#                                                         the closed cap is weak, use a nylon screw there
HOLE_KEEPOUT = 3.5      # radius: no non-GND copper under a 5.5 mm screw head (+0.75)

# Row terminals (DB125-2.54-5P on the Phoenix MPT 2.54 pattern), wire entry up. Rotated 180: pin 1 (12V) is the
# right-hand pin of each block, pin 5 (ENUM) the left. Blocks 13.18 wide on a 14.3 pitch.
TERM_Y = 3.5
TERM_PIN1_X = [1.96 + i * 14.3 + 11.67 for i in range(4)]       # 13.63, 27.93, 42.23, 56.53
FUSE_Y = 10.2
FUSE_X = [10.05 + i * 13.3 for i in range(4)]      # 10.05 ... 49.95
BUS_Y, BUS_W = 13.9, 3.5                            # +12V_MOD bus under the fuses
# ESP32-S3 dev board (DevKitC-1 layout, rows 25.4 apart; controller-rail's board): 63 x 28 mm incl. the module's
# antenna overhang, pin 1 7.7 mm from the antenna end, pin 22 1.5 mm from the USB end. USB end at the back edge.
# Always in two 1 x 22 female sockets (8.5 mm): the parts under it may be up to ~5 mm tall.
DK_ROW = 25.4
DK_USB_X = W + 0.2                     # USB-C faces 0.2 mm past the back edge, flush with the barrel jack's face
DK_PIN22_X = DK_USB_X - 1.5            # 58.7
DK_PIN1_X = DK_PIN22_X - 21 * 2.54     # 5.36
DK_ANT_X = DK_USB_X - 63.0             # -2.8: the antenna overhangs the front edge
DK_TOP_Y = 29.15                       # J9 (G, TX, RX, 1, 2 ...) row; J8 (3V3 ... 5V, G) row = +25.4
DK_BOT_Y = DK_TOP_Y + DK_ROW
DK_Y0, DK_Y1 = DK_TOP_Y - (28 - DK_ROW) / 2, DK_TOP_Y - (28 - DK_ROW) / 2 + 28
ANT_KEEPOUT_X = DK_ANT_X + 6.5 + 0.7  # 4.4: carrier copper-free under the antenna end (+0.7 margin)
# Power path, one row under the bus, right to left: jack (back edge, rotated 180 so the opening faces +x, front face
# 0.2 mm past the edge) -> F5 (upright) -> Q1 (tab toward F5) -> shunt (lying) -> Q2 (rot 90: tab up on the bus)
PWR_Y = 22.42                          # jack pin 1, F5's centre, Q1's tab; Q1's source lead and the shunt sit 2.28 lower
JACK_PIN1_X, JACK_Y = W + 0.2 - 13.7, PWR_Y
Q1_X, Q1_Y = 35.0, PWR_Y
Q2_X, Q2_Y = 17.2, 19.66
RS_X, RS_Y = 24.65, PWR_Y + 2.43   # 0.15 below Q1's source lead: clear of D1's outline
F5_X = 42.1

# Parts that may sit under the dev board (sockets: ~8.5 mm up; nothing hot, nothing that has to be seen or probed)
LOW = ("R_0603", "C_0603", "C_1206", "SOT-23", "SOIC-8", "MSOP", "SolderJumper", "L_Changjiang", "D_SMA")


def mm(v):
    return pcbnew.FromMM(v)


def V(x, y):
    return pcbnew.VECTOR2I(mm(x), mm(y))


# ============================================================================ placement
# ref: (x, y, rotation, side, anchor pad or None = footprint origin)
PLACE = {}


def place(ref, x, y, rot=0, side="F", anchor=None):
    PLACE[ref] = (x, y, rot, side, anchor)


for i, (x, y) in enumerate(HOLES):
    place(f"H{i + 1}", x, y)

# top edge: row terminals and their fuses (pin 2 of each fuse toward its terminal's pin 1)
for i, x in enumerate(TERM_PIN1_X):
    place(f"J{i + 2}", x, TERM_Y, 180, anchor="1")
    place(f"F{i + 1}", FUSE_X[i], FUSE_Y, 0)
# between the fuses, above the bus: +12V_MOD bulk and discharge (F1-F2), MOD LED (F2-F3), MOD_SENSE top (F3-F4)
place("C10", 17.5, 8.5, 0)
place("R28", 17.5, 11.0, 0)
place("R14", 31.2, 8.4, 0)
place("D3", 31.2, 10.8, 180)
place("R15", 45.0, 10.2, 90)

# power band
place("J1", JACK_PIN1_X, JACK_Y, 180, anchor="1")
place("F5", F5_X, PWR_Y, 90)                  # upright: pad 1 (jack side) down, pad 2 up toward Q1's tab island
place("Q1", Q1_X, Q1_Y, 0)                    # tab right, gate lead top left, source lead bottom left
place("RS1", RS_X, RS_Y, 180)                 # pad 1 (+12V_PROT) right at Q1's source, pad 4 (+12V) left at Q2's
place("Q2", Q2_X, Q2_Y, 90)
place("D1", 25.6, 19.17, 90)                  # SMAJ15A above the shunt, cathode (bottom) to +12V_PROT at Q1's source
place("DZ1", 30.9, 17.3, 0)                   # Q1 Vgs clamp above Q1: cathode (left) to +12V_PROT, anode to the gate
place("R1", 35.0, 17.3, 0)
place("C13", 22.6, 19.5, 90)                  # input bulk at Q2's source
# left of Q2, under the corner hole: the Miller cap and Cgs at Q2's gate, +12V_MOD bulk and discharge straight off
# the bus, the MOD and status LEDs (names on the silk beside them); the board name along the front edge
place("C9", 12.4, 18.4, 90)                   # gate (bottom) - drain tab (top)
place("C12", 12.4, 23.0, 90)                  # Cgs
place("C10", 5.4, 18.6, 270)                  # +12V_MOD (top) to GND
place("R28", 8.0, 18.6, 270)
place("R15", 10.2, 20.6, 270)                 # MOD_SENSE top, off +12V_MOD here (the divider's bottom is under the dev board)
place("R14", 5.6, 23.4, 0)                    # MOD LED
place("D3", 8.65, 23.4, 180)
place("R19", 5.6, 25.6, 0)                    # status LED (GPIO15)
place("D4", 8.65, 25.6, 180)

# test pads: bare pads on the back. MOD, 12V and SH+ sit right under their own copper (Q2's tab island, the exit vias
# of the +12V and +12V_PROT islands); the rest in a row under the dev board's top row. Names beside them on the back.
TP_ROW_Y = DK_TOP_Y + 4.6
TP_POS = {ref: (8.0 + k * 2.6, TP_ROW_Y) for k, ref in enumerate(("TP5", "TP8", "TP7", "TP3", "TP4"))}
V12_EXIT = (19.48, 26.9)               # +12V exit via under Q2's source lead
VPROT_EXIT = (30.7, 26.9)              # +12V_PROT exit via under Q1's source lead
TP_POS.update({"TP2": (Q2_X, Q2_Y + 1.1), "TP1": V12_EXIT, "TP6": VPROT_EXIT})
for ref, (x, y) in TP_POS.items():
    place(ref, x, y, side="B")

# dev board rows: pin 1 at the antenna end (left), pins run +x
place("J9", DK_PIN1_X, DK_TOP_Y, 90, anchor="1")
place("J8", DK_PIN1_X, DK_BOT_Y, 90, anchor="1")

# ---- under the dev board, on a grid: 0603s 3.3 mm apart in rows 2.8 mm apart, references above
# switch control by the top row's front end (Q2's gate crosses the row there)
for k, ref in enumerate(("Q3", "Q5", "Q4")):
    place(ref, 8.0 + k * 4.6, 33.3, 0)
for r, row in enumerate((("R12", "R11", "R23", "R25"), ("R24", "R26", "R13", "R18"), ("R27", "R16", "C11"))):
    for k, ref in enumerate(row):
        place(ref, 8.6 + k * 3.3, 37.2 + r * 2.8, 0)
# INA226: the Kelvin pair comes straight down from the shunt between J9's pins 8-9 and 9-10 into R30 / R29
place("R30", DK_PIN1_X + 7.5 * 2.54, 33.5, 270)
place("R29", DK_PIN1_X + 8.5 * 2.54, 33.5, 270)
place("U2", 25.7, 37.8, 0)
place("R31", 29.5, 33.5, 270)
place("C15", 30.4, 37.3, 90)
place("C14", 30.4, 40.5, 90)
# 5 V buck (controller-rail's block)
place("U1", 39.1, 36.1, 180)
place("C1", 42.5, 36.1, 270)
place("C2", 40.7, 32.7, 0)
place("C3", 39.1, 38.8, 0)
place("L1", 47.3, 36.1, 0)
place("C5", 52.1, 35.0, 0)
place("C6", 52.1, 37.6, 0)
place("R2", 35.7, 34.6, 90)
place("R3", 35.7, 38.1, 90)
place("C4", 34.0, 34.6, 90)
place("D2", 56.3, 36.6, 90)                   # cathode (+5V) down toward the 5V pin (J8 21)
place("C7", DK_PIN1_X + 20 * 2.54, 50.6, 90)
# RS-485 by GPIO4-6, bias/termination, ENUM by GPIO7
place("U3", 15.0, 48.6, 0)
place("R5", 9.6, 46.6, 90)
place("R4", 9.6, 50.4, 90)
place("C8", 20.2, 46.6, 90)
for k, ref in enumerate(("R6", "R8", "JP1", "R7")):
    place(ref, 22.8 + k * 2.6, 46.9, 90)
place("R9", 21.0, 51.4, 0)
place("R10", 24.4, 51.4, 0)
place("D6", 28.4, 50.9, 0)
# I2C pull-ups, board ID, TRIP_SENSE cap: each under its GPIO (J8 12, 13, 15, 16)
for ref, pin in (("R21", 12), ("R17", 13), ("R22", 15), ("C16", 16)):
    place(ref, DK_PIN1_X + (pin - 1) * 2.54, 50.6, 90)


# ============================================================================ build helpers
LOCAL_3D = {"Fuse_1812_4532Metric"}     # KiCad 10 ships no model: ../part-models (as on the controller board)


def set_local_model(m, name):
    old = list(m.Models())                  # Models() hands back copies: rebuild the list instead
    new = pcbnew.FP_3DMODEL()
    new.m_Filename = f"${{KIPRJMOD}}/part-models/{name}.step"
    if old:
        new.m_Offset, new.m_Scale, new.m_Rotation = old[0].m_Offset, old[0].m_Scale, old[0].m_Rotation
    new.m_Show = True
    m.Models().clear()
    m.Add3DModel(new)


def load_fp(fpid):
    lib, name = fpid.split(":")
    path = PROJ_FP if lib == "sfcm" else f"{FPDIR}/{lib}.pretty"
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
        ol.Append(mm(x), mm(y))
    board.Add(z)
    return z


def box(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def keepout(board, name, pts, fills=False):
    """No tracks or vias on either copper layer (pads allowed); zone fills only if fills=True."""
    k = pcbnew.ZONE(board)
    k.SetIsRuleArea(True); k.SetZoneName(name)
    k.SetLayerSet(pcbnew.LSET.AllCuMask())
    k.SetDoNotAllowTracks(True); k.SetDoNotAllowVias(True); k.SetDoNotAllowPads(False)
    k.SetDoNotAllowZoneFills(not fills); k.SetDoNotAllowFootprints(False)
    ol = k.Outline(); ol.NewOutline()
    for x, y in pts:
        ol.Append(mm(x), mm(y))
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
    """W x H rectangle with rounded corners."""
    r, k = CORNER, CORNER * (1 - 0.70710678)
    seg(board, (r, 0), (W - r, 0)); arc(board, (W - r, 0), (W - k, k), (W, r))
    seg(board, (W, r), (W, H - r)); arc(board, (W, H - r), (W - k, H - k), (W - r, H))
    seg(board, (W - r, H), (r, H)); arc(board, (r, H), (k, H - k), (0, H - r))
    seg(board, (0, H - r), (0, r)); arc(board, (0, r), (k, k), (r, 0))


def devkit_outline(board):
    """The dev board's outline (incl. the antenna overhang) on User.Drawings, and its PCB outline on the silk."""
    x0, x1 = DK_ANT_X, DK_USB_X
    for a, b in (((x0, DK_Y0), (x1, DK_Y0)), ((x1, DK_Y0), (x1, DK_Y1)), ((x1, DK_Y1), (x0, DK_Y1)), ((x0, DK_Y1), (x0, DK_Y0))):
        seg(board, a, b, pcbnew.Dwgs_User, 0.1)
    seg(board, (DK_ANT_X + 6.5, DK_Y0), (DK_ANT_X + 6.5, DK_Y1), pcbnew.Dwgs_User, 0.1)   # antenna ends here
    t = pcbnew.PCB_TEXT(board)
    t.SetText("ESP32-S3 dev board (<- antenna   USB ->)"); t.SetLayer(pcbnew.Dwgs_User)
    t.SetPosition(V(30, DK_Y0 + 3.0)); t.SetTextSize(V(1.0, 1.0)); t.SetTextThickness(mm(0.15))
    board.Add(t)


def pad_xy(board, ref, num):
    fp = board.FindFootprintByReference(ref)
    p = [q for q in fp.Pads() if q.GetNumber() == num][0].GetPosition()
    return pcbnew.ToMM(p.x), pcbnew.ToMM(p.y)


def trunk(board, netinfo, net, pts, w, layer=pcbnew.F_Cu):
    """A locked polyline of track: the high-current paths, so the autorouter never narrows them."""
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


def build():
    net_file = os.path.join(tempfile.gettempdir(), "sfcm-board.net")
    subprocess.run([CLI, "sch", "export", "netlist", "--format", "kicadsexpr", "-o", net_file, SCH],
                   check=True, capture_output=True)
    comps, nets = sexpr.read_netlist(net_file)
    fp_cache = {ref: load_fp(c["footprint"]) for ref, c in comps.items()}   # before any board load

    board = pcbnew.BOARD()
    board.SetCopperLayerCount(2)
    tb = board.GetTitleBlock()
    tb.SetTitle("Split-flap controller-direct v0.1"); tb.SetRevision("0.1"); tb.SetDate("2026-12-14")
    tb.SetCompany("Split-Flap Display")
    tb.SetComment(0, "Generated by scripts/gen_board.py per design/DESIGN-1.md")

    netinfo = {}
    for name in sorted(nets):
        ni = pcbnew.NETINFO_ITEM(board, name)
        board.Add(ni)
        netinfo[name] = ni
    pin_net = {(r, p): n for n, pins in nets.items() for r, p in pins}

    missing = sorted(set(comps) - set(PLACE))
    assert not missing, f"unplaced: {missing}"
    for ref, c in sorted(comps.items()):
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
        if ref in ("J1", "J2", "J3", "J4", "J5") or ref.startswith("TP"):   # no room for spokes (J8/J9: in the footprint)
            m.SetLocalZoneConnection(pcbnew.ZONE_CONNECTION_FULL)
        x, y, rot, side, anchor = PLACE[ref]
        board.Add(m)
        m.SetPosition(V(0, 0))
        m.SetOrientationDegrees(rot)
        if side == "B":
            m.Flip(V(0, 0), pcbnew.FLIP_DIRECTION_LEFT_RIGHT)
        if anchor is not None:
            p = [pd for pd in m.Pads() if pd.GetNumber() == anchor][0].GetPosition()
            m.SetPosition(pcbnew.VECTOR2I(mm(x) - p.x, mm(y) - p.y))
        else:
            m.SetPosition(V(x, y))
        m.Value().SetLayer(pcbnew.B_Fab if side == "B" else pcbnew.F_Fab)

    F, B = pcbnew.F_Cu, pcbnew.B_Cu
    # ---------------------------------------------------------------- power copper (locked)
    # jack centre pin -> F5's lower pad (2.5 mm)
    j1, f5a, f5b = pad_xy(board, "J1", "1"), pad_xy(board, "F5", "1"), pad_xy(board, "F5", "2")
    trunk(board, netinfo, "+12V_JACK", [(j1[0], f5a[1] - 0.6), (f5a[0], f5a[1] - 0.6)], 2.5)
    # +12V_IN: F5's upper pad -> Q1's tab, an island on both layers (Q1's heat copper)
    tab1 = pad_xy(board, "Q1", "2")
    trunk(board, netinfo, "+12V_IN", [(f5b[0], f5b[1] + 0.3), (tab1[0], f5b[1] + 0.3)], 2.5)
    isl = box(tab1[0] - 3.3, Q1_Y - 3.5, f5b[0] + 1.6, f5a[1] - 1.6)
    zone(board, netinfo, "+12V_IN", F, isl, prio=2, full=True, name="Q1 tab +12V_IN")
    zone(board, netinfo, "+12V_IN", F, box(tab1[0] - 3.3, Q1_Y, tab1[0] + 3.3, Q1_Y + 4.2), prio=3, full=True,
         name="Q1 tab +12V_IN (below)")
    zone(board, netinfo, "+12V_IN", B, box(tab1[0] - 3.3, Q1_Y - 3.5, tab1[0] + 4.1, Q1_Y + 4.2), prio=2, full=True,
         name="Q1 tab +12V_IN (B)")
    # heat vias outside the tab pad (a via in the pad wicks solder away from the tab joint): a column between the tab
    # and F5, a row under the tab, both under solder mask on the island
    tab1_x1 = tab1[0] + 3.2                    # the tab pad's right edge (pad 6.4 x 5.8)
    for y in (Q1_Y - 2.2, Q1_Y - 0.8, Q1_Y + 0.6):
        via(board, netinfo, "+12V_IN", tab1_x1 + 0.55, y)
    for dx in (-2.2, 0.0, 2.2):
        via(board, netinfo, "+12V_IN", tab1[0] + dx, Q1_Y + 3.65)
    # +12V_PROT: shunt pad 1, Q1's source lead, D1's cathode (and DZ1, TP6, R31)
    s1, q1s, d1k = pad_xy(board, "RS1", "1"), pad_xy(board, "Q1", "3"), pad_xy(board, "D1", "1")
    trunk(board, netinfo, "+12V_PROT", [(s1[0] + 0.45, s1[1]), q1s], 1.2)       # end clear of SH_P's sense pad
    # exits: the router can't enter the islands (autoroute.py keep-outs), so each island gets a via just outside
    trunk(board, netinfo, "+12V_PROT", [q1s, VPROT_EXIT], 0.6)
    via(board, netinfo, "+12V_PROT", *VPROT_EXIT)
    # R31 (INA226 VBUS) under the dev board: down between J9's pins 10 and 11 (the router doesn't find this gap)
    r31, g31 = pad_xy(board, "R31", "1"), DK_PIN1_X + 9.5 * 2.54
    trunk(board, netinfo, "+12V_PROT", [VPROT_EXIT, (g31, VPROT_EXIT[1] + 1.1), (g31, r31[1] - 1.3), r31], 0.4)
    trunk(board, netinfo, "+12V_PROT", [d1k, (s1[0], s1[1] - 1.4)], 1.6)          # D1 down onto pad 1
    dz = pad_xy(board, "DZ1", "1")                                               # DZ1 down Q1's lead side
    trunk(board, netinfo, "+12V_PROT", [dz, (q1s[0] - 1.55, dz[1] + 0.9), (q1s[0] - 1.55, s1[1] - 1.2),
                                         (s1[0] + 0.3, s1[1] - 1.2)], 0.4)
    zone(board, netinfo, "+12V_PROT", F, box(s1[0] - 1.0, s1[1] - 2.0, q1s[0] + 1.15, s1[1] + 2.0), prio=2, full=True,
         name="+12V_PROT")
    # +12V: Q2's source lead + shunt pad 4; C13 (input bulk) from above
    q2s, s4 = pad_xy(board, "Q2", "3"), pad_xy(board, "RS1", "4")
    trunk(board, netinfo, "+12V", [q2s, (s4[0] - 0.3, s4[1])], 1.2)              # end clear of SH_N's sense pad
    trunk(board, netinfo, "+12V", [q2s, V12_EXIT], 0.6)
    via(board, netinfo, "+12V", *V12_EXIT)
    c13 = pad_xy(board, "C13", "1")
    trunk(board, netinfo, "+12V", [c13, (s4[0], s4[1] - 1.1)], 0.8)
    zone(board, netinfo, "+12V", F, box(q2s[0] - 0.6, s4[1] - 2.0, s4[0] + 1.0, s4[1] + 2.0), prio=2, full=True,
         name="+12V at Q2")
    # +12V_MOD: Q2's tab on the bus; the bus under the fuses; drops to each fuse
    tab2 = pad_xy(board, "Q2", "2")
    isl2 = box(tab2[0] - 3.6, BUS_Y - BUS_W / 2, tab2[0] + 3.6, tab2[1] + 3.2)
    zone(board, netinfo, "+12V_MOD", F, isl2, prio=2, full=True, name="Q2 tab +12V_MOD")
    zone(board, netinfo, "+12V_MOD", B, box(tab2[0] - 3.6, BUS_Y - 1.4, tab2[0] + 3.6, tab2[1] + 3.2), prio=2, full=True,
         name="Q2 tab +12V_MOD (B)")
    # heat vias in the bus just above the tab pad (none in the pad), down to the back island under the tab
    for dx in (-2.4, -0.8, 0.8, 2.4):
        via(board, netinfo, "+12V_MOD", tab2[0] + dx, BUS_Y)
    # C10 / R28 (bulk, discharge) left of Q2: straight up onto the bus
    c10, r28 = pad_xy(board, "C10", "1"), pad_xy(board, "R28", "1")
    c10b = (c10[0], BUS_Y + 0.7)                 # C10 sits just left of the bus's rounded end: join it inside the end
    trunk(board, netinfo, "+12V_MOD", [c10, c10b, (c10[0] + 0.6, BUS_Y)], 0.6)
    trunk(board, netinfo, "+12V_MOD", [r28, (r28[0], BUS_Y)], 0.6)
    r15, r14 = pad_xy(board, "R15", "1"), pad_xy(board, "R14", "1")
    trunk(board, netinfo, "+12V_MOD", [r28, (r15[0], r28[1]), r15], 0.6)                 # R15 beside R28
    trunk(board, netinfo, "+12V_MOD", [c10b, (3.7, 16.4), (3.7, r14[1]), r14], 0.6)               # MOD LED, past C10
    c9 = pad_xy(board, "C9", "2")                               # Miller cap into Q2's drain tab
    trunk(board, netinfo, "+12V_MOD", [c9, (tab2[0] - 2.9, c9[1])], 0.6)
    trunk(board, netinfo, "+12V_MOD", [c9, (c9[0], BUS_Y)], 0.6)                 # and straight up onto the bus
    f1x = pad_xy(board, "F1", "1")[0]
    f4x = pad_xy(board, "F4", "1")[0]
    trunk(board, netinfo, "+12V_MOD", [(f1x - 0.5, BUS_Y), (f4x - 1.0, BUS_Y)], BUS_W)   # end clear of the jack's pin 3
    for i in range(4):
        fx, fy = pad_xy(board, f"F{i + 1}", "1")
        trunk(board, netinfo, "+12V_MOD", [(fx, BUS_Y), (fx, fy)], 1.5)
        f2 = pad_xy(board, f"F{i + 1}", "2")
        jp = pad_xy(board, f"J{i + 2}", "1")
        if i == 3:      # row 4: up first, then along under the terminal body, clear of H2's screw head
            trunk(board, netinfo, f"/ROW{i + 1}_12V", [f2, (f2[0], 6.2)], 1.5)
            trunk(board, netinfo, f"/ROW{i + 1}_12V", [(f2[0], 6.2), (f2[0], 5.5), (jp[0], 5.5), jp], 1.05)
        else:
            trunk(board, netinfo, f"/ROW{i + 1}_12V", [f2, (jp[0], f2[1]), jp], 1.5)

    # Kelvin pair: from the sense pads toward the shunt's middle, straight down past the power band and between
    # J9's pins to the INA226 filter (R29/R30) under the dev board
    sp, sn = pad_xy(board, "RS1", "2"), pad_xy(board, "RS1", "3")
    r29, r30 = pad_xy(board, "R29", "1"), pad_xy(board, "R30", "1")
    gap_n = DK_PIN1_X + 7.5 * 2.54           # between J9 pins 8 and 9
    gap_p = DK_PIN1_X + 8.5 * 2.54           # between J9 pins 9 and 10
    xn = RS_X + (0.22 if sn[0] > RS_X else -0.22)   # each 0.22 mm off the shunt's centre line, inside its sense pad
    xp = RS_X + (0.22 if sp[0] > RS_X else -0.22)
    yo = RS_Y + 2.6                                  # below the lands (they end 2.0 mm off the centre line)
    trunk(board, netinfo, "/SH_N", [(xn, RS_Y), (xn, yo), (xn, DK_TOP_Y - 3.0), (gap_n, DK_TOP_Y - 1.6),
                                     (gap_n, DK_TOP_Y + 1.6), r30], 0.2)
    trunk(board, netinfo, "/SH_P", [(xp, RS_Y), (xp, yo), (gap_p, yo + 0.8), (gap_p, DK_TOP_Y + 1.6), r29], 0.2)

    outline(board)
    devkit_outline(board)
    # under the antenna end of the dev board: no copper but the row pins
    keepout(board, "ESP32 antenna", box(0, DK_Y0 - 0.5, ANT_KEEPOUT_X, DK_Y1 + 0.5))
    # under the screw heads: tracks and vias out; GND pour allowed (power islands are placed clear by hand)
    for i, (hx, hy) in enumerate(HOLES):
        keepout(board, f"M3 head H{i + 1}", circle(hx, hy, HOLE_KEEPOUT), fills=True)

    # GND pours: whole board on both layers
    rect = box(0.3, 0.3, W - 0.3, H - 0.3)
    zone(board, netinfo, "GND", B, rect)
    zone(board, netinfo, "GND", F, rect)

    board.GetDesignSettings().SetAuxOrigin(V(0, 0))
    board.GetDesignSettings().SetGridOrigin(V(0, 0))
    pcbnew.SaveBoard(PCB, board)
    # SaveBoard rewrites the .kicad_pro with default net classes: put the project's back
    subprocess.run(["python", os.path.join(HERE, "gen_project.py")], check=False, capture_output=True)
    return board


if __name__ == "__main__":
    b = build()
    print("wrote", PCB, len(b.GetFootprints()), "footprints")
