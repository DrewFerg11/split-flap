"""Generate split-flap-controller-rail.kicad_pcb (57.5 x 66.2 mm, 2 layers) from the schematic netlist.

    "C:/Program Files/KiCad/10.0/bin/python.exe" gen_board.py

Deterministic: outline, mounting holes, footprint placement, antenna keep-out, GND pours. Routing is a
later step. Re-running this script discards all routing.

Board frame: mm, origin at the top-left corner, +x right, +y down. The dev board sits in J2/J3 with its
USB ports at the left edge and its antenna past the right edge. Wires land on the top edge (12 V in,
shunt sense, trunk); the bench port J5 (vertical female 1x5) sits in the bottom band beside the panel header (DESIGN-1 s8).
"""
import os, subprocess, sys, tempfile
import pcbnew

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sexpr  # noqa: E402

NAME = "split-flap-controller-rail"
PROJ = os.path.dirname(HERE)
PCB = os.path.join(PROJ, NAME + ".kicad_pcb")
SCH = os.path.join(PROJ, NAME + ".kicad_sch")
CLI = r"C:/Program Files/KiCad/10.0/bin/kicad-cli.exe"
FPDIR = r"C:/Program Files/KiCad/10.0/share/kicad/footprints"

W, H, CORNER = 57.5, 66.2, 2.0
# ESP32-S3-DevKitC-1 (N16R8), from the seller's drawing: 63 x 28 mm overall incl. the module's antenna
# overhang; pins 2.54 pitch, rows 25.4 apart (Drew measured his board, 2026-11-28: 25.4 c-c, 11 holes on perfboard).
# Pin 1 is 7.7 from the antenna end, pin 22 is 1.5 from the USB end.
DK_ROW = 25.4
DK_USB_X = 0.5                         # USB end of the dev board, 0.5 inside the left edge
DK_PIN22_X = DK_USB_X + 1.5
DK_PIN1_X = DK_PIN22_X + 21 * 2.54     # 55.34
DK_ANT_X = DK_USB_X + 63.0             # antenna end, 6 mm past the right edge
DK_TOP_Y = 27.0                        # J2 (3V3 ... 5V, G) row; J3 row = +22.86
DK_BOT_Y = DK_TOP_Y + DK_ROW
DK_Y0, DK_Y1 = DK_TOP_Y - (28 - DK_ROW) / 2, DK_TOP_Y - (28 - DK_ROW) / 2 + 28
HOLES = [(3.6, 3.6), (W - 3.6, 3.6), (3.6, H - 3.6), (W - 3.6, H - 3.6)]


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

# dev board sockets: pin 1 at the antenna end (right), pins run -x
place("J2", DK_PIN1_X, DK_TOP_Y, 270, anchor="1")
place("J3", DK_PIN1_X, DK_BOT_Y, 270, anchor="1")

# top edge: screw terminals, wires enter from the top (rot 180)
place("J1", 21.55, 5.5, 180, anchor="1")       # 12 V in: pin 1 +12V_IN right, pin 2 GND left
place("J6", 31.7, 5.4, 180, anchor="1")       # shunt sense
place("J4", 48.0, 5.4, 180, anchor="1")       # trunk: GND A B ENUM, right to left

# 12 V protection, under J1 / J6
place("F1", 21.0, 14.0, 0)
place("Q1", 26.0, 14.5, 270)
place("DZ1", 26.0, 18.5, 0)
place("R1", 22.0, 17.2, 0)
place("D1", 12.5, 15.0, 180)
place("C12", 7.6, 16.3, 90)                 # 75 pF feedforward across R2 (FB divider)                  # SMAJ15A, cathode (pad 1) right toward +12V

# INA226 + shunt filter, under J6 / J4 left
place("R11", 30.0, 13.0, 90)
place("R12", 33.0, 13.0, 90)
place("C9", 36.0, 13.0, 90)
place("U5", 33.0, 18.0, 0)
place("C10", 37.5, 17.0, 90)
place("R13", 37.5, 20.5, 90)

