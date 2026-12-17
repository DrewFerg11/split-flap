"""Silkscreen: connector pin names and the board name first, then every reference where it clears
pads, edges, other parts and other text; drop footprint silk that overhangs the board edge.

    "C:/Program Files/KiCad/10.0/bin/python.exe" silk.py

References that find no room are hidden on silk (they stay on the Fab layer).
"""
import math, os, sys
import pcbnew

HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.environ.get("SILK_PCB") or os.path.join(os.path.dirname(HERE), "split-flap-controller-direct.kicad_pcb")
sys.path.insert(0, HERE)
from gen_board import W, H  # noqa: E402
TXT, THK, GAP = 0.8, 0.15, 0.12      # JLC: stroke >= 0.15 mm; 0.8 mm text needs "high-precision silkscreen"
from gen_board import TERM_PIN1_X, TERM_Y, FUSE_Y, FUSE_X, BUS_Y, TP_POS, DK_TOP_Y, DK_USB_X, PLACE  # noqa: E402
# References in fixed spots where the automatic search would land them somewhere odd:
# the jack's under it, the dev board rows' at their pin-1 end; each fuse's under it
PINNED = {"J1": (47.6, 27.45, 0), "J9": (2.4, DK_TOP_Y, 90), "J8": (2.4, DK_TOP_Y + 25.4, 90)}
PINNED.update({f"F{_i + 1}": (_x, 12.55, 0) for _i, _x in enumerate(FUSE_X)})
# the grid under the dev board (gen_board.py): each 0603's name in the gap above it, the transistors' above them
for _ref in ("R12", "R11", "R23", "R25", "R24", "R26", "R13", "R18", "R27", "R16", "C11"):
    PINNED[_ref] = (PLACE[_ref][0], PLACE[_ref][1] - 1.4, 0)
for _ref in ("Q3", "Q5", "Q4"):
    PINNED[_ref] = (PLACE[_ref][0], PLACE[_ref][1] - 2.3, 0)
# the Kelvin filter and VBUS resistors stand upright under the socket row: names upright, left of each
for _ref in ("R30", "R29", "R31"):
    PINNED[_ref] = (PLACE[_ref][0] - 1.25, PLACE[_ref][1], 90)
for _ref in ("R5", "R4"):
    PINNED[_ref] = (PLACE[_ref][0] - 1.25, PLACE[_ref][1], 90)
# the two LED rows: MOD names above, STAT names below
for _ref in ("R14", "D3"):
    PINNED[_ref] = (PLACE[_ref][0], PLACE[_ref][1] - 1.45, 0)
for _ref in ("R19", "D4"):
    PINNED[_ref] = (PLACE[_ref][0], PLACE[_ref][1] + 1.45, 0)
# the buck: U1's name above it (left of C2), C2's above C2, C3's below C3 (2026-12-17, JLC preview)
PINNED.update({"U1": (38.0, 33.45, 0), "C2": (40.7, 31.05, 0), "C3": (39.1, 40.35, 0)})
# tried first, still collision-checked
PREFER = {}
# holes need no name; test pads carry net names; the row terminals carry their row number (J2-J5 on the back)
HIDE = {"H1", "H2", "H3", "H4", "J2", "J3", "J4", "J5"} | {f"TP{i}" for i in range(1, 9)}

# Labels: (text, x, y, size, angle, layer). Top side: what each pin is, read with the board in hand.
TOP, BOT = pcbnew.F_SilkS, pcbnew.B_SilkS
PIN_NAMES = ("12V", "GND", "A", "B", "EN")          # pin 1 .. 5, right to left (terminals rotated 180)
TP_NAMES = {"TP1": "12V", "TP2": "MOD", "TP3": "5V", "TP4": "3V3", "TP5": "GND", "TP6": "SH+", "TP7": "ALRT", "TP8": "GATE"}
LABELS = []
for _i, _x in enumerate(TERM_PIN1_X):
    for _k, _n in enumerate(PIN_NAMES):
        _dx = {0: 0.3, 1: -0.3}.get(_k, 0.0)           # 12V and GND nudged apart: three letters each on a 2.54 pitch
        LABELS.append((_n, _x - _k * 2.54 + _dx, 7.95, 0.8, 0, TOP))
        LABELS.append((_n, _x - _k * 2.54 + _dx, 7.95, 0.8, 0, BOT))
    LABELS.append((f"{_i + 1}", FUSE_X[_i] - 4.0, FUSE_Y, 1.5, 0, TOP))     # row number left of its fuse
    LABELS.append((f"ROW {_i + 1} J{_i + 2}", _x - 5.08, 11.0, 0.9, 0, BOT))
for _r, _n in TP_NAMES.items():                         # test pads (back): net name under each pad
    # TP1/TP6 sit just above the dev board's top row: names above them. The row under it alternates above / below
    _row = [k for k in TP_POS if TP_POS[k][1] == TP_POS["TP5"][1]]
    _dy = -1.75 if _r in ("TP1", "TP6") or (_r in _row and _row.index(_r) % 2) else 1.75
    LABELS.append((_n, TP_POS[_r][0], TP_POS[_r][1] + _dy, 0.8, 0, BOT))
