"""Placement check for the placed board (no routing needed): courtyard overlaps, board edges and the screw
notch's keep-out.

    "C:/Program Files/KiCad/10.0/bin/python.exe" check_place.py
"""
import math, os, sys
import pcbnew
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from gen_board import W, H, OVERHANG, NOTCH_KEEPOUT, RAIL, OX, B_NOTCH as NOTCH, B_MOD  # noqa: E402
MOD_X, MOD_Y = B_MOD
PCB = os.path.join(os.path.dirname(HERE), "split-flap-controller-mini.kicad_pcb")
ALLOWED = set()

b = pcbnew.LoadBoard(PCB)
boxes = {}
for fp in b.GetFootprints():
    side = pcbnew.B_CrtYd if fp.IsFlipped() else pcbnew.F_CrtYd
    bb = fp.GetCourtyard(side).BBox()
    x0, y0, x1, y1 = (pcbnew.ToMM(v) for v in (bb.GetX(), bb.GetY(), bb.GetRight(), bb.GetBottom()))
    if fp.GetReference() == "U3":   # the courtyard includes the antenna keep-out (48 mm wide): check the body only
        x0, y0, x1, y1 = OX, MOD_Y - 9.75, MOD_X + 13.49, MOD_Y + 9.75
    boxes[fp.GetReference()] = (fp.IsFlipped(), (x0, y0, x1, y1))
bad = 0
refs = sorted(boxes)
for i, a in enumerate(refs):
    fa, (ax0, ay0, ax1, ay1) = boxes[a]
    if a not in OVERHANG and (ax0 < 0 or ax1 > W or ay0 < 0 or ay1 > H):
        print(f"EDGE {a}: {ax0:.2f},{ay0:.2f} {ax1:.2f},{ay1:.2f}"); bad += 1
    elif a != "J3" and (ay0 < RAIL - 0.01 or ay1 > H - RAIL + 0.01):   # both sides; J3: the top rail stops short of it
        print(f"IN A RAIL GROOVE {a}: {ay0:.2f}..{ay1:.2f}"); bad += 1
    for c in refs[i + 1:]:
        fc, (cx0, cy0, cx1, cy1) = boxes[c]
        if fa != fc:
            continue
        ox, oy = min(ax1, cx1) - max(ax0, cx0), min(ay1, cy1) - max(ay0, cy0)
        if ox > 0.01 and oy > 0.01 and (a, c) not in ALLOWED:
            print(f"OVERLAP {a} / {c}: {ox:.2f} x {oy:.2f}"); bad += 1
# the notch screw head: no pad within the keep-out radius
for fp in b.GetFootprints():
    for p in fp.Pads():
        bb = p.GetBoundingBox()
        x0, y0, x1, y1 = (pcbnew.ToMM(v) for v in (bb.GetX(), bb.GetY(), bb.GetRight(), bb.GetBottom()))
        d = math.hypot(max(x0 - NOTCH[0], 0, NOTCH[0] - x1), max(y0 - NOTCH[1], 0, NOTCH[1] - y1))
        if d < NOTCH_KEEPOUT:
            print(f"PAD IN THE NOTCH KEEP-OUT: {fp.GetReference()}.{p.GetNumber()} {d:.2f} mm"); bad += 1
print("placement:", "OK" if not bad else f"{bad} problems")
sys.exit(1 if bad else 0)