# RS-485 protection, termination, bias: under J4
place("D3", 44.0, 13.0, 0)
place("R8", 48.5, 13.0, 90)
place("JP1", 51.5, 13.5, 90)
place("R6", 41.0, 18.5, 90)
place("R7", 43.5, 18.5, 90)
place("TP4", 47.0, 18.5, 0)                   # A
place("TP5", 50.0, 18.5, 0)                   # B
place("TP6", 53.0, 18.5, 0)                   # ENUM

# 5 V buck, top band left: 12 V in, 5 V out to J2 pin 21 (5V) from above, so no wide track has to
# cross a socket row (0.84 mm between the socket pads: only <= 0.4 mm tracks fit between them).
# U1 rot 180 puts VIN/SW/GND on the right (pins 3/2/1 top to bottom), FB/EN/BOOT on the left.
# C1 straddles VIN and GND right beside the pins; the SW trace passes between C1's pads to L1.
place("U1", 11.0, 21.0, 180)
place("C1", 14.4, 21.0, 270)                  # 10u input, pad 1 (+12V) at the top by VIN
place("C2", 12.6, 17.6, 0)                    # 100n input
place("C3", 11.0, 23.7, 0)                    # boot: BOOT (lower left) to SW
place("L1", 19.2, 21.0, 0)
place("C4", 24.5, 21.4, 0)
place("C5", 24.5, 23.9, 0)
place("R2", 7.6, 19.5, 90)                    # FB divider beside FB (upper left)
place("R3", 7.6, 23.0, 90)
place("D2", 4.0, 18.5, 90)                    # SS34 into the 5V pin
place("C6", 5.0, 24.2, 0)
place("R19", 36.5, 23.2, 0)                   # INA226 Vbus feed
place("TP1", 40.0, 22.5, 0)                   # +12V
place("TP2", 43.0, 22.5, 0)                   # +5V
place("TP3", 46.0, 22.5, 0)                   # +3V3
place("TP7", 49.0, 22.5, 0)                   # GND

place("J9", 52.7, 21.7, 90, anchor="1")       # fan header: pin 1 +12V, pin 2 FAN_N (low side)

# under the dev board (between the socket rows, ~8.5 mm of headroom, signals only): I2C and button
# pull-ups (middle), ENUM buffer and RS-485 transceiver by GPIO4-7 (right)
place("R17", 24.0, 33.0, 90)
place("R18", 26.0, 33.0, 90)
place("R16", 33.0, 33.0, 90)
place("C11", 35.0, 33.0, 90)
place("U4", 29.0, 40.5, 0)
place("R9", 29.0, 43.5, 0)
place("R10", 29.0, 37.5, 0)
place("C8", 31.8, 40.5, 90)
place("U3", 38.0, 41.5, 0)
place("C7", 43.0, 41.5, 90)
place("R4", 38.0, 37.0, 0)
place("R5", 38.0, 46.3, 0)

# bottom band: J7 left; right of it J5 under the J3 row (pin labels between) with SW1 below it, so plugs and
# cables never cover the button; the status/power LEDs in the pocket above H3. J5 is a vertical female socket now (2026-11-30), so the band is 1.3 mm shorter.
place("J7", 12.8, H - 4.03, 90, anchor="1")   # PANEL 2x7 shrouded, pins run +x, pin 1 lower left
place("J5", 35.7, 57.33, 90, anchor="1")      # bench port, vertical female socket under the J3 row, pins run +x
place("SW1", 40.8, 62.05, 0)                   # below J5, clear of plugs and cables
place("D4", 2.0, 56.6, 90)
place("D5", 5.0, 56.6, 90)
# under the dev board, left: J8 as bare pads (solder wires, run them out the sides with the dev board off),
# the LED, panel and fan resistors, the fan MOSFET and flyback diode
# J8 / J10: identical 8-pad strips (DNP), mirrored 10.5 mm in from each side edge, pins run +y
EXP_X, EXP_Y = 10.5, DK_TOP_Y + 3.75
place("J8", EXP_X, EXP_Y, 0, anchor="1")
place("J10", W - EXP_X, EXP_Y, 0, anchor="1")
place("R20", 4.5, 33.5, 0)                    # DO pull-up
place("R23", 4.5, 37.0, 0)                    # RESET series
place("R22", 4.5, 40.5, 0)                    # LED1
place("R21", 4.5, 44.0, 0)                    # LED2
place("R24", 4.5, 47.5, 0)                    # LED3 (12 V)
place("R27", 15.5, 33.5, 0)                    # NEXT series
place("R28", 15.5, 37.0, 0)                    # DO series
place("R14", 15.5, 40.5, 0)                   # status LED
place("R15", 15.5, 44.0, 0)                   # power LED
place("R25", 20.5, 33.5, 0)                   # fan gate series
place("R26", 20.5, 37.0, 0)                   # fan gate pull-down
place("Q2", 21.0, 44.5, 0)                    # fan MOSFET
place("D6", 21.0, 48.6, 0)                    # fan flyback


