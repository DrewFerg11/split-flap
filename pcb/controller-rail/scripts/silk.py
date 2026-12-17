"""Silkscreen: connector pin names and the board name first, then every reference where it clears
pads, edges, other parts and other text; drop footprint silk that overhangs the board edge.

    "C:/Program Files/KiCad/10.0/bin/python.exe" silk.py

References that find no room are hidden on silk (they stay on the Fab layer).
"""
import math, os, sys
import pcbnew

HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.environ.get("SILK_PCB") or os.path.join(os.path.dirname(HERE), "split-flap-controller-rail.kicad_pcb")
sys.path.insert(0, HERE)
from gen_board import W, H  # noqa: E402
TXT, THK, GAP = 0.8, 0.15, 0.12      # JLC: stroke >= 0.15 mm; 0.8 mm text needs "high-precision silkscreen"
# hand-placed (never moved by the search): hole names on the edge side of each hole (above H1/H2, below H3/H4);
# connector references: J1/J6/J4 at the start of their pin-label row, J5 right of its pins
PINNED = {"H1": (3.6, 1.2, 0), "H2": (53.9, 1.2, 0), "H3": (3.6, 65.0, 0), "H4": (53.9, 65.0, 0),
          "J1": (14.1, 11.8, 0), "J6": (26.0, 10.1, 0), "J4": (35.6, 10.1, 0), "J5": (49.7, 57.33, 0), "D3": (40.7, 13.0, 0), "R7": (43.5, 16.4, 0), "R2": (6.3, 19.5, 90), "C12": (6.3, 16.3, 90), "R3": (5.6, 22.8, 0),
          "U1": (10.9, 18.9, 0), "C6": (2.3, 24.2, 0),
          "D4": (3.5, 56.6, 90), "D5": (6.4, 56.6, 90),
          "DZ1": (26.0, 16.95, 0), "D1": (7.9, 14.15, 0), "F1": (17.0, 14.0, 0),
          "C3": (13.4, 24.1, 0), "C1": (15.2, 17.9, 0), "C4": (27.6, 21.4, 0), "C5": (27.6, 23.9, 0),
          "J2": (32.0, 24.6, 0), "J3": (32.0, 50.0, 0), "U5": (33.0, 20.5, 0), "C10": (38.7, 17.0, 90),
          "R11": (30.0, 15.1, 0), "R12": (33.0, 15.1, 0), "C9": (36.0, 15.1, 0)}
# tried first, still collision-checked
PREFER = {"D2": (1.2, 18.5, 90)}
HIDE = {"J7"}          # its "J7 PANEL" label covers it

