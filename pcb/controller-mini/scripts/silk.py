"""Silkscreen: connector pin names and the board name first, then every reference where it clears
pads, edges, other parts and other text; drop footprint silk that overhangs the board edge.

    "C:/Program Files/KiCad/10.0/bin/python.exe" silk.py

References that find no room are hidden on silk (they stay on the Fab layer).
"""
import math, os, sys
import pcbnew

HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.environ.get("SILK_PCB") or os.path.join(os.path.dirname(HERE), "split-flap-controller-mini.kicad_pcb")
sys.path.insert(0, HERE)
from gen_board import W, H  # noqa: E402
TXT, THK, GAP = 0.8, 0.15, 0.12      # JLC: stroke >= 0.15 mm; 0.8 mm text needs "high-precision silkscreen"
from gen_board import OX, OY, B_TERM_PIN1 as TERM_PIN1, B_TP_POS as TP_POS  # noqa: E402
# References in fixed spots, block by block (board frame: x, y, angle), so each row or column of parts reads the
# same way; everything else goes through the automatic search below
PINNED = {
    # ESP row under the module: alternate above / below (the parts are 1.6 mm apart, a label is ~1.8 mm wide)
    "C14": (6.5, 24.0, 90), "R13": (12.1, 21.6, 0), "C15": (10.5, 25.95, 0), "C16": (13.7, 25.95, 0),
    "R15": (17.4, 21.6, 0), "D3": (20.4, 23.75, 90), "R20": (23.73, 21.6, 0), "R19": (26.5, 23.75, 90),
    # the column right of the module: names to the right, D5's above R24, R18's in the gap above it
    "R14": (32.0, 3.2, 0), "R26": (32.0, 4.8, 0), "R25": (32.0, 6.4, 0), "D5": (32.0, 8.45, 0),
    "R18": (29.6, 12.0, 0), "C13": (32.0, 16.8, 0), "R16": (32.0, 18.4, 0), "R17": (32.0, 20.0, 0),
    # RS-485: the bias/termination row's names standing below it; C18 to the left of it
    "R27": (35.0, 19.75, 90), "R28": (36.6, 19.75, 90), "R29": (38.2, 19.75, 90), "JP1": (40.3, 19.9, 90),
    "C18": (37.0, 8.5, 0),
    # 12 V out: F1 above, the divider alternating above / below, R6 and C5 to the right
    "F1": (44.0, 7.85, 0), "R7": (44.1, 13.35, 0), "R8": (45.7, 18.1, 90), "C6": (47.3, 13.35, 0),
    "R6": (46.0, 19.8, 0), "C5": (46.6, 22.4, 0),
    # eFuse: R1 left and R3 right of their row, the side caps outboard, C3/R5/R4/C4 around the bottom row
    "R1": (32.75, 21.95, 90), "R3": (38.45, 21.95, 90), "C19": (30.9, 24.6, 90), "C1": (27.5, 24.6, 90),
    "C20": (40.85, 24.6, 90), "C3": (33.0, 27.3, 0), "R5": (33.0, 31.5, 0), "R4": (37.2, 30.35, 90),
    "C4": (40.75, 28.6, 90),
    # buck: the only free spots are under C11 and beside C7; the rest are packed (see HIDE)
    "C11": (15.3, 33.25, 0), "C7": (22.6, 34.4, 0), "C21": (21.5, 25.95, 0),
    # USB
    "C17": (52.25, 17.15, 0), "D4": (54.4, 19.0, 0), "R21": (48.4, 21.9, 90), "R22": (52.4, 21.9, 90),
}
# tried first, still collision-checked
PREFER = {}
# test pads carry net names on the back instead
HIDE = {f"TP{i}" for i in range(1, 7)} | {"J1", "J2", "J3"}   # connectors are self-evident; their refs landed on other parts
HIDE |= {"SW1", "SW2"}            # named BOOT / RST on the silk instead
# no room beside them (packed blocks): on the assembly drawing and in the iBOM only
HIDE |= {"L1", "U2", "C8", "C9", "C10", "C12", "R9", "R10", "R12", "R2", "R23", "R24", "U4"}