# ============================================================================ build helpers
LOCAL_3D = {"Fuse_1812_4532Metric"}     # KiCad 10 ships no model: ../part-models (see its README)


def load_fp(fpid):
    lib, name = fpid.split(":")
    m = pcbnew.FootprintLoad(f"{FPDIR}/{lib}.pretty", name)
    assert m is not None, fpid
    m.SetFPID(pcbnew.LIB_ID(lib, name))
    if name in LOCAL_3D:
        old = list(m.Models())                  # Models() hands back copies: rebuild the list instead
        new = pcbnew.FP_3DMODEL()
        new.m_Filename = f"${{KIPRJMOD}}/part-models/{name}.step"
        new.m_Offset, new.m_Scale, new.m_Rotation, new.m_Show =             old[0].m_Offset, old[0].m_Scale, old[0].m_Rotation, True
        m.Models().clear()
        m.Add3DModel(new)
    return m


def zone(board, netinfo, net, layer, pts, prio=0):
    z = pcbnew.ZONE(board)
    z.SetLayer(layer); z.SetNet(netinfo[net]); z.SetAssignedPriority(prio)
    z.SetMinThickness(mm(0.2)); z.SetLocalClearance(mm(0.25)); z.SetThermalReliefGap(mm(0.3))
    z.SetThermalReliefSpokeWidth(mm(0.4)); z.SetPadConnection(pcbnew.ZONE_CONNECTION_THERMAL)
    z.SetIslandRemovalMode(pcbnew.ISLAND_REMOVAL_MODE_ALWAYS)
    ol = z.Outline(); ol.NewOutline()
    for x, y in pts:
        ol.Append(mm(x), mm(y))
    board.Add(z)


def keepout(board, name, pts):
    """No tracks, vias or pours on either copper layer (pads allowed: the socket's pin 1 sits inside)."""
    k = pcbnew.ZONE(board)
    k.SetIsRuleArea(True); k.SetZoneName(name)
    k.SetLayerSet(pcbnew.LSET.AllCuMask())
    k.SetDoNotAllowTracks(True); k.SetDoNotAllowVias(True); k.SetDoNotAllowPads(False)
    k.SetDoNotAllowZoneFills(True); k.SetDoNotAllowFootprints(False)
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
    """The dev board's footprint on User.Drawings (incl. the antenna overhang), for reference."""
    for a, b in (((DK_USB_X, DK_Y0), (DK_ANT_X, DK_Y0)), ((DK_ANT_X, DK_Y0), (DK_ANT_X, DK_Y1)),
                 ((DK_ANT_X, DK_Y1), (DK_USB_X, DK_Y1)), ((DK_USB_X, DK_Y1), (DK_USB_X, DK_Y0))):
        seg(board, a, b, pcbnew.Dwgs_User, 0.1)
    seg(board, (DK_ANT_X - 6.5, DK_Y0), (DK_ANT_X - 6.5, DK_Y1), pcbnew.Dwgs_User, 0.1)   # antenna starts here
    t = pcbnew.PCB_TEXT(board)
    t.SetText("ESP32-S3-DevKitC-1 (USB here <-   antenna ->)"); t.SetLayer(pcbnew.Dwgs_User)
    t.SetPosition(V(28, DK_Y0 + 1.5)); t.SetTextSize(V(1.0, 1.0)); t.SetTextThickness(mm(0.15))
    board.Add(t)