LABELS += [
    # board name on the bus, between fuses 3 and 4 and over the jack
    ("CONTROLLER DIRECT v0.1", 46.5, 14.25, 1.0, 0, TOP),
    ("MOD", 2.3, 23.4, 0.8, 0, TOP), ("STAT", 2.3, 25.6, 0.8, 0, TOP),
    # which way the dev board goes in (it fits either way round, and backwards puts 5 V on a GPIO): the sockets'
    # own outlines, "ANTENNA" at the front end, "USB" at the back end
    ("USB", 58.75, DK_TOP_Y + 10.4, 1.0, 90, TOP), ("ANTENNA", 1.3, DK_TOP_Y + 12.7, 1.0, 90, TOP),
    # back side (mirrored): name, maker, date; the jack and USB ends; test pads
    ("SPLIT-FLAP CONTROLLER-DIRECT v0.1", 28.0, DK_TOP_Y + 17.0, 1.5, 0, BOT),
    ("by DrewFerg11  2026-12", 28.0, DK_TOP_Y + 19.4, 1.0, 0, BOT),
    ("TEST", 4.2, TP_POS["TP5"][1], 0.8, 0, BOT),
    ("12V IN  12 V ONLY  centre +", 49.0, 26.4, 0.9, 0, BOT), ("USB", 57.5, DK_TOP_Y + 6.0, 1.0, 90, BOT),
]



def mm(v):
    return pcbnew.FromMM(v)


def rect(bb, grow=0.0):
    return (pcbnew.ToMM(bb.GetX()) - grow, pcbnew.ToMM(bb.GetY()) - grow,
            pcbnew.ToMM(bb.GetRight()) + grow, pcbnew.ToMM(bb.GetBottom()) + grow)