# Labels: (text, x, y, size, angle, layer)
TOP, BOT = pcbnew.F_SilkS, pcbnew.B_SilkS
PIN_NAMES = ("12V", "GND", "A", "B", "ENUM")          # pin 1 .. 5, right to left (terminal rotated 180)
TP_NAMES = {"TP1": "RST", "TP2": "GND", "TP3": "TX0", "TP4": "RX0", "TP5": "3V3", "TP6": "12V OUT"}
LABELS = []
for _k, _n in enumerate(PIN_NAMES):
    _dx = {0: 0.3, 1: -0.3}.get(_k, 0.0)
    LABELS.append((_n, TERM_PIN1[0] - _k * 2.54 + _dx, TERM_PIN1[1] + 4.0, 0.8, 0, BOT))
for _r, _n in TP_NAMES.items():
    if _r == "TP6":                          # beside the terminal's 12 V pin: name to the left of the pad
        LABELS.append((_n, TP_POS[_r][0] - 3.9, TP_POS[_r][1], 0.8, 0, BOT))
        continue
    LABELS.append((_n, TP_POS[_r][0], TP_POS[_r][1] + (-1.75 if _r == "TP5" else 1.75), 0.8, 0, BOT))
LABELS += [(t, x + OX, y + OY, sz, a, ly, *more) for t, x, y, sz, a, ly, *more in [     # layout frame (gen_board.py)
    # back side (mirrored): name, maker, the USB rule beside the port, the jack
    ("SPLIT-FLAP CONTROLLER-MINI v0.1", 17.0, 26.2, 1.0, 0, BOT),
    ("by DrewFerg11  2026-12", 17.0, 28.0, 0.9, 0, BOT),
    ("12 V REQUIRED FOR USB", 41.0, 12.4, 0.8, 0, BOT),
    ("12V IN  12 V ONLY  centre +", 37.0, 32.8, 0.8, 0, BOT),
    # front, in the antenna strip (silk only): the button names beside the buttons, the board name up the left edge
    ("BOOT", -1.45, 27.25, 0.9, 0, TOP),            # right ends 0.3 mm from the buttons' pads
    ("RST", -0.9, 30.85, 0.9, 0, TOP),
    ("CONTROLLER-MINI v0.1", -5.7, 26.55, 1.0, 90, TOP, 0.75),
]]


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

    for text, x, y, size, angle, layer, *rest in LABELS:
        t = pcbnew.PCB_TEXT(b)
        t.SetText(text); t.SetLayer(layer)
        cw = rest[0] if rest else size                 # optional narrower character width
        t.SetTextSize(pcbnew.VECTOR2I(mm(cw), mm(size))); t.SetTextThickness(mm(max(0.15, size * 0.15)))
        t.SetPosition(pcbnew.VECTOR2I(mm(x), mm(y))); t.SetTextAngleDegrees(angle)
        t.SetMirrored(layer == BOT)
        t.SetHorizJustify(pcbnew.GR_TEXT_H_ALIGN_CENTER)
        b.Add(t)
        w, h = len(text) * cw * 0.75, size
        if angle:
            w, h = h, w
        blocked[layer].append((x - w / 2 - 0.3, y - h / 2 - 0.25, x + w / 2 + 0.3, y + h / 2 + 0.25))

    placed = hidden = 0
    # pinned references first, so the automatic search works around them
    for fp in sorted(fps, key=lambda f: (f.GetReference() not in PINNED,
                                         -rect(f.GetCourtyard(pcbnew.B_CrtYd if f.IsFlipped() else pcbnew.F_CrtYd).BBox())[2])):
        ref = fp.Reference()
        fp.Value().SetVisible(False)          # values crowd the assembly drawing; the BOM and iBOM carry them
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