# Labels: (text, x, y, size, angle, layer). Top side: what each pin is, read with the board in hand.
TOP, BOT = pcbnew.F_SilkS, pcbnew.B_SilkS
LABELS = [
    # screw terminals, under each pin (wires enter from the top edge)
    ("GND", 16.47, 11.55, 0.8, 0, TOP), ("+12V", 21.55, 11.55, 0.8, 0, TOP),
    ("SH-", 28.2, 10.1, 0.8, 0, TOP), ("SH+", 31.7, 10.1, 0.8, 0, TOP),
    ("EN", 37.5, 10.1, 0.8, 0, TOP), ("B", 41.0, 10.1, 0.8, 0, TOP), ("A", 44.5, 10.1, 0.8, 0, TOP),
    ("GND", 48.0, 10.1, 0.8, 0, TOP),
    # bench port (a module's J1 plugs in from below), panel header, button, fan, expansion pads
    ("12V", 35.7, 55.1, 0.8, 0, TOP), ("GND", 38.24, 55.1, 0.8, 0, TOP), ("A", 40.78, 55.1, 0.8, 0, TOP),
    ("B", 43.32, 55.1, 0.8, 0, TOP), ("EN", 45.86, 55.1, 0.8, 0, TOP),
    ("J7 PANEL", 20.5, 55.05, 0.8, 0, TOP),
    ("1", 10.3, 62.17, 0.8, 0, TOP), ("2", 10.3, 59.63, 0.8, 0, TOP),      # J7 pin numbers (bare board)
    ("13", 30.6, 62.17, 0.8, 0, TOP), ("14", 30.6, 59.63, 0.8, 0, TOP),
    ("SETUP", 47.7, 62.05, 0.8, 0, TOP),
    ("12V", 52.7, 24.0, 0.8, 0, TOP), ("F-", 55.4, 24.0, 0.8, 0, TOP),
    # J8 / J10 expansion pads under the dev board (mirrored): pin names on the outer side
    ("3V3", 7.4, 30.75, 0.8, 0, TOP), ("10", 7.4, 33.29, 0.8, 0, TOP), ("11", 7.4, 35.83, 0.8, 0, TOP), ("12", 7.4, 38.37, 0.8, 0, TOP), ("13", 7.4, 40.91, 0.8, 0, TOP), ("48", 7.4, 43.45, 0.8, 0, TOP), ("5V", 7.4, 45.99, 0.8, 0, TOP), ("GND", 7.4, 48.53, 0.8, 0, TOP),
    ("3V3", W - 7.4, 30.75, 0.8, 0, TOP), ("39", W - 7.4, 33.29, 0.8, 0, TOP), ("40", W - 7.4, 35.83, 0.8, 0, TOP), ("41", W - 7.4, 38.37, 0.8, 0, TOP), ("47", W - 7.4, 40.91, 0.8, 0, TOP), ("38", W - 7.4, 43.45, 0.8, 0, TOP), ("5V", W - 7.4, 45.99, 0.8, 0, TOP), ("GND", W - 7.4, 48.53, 0.8, 0, TOP),
    # dev board orientation, visible before it is plugged in
    ("USB", 2.0, 39.7, 0.8, 90, TOP), ("ANTENNA", 55.5, 39.7, 0.8, 90, TOP),
    # board name, top left under H1, left of J1 (stacked, 1.2, the same size as the module board's name)
    ("SPLIT-FLAP", 6.6, 7.0, 1.2, 0, TOP), ("CONTROLLER", 6.6, 8.85, 1.2, 0, TOP), ("RAIL v0.2", 6.6, 10.7, 1.2, 0, TOP),
    ("by DrewFerg11", 6.6, 12.4, 1.0, 0, TOP),
    # back side (mirrored): the name centred in the free band above J2, J7's pad names at its pads, and a dimension
    # mark between the two socket rows for the dev board's row spacing
    ("SPLIT-FLAP CONTROLLER-RAIL v0.2", 28.75, 14.0, 1.9, 0, BOT),
    ("by DrewFerg11", 28.75, 17.8, 1.2, 0, BOT), ("2026-12", 28.75, 19.8, 1.0, 0, BOT),
    ("ESP32-S3 DEV KIT", 26.5, 39.7, 1.0, 90, BOT), ("25.4 mm", 31.0, 39.7, 1.0, 90, BOT),
]
# J7 (2x7 shrouded header) pad names on the back: odd pins sit in the lower row (labels below it), even pins in the
# upper row (labels above it); neighbours alternate between two levels so 4-character names do not collide
J7_X0, J7_PITCH, J7_ROW_LO, J7_ROW_HI = 12.8, 2.54, 62.17, 59.63
J7_ODD = ("3V3", "SDA", "NEXT", "RST", "LED1", "LED3", "SP2")        # pins 1, 3, 5 ... 13
J7_EVEN = ("GND", "SCL", "DO", "GND", "LED2", "SP1", "GND")          # pins 2, 4, 6 ... 14
for _k in range(7):
    _x = J7_X0 + _k * J7_PITCH
    LABELS.append((J7_ODD[_k], _x, J7_ROW_LO + 1.75 + (1.0 if _k % 2 else 0.0), 0.8, 0, BOT))
    LABELS.append((J7_EVEN[_k], _x, J7_ROW_HI - 1.75 - (1.0 if _k % 2 else 0.0), 0.8, 0, BOT))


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
    # row-spacing dimension mark between the J2 and J3 pad rows, on the back: a vertical line with arrow heads
    x0d, ya, yb = 28.75, 29.2, 50.2
    for (x1, y1, x2, y2) in ((x0d, ya, x0d, yb), (x0d, ya, x0d - 0.8, ya + 1.4), (x0d, ya, x0d + 0.8, ya + 1.4),
                             (x0d, yb, x0d - 0.8, yb - 1.4), (x0d, yb, x0d + 0.8, yb - 1.4)):
        sg = pcbnew.PCB_SHAPE(b)
        sg.SetShape(pcbnew.SHAPE_T_SEGMENT); sg.SetLayer(pcbnew.B_SilkS); sg.SetWidth(mm(0.15))
        sg.SetStart(pcbnew.VECTOR2I(mm(x1), mm(y1))); sg.SetEnd(pcbnew.VECTOR2I(mm(x2), mm(y2)))
        b.Add(sg)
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