def hit(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def main():
    b = pcbnew.LoadBoard(PCB)
    fps = list(b.GetFootprints())
    old_labels = [d for d in b.GetDrawings() if d.GetClass() in ("PCB_TEXT", "PCB_SHAPE")
                  and d.GetLayer() in (pcbnew.F_SilkS, pcbnew.B_SilkS)]
    # footprint silk that overhangs the board edge (the R/A chain connectors) goes -- removed at
    # the very end: SWIG loses its typing for later footprints after a Remove()
    doomed = []
    for fp in fps:
        for g in fp.GraphicalItems():
            if g.GetLayer() in (pcbnew.F_SilkS, pcbnew.B_SilkS) and g.GetClass() != "PCB_TEXT":
                x0, y0, x1, y1 = rect(g.GetBoundingBox())
                if x0 < 0.2 or x1 > W - 0.2 or y0 < 0.2 or y1 > H - 0.2:
                    doomed.append((fp, g))
    doomed_ids = {id(g) for _, g in doomed}
    for fp in fps:                              # JLC's minimum silk line is 0.15 mm
        for g in fp.GraphicalItems():
            if g.GetLayer() in (pcbnew.F_SilkS, pcbnew.B_SilkS) and g.GetClass() != "PCB_TEXT" and g.GetWidth() < mm(0.15):
                g.SetWidth(mm(0.15))

    blocked = {pcbnew.F_SilkS: [], pcbnew.B_SilkS: []}
    for fp in fps:
        for p in fp.Pads():
            r = rect(p.GetBoundingBox(), 0.15)
            if p.IsOnLayer(pcbnew.F_Cu):
                blocked[pcbnew.F_SilkS].append(r)
            if p.IsOnLayer(pcbnew.B_Cu):
                blocked[pcbnew.B_SilkS].append(r)
        for g in fp.GraphicalItems():          # the footprints' own outline silk
            if g.GetLayer() in blocked and g.GetClass() != "PCB_TEXT" and not any(g == d for _, d in doomed):
                blocked[g.GetLayer()].append(rect(g.GetBoundingBox(), 0.05))
    # vias are tented (no mask opening), so silk may cross them
    crt = {}
    for fp in fps:
        side = pcbnew.B_CrtYd if fp.IsFlipped() else pcbnew.F_CrtYd
        crt[fp.GetReference()] = (fp.IsFlipped(), rect(fp.GetCourtyard(side).BBox()))

    for text, x, y, size, angle, layer in LABELS:
        t = pcbnew.PCB_TEXT(b)
        t.SetText(text); t.SetLayer(layer)
        t.SetTextSize(pcbnew.VECTOR2I(mm(size), mm(size))); t.SetTextThickness(mm(max(0.15, size * 0.15)))
        t.SetPosition(pcbnew.VECTOR2I(mm(x), mm(y))); t.SetTextAngleDegrees(angle)
        t.SetMirrored(layer == BOT)
        t.SetHorizJustify(pcbnew.GR_TEXT_H_ALIGN_CENTER)
        b.Add(t)
        w, h = len(text) * size * 0.75, size
        if angle:
            w, h = h, w
        blocked[layer].append((x - w / 2 - 0.3, y - h / 2 - 0.25, x + w / 2 + 0.3, y + h / 2 + 0.25))

    placed = hidden = 0
    for fp in sorted(fps, key=lambda f: -rect(f.GetCourtyard(pcbnew.B_CrtYd if f.IsFlipped() else pcbnew.F_CrtYd).BBox())[2]):
        ref = fp.Reference()
        if fp.GetReference() in HIDE:
            ref.SetVisible(False)
            continue
        layer = pcbnew.B_SilkS if fp.IsFlipped() else pcbnew.F_SilkS
        ref.SetLayer(layer)
        ref.SetTextSize(pcbnew.VECTOR2I(mm(TXT), mm(TXT))); ref.SetTextThickness(mm(THK))
        ref.SetKeepUpright(True)
        flipped, (x0, y0, x1, y1) = crt[fp.GetReference()]
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        n = len(fp.GetReference())
        w, h = n * TXT * 0.75 + 0.2, TXT + 0.2
        cands = []
        # one rule for every part: the reference sits above it, centred (then nudged along the part),
        # else below, else beside; sideways text only when nothing upright fits
        half = max(0.0, (x1 - x0 - w) / 2)
        shifts = [0.0] + [d * k for k in range(1, 8) for d in (0.35, -0.35) if abs(d * k) <= half + 0.01]
        for rot, tw, th in ((0, w, h), (90, h, w)):
            for dx in shifts:
                cands.append((cx + dx, y0 - th / 2 - GAP, rot, tw, th))
            for dx in shifts:
                cands.append((cx + dx, y1 + th / 2 + GAP, rot, tw, th))
            cands += [(x0 - tw / 2 - GAP, cy, rot, tw, th), (x1 + tw / 2 + GAP, cy, rot, tw, th)]
        for rot, tw, th in ((0, w, h), (90, h, w)):          # wider search: a ring 0.5-3 mm out
            for d in (0.6, 1.2, 1.8, 2.6):
                for k in range(16):
                    a = k * math.pi / 8
                    rx, ry = (x1 - x0) / 2 + tw / 2 + d, (y1 - y0) / 2 + th / 2 + d
                    cands.append((cx + rx * math.cos(a), cy + ry * math.sin(a), rot, tw, th))
        if fp.IsDNP():                                          # pads-only parts: label inside the outline
            cands.append((cx, cy, 90 if (y1 - y0) > (x1 - x0) else 0, h if (y1 - y0) > (x1 - x0) else w,
                          w if (y1 - y0) > (x1 - x0) else h))
        ok = None
        if fp.GetReference() in PREFER:
            x, y, rot = PREFER[fp.GetReference()]
            cands.insert(0, (x, y, rot) + ((w, h) if rot == 0 else (h, w)))
        if fp.GetReference() in PINNED:                       # hand-picked spots for the main parts
            x, y, rot = PINNED[fp.GetReference()]
            tw, th = (w, h) if rot == 0 else (h, w)
            ok = (x, y, rot, (x - tw / 2, y - th / 2, x + tw / 2, y + th / 2))
            cands = []
        for ci, (x, y, rot, tw, th) in enumerate(cands):
            r = (x - tw / 2, y - th / 2, x + tw / 2, y + th / 2)
            if os.environ.get("SILK_DEBUG") and ci == 0 and cands:
                why = [("silk/pad", q) for q in blocked[layer] if hit(r, q)] + [("courtyard " + o, c) for o, (fl, c) in crt.items() if o != fp.GetReference() and fl == flipped and hit(r, c)]
                if why:
                    print("DBG", fp.GetReference(), "above blocked by", [(k, tuple(round(v, 1) for v in q)) for k, q in why][:3])
            if r[0] < 0.3 or r[1] < 0.3 or r[2] > W - 0.3 or r[3] > H - 0.3:
                continue
            if any(hit(r, q) for q in blocked[layer]):
                continue
            if any(hit(r, c) for other, (fl, c) in crt.items() if other != fp.GetReference() and fl == flipped) or                     (not fp.IsDNP() and hit(r, (x0, y0, x1, y1))):
                continue
            ok = (x, y, rot, r)
            break
        if ok:
            x, y, rot, r = ok
            ref.SetVisible(True)
            ref.SetTextAngleDegrees(rot)
            ref.SetPosition(pcbnew.VECTOR2I(mm(x), mm(y)))
            blocked[layer].append((r[0] - 0.05, r[1] - 0.05, r[2] + 0.05, r[3] + 0.05))
            placed += 1
        else:
            ref.SetVisible(False)
            hidden += 1

    for fp, g in doomed:
        fp.Remove(g)
    for t in old_labels:                       # a re-run replaces the previous labels
        b.Remove(t)

    pcbnew.SaveBoard(PCB, b)
    print(f"removed {len(doomed)} overhanging silk segments")
    print(f"references placed {placed}, hidden {hidden}")


if __name__ == "__main__":
    main()