def build():
    net_file = os.path.join(tempfile.gettempdir(), "sfct-board.net")
    subprocess.run([CLI, "sch", "export", "netlist", "--format", "kicadsexpr", "-o", net_file, SCH],
                   check=True, capture_output=True)
    comps, nets = sexpr.read_netlist(net_file)
    fp_cache = {ref: load_fp(c["footprint"]) for ref, c in comps.items()}   # before any board load

    board = pcbnew.BOARD()
    board.SetCopperLayerCount(2)
    tb = board.GetTitleBlock()
    tb.SetTitle("Split-flap controller-rail v0.2"); tb.SetRevision("0.2"); tb.SetDate("2026-12-16")
    tb.SetCompany("Split-Flap Display"); tb.SetComment(0, "Generated by scripts/gen_board.py per design/DESIGN-1.md")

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
        if ref == "U5":       # VSSOP-10: its own pads are 0.15 apart, under the 0.2 net-class clearance
            m.SetLocalClearance(mm(0.15))
        if ref == "J1":       # Kangnex WJ500V-5.08 (C8465), current LCSC drawing rev A 2024-03-10: PCB hole 1.50 mm
            for pad in m.Pads():
                pad.SetDrillSize(pcbnew.VECTOR2I(mm(1.5), mm(1.5)))
        if ref in ("J2", "J3", "J5", "J7", "J8", "J10"):   # sockets, 2x7 header, pad strips: tracks between pins starve GND spokes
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

    # U5 (VSSOP-10) GND pins sit between signal pins: pin 2 joins pin 1 (stitch.py fans pin 1 out), pin 7
    # gets a hand-placed via 1.55 out along its pad
    u5 = board.FindFootprintByReference("U5")
    pad = {q.GetNumber(): q.GetPosition() for q in u5.Pads()}

    def gtrack(a, b):
        t = pcbnew.PCB_TRACK(board)
        t.SetStart(a); t.SetEnd(b); t.SetWidth(mm(0.2)); t.SetLayer(pcbnew.F_Cu)
        t.SetNet(netinfo["GND"]); t.SetLocked(True); board.Add(t)
    gtrack(pad["2"], pad["1"])
    x, y = pcbnew.ToMM(pad["7"].x) + 1.55, pcbnew.ToMM(pad["7"].y)
    gtrack(pad["7"], V(x, y))
    v = pcbnew.PCB_VIA(board)
    v.SetPosition(V(x, y)); v.SetWidth(mm(0.6)); v.SetDrill(mm(0.3)); v.SetNet(netinfo["GND"]); v.SetLocked(True)
    board.Add(v)

    outline(board)
    devkit_outline(board)
    # under the module end of the dev board, nearest the antenna: no copper but the socket pins
    keepout(board, "ESP32 antenna side", [(W - 4.5, DK_TOP_Y + 1.9), (W, DK_TOP_Y + 1.9), (W, DK_BOT_Y - 1.9),
                                          (W - 4.5, DK_BOT_Y - 1.9)])

    # GND pours: whole board on both layers
    rect = [(0.3, 0.3), (W - 0.3, 0.3), (W - 0.3, H - 0.3), (0.3, H - 0.3)]
    zone(board, netinfo, "GND", pcbnew.B_Cu, rect)
    zone(board, netinfo, "GND", pcbnew.F_Cu, rect)

    board.GetDesignSettings().SetAuxOrigin(V(0, 0))
    board.GetDesignSettings().SetGridOrigin(V(0, 0))
    pcbnew.SaveBoard(PCB, board)
    # SaveBoard rewrites the .kicad_pro with default net classes: put the project's back
    subprocess.run(["python", os.path.join(HERE, "gen_project.py")], check=False, capture_output=True)
    return board


if __name__ == "__main__":
    b = build()
    print("wrote", PCB, len(b.GetFootprints()), "footprints")
