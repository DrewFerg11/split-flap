"""Placement check for the placed board (no routing needed): courtyard overlaps, board edges, the dev board's
footprint (only low SMD parts under it, nothing in the antenna keep-out) and the screw-head keep-outs.

    "C:/Program Files/KiCad/10.0/bin/python.exe" check_place.py
"""
import math, os, sys
import pcbnew
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from gen_board import W, H, DK_Y0, DK_Y1, DK_ANT_X, DK_USB_X, ANT_KEEPOUT_X, LOW, HOLES, HOLE_KEEPOUT  # noqa: E402
PCB = os.path.join(os.path.dirname(HERE), "split-flap-controller-direct.kicad_pcb")
OVERHANG = {"J1", "J2", "J3", "J4", "J5", "J8", "J9"}   # jack front, terminal fronts; the sockets' courtyards (bodies fit)
ALLOWED = set()
DEV_ROWS = {"J8", "J9"}

b = pcbnew.LoadBoard(PCB)
boxes, names = {}, {}
for fp in b.GetFootprints():
    side = pcbnew.B_CrtYd if fp.IsFlipped() else pcbnew.F_CrtYd
    bb = fp.GetCourtyard(side).BBox()
    boxes[fp.GetReference()] = (fp.IsFlipped(), [pcbnew.ToMM(v) for v in (bb.GetX(), bb.GetY(), bb.GetRight(), bb.GetBottom())])
    names[fp.GetReference()] = str(fp.GetFPID().GetLibItemName())
bad = 0
refs = sorted(boxes)
for i, a in enumerate(refs):
    fa, (ax0, ay0, ax1, ay1) = boxes[a]
    if a not in OVERHANG and (ax0 < 0 or ax1 > W or ay0 < 0 or ay1 > H):
        print(f"EDGE {a}: {ax0:.2f},{ay0:.2f} {ax1:.2f},{ay1:.2f}"); bad += 1
    for c in refs[i + 1:]:
        fc, (cx0, cy0, cx1, cy1) = boxes[c]
        if fa != fc:
            continue
        ox, oy = min(ax1, cx1) - max(ax0, cx0), min(ay1, cy1) - max(ay0, cy0)
        if ox > 0.01 and oy > 0.01 and (a, c) not in ALLOWED:
            print(f"OVERLAP {a} / {c}: {ox:.2f} x {oy:.2f}"); bad += 1
    # under the dev board (its whole outline, rows excepted): low SMD parts only, none under the antenna end
    if a not in DEV_ROWS and not a.startswith("H") and not fa:          # back-side parts (test pads) are clear
        ox, oy = min(ax1, DK_USB_X) - max(ax0, DK_ANT_X), min(ay1, DK_Y1) - max(ay0, DK_Y0)
        if ox > 0.01 and oy > 0.01:
            if not any(k in names[a] for k in LOW):
                print(f"TALL PART UNDER THE DEV BOARD {a} ({names[a]})"); bad += 1
            if ax0 < ANT_KEEPOUT_X:
                print(f"PART UNDER THE ANTENNA {a}"); bad += 1
# screw heads: no non-GND pad within the keep-out radius
for fp in b.GetFootprints():
    if fp.GetReference().startswith("H"):
        continue
    for p in fp.Pads():
        if p.GetNetname() in ("GND", ""):
            continue
        bb = p.GetBoundingBox()
        x0, y0, x1, y1 = (pcbnew.ToMM(v) for v in (bb.GetX(), bb.GetY(), bb.GetRight(), bb.GetBottom()))
        for k, (hx, hy) in enumerate(HOLES):
            d = math.hypot(max(x0 - hx, 0, hx - x1), max(y0 - hy, 0, hy - y1))
            if d < HOLE_KEEPOUT:
                print(f"PAD UNDER SCREW HEAD H{k + 1}: {fp.GetReference()}.{p.GetNumber()} ({p.GetNetname()}) {d:.2f} mm"); bad += 1
print("placement:", "OK" if not bad else f"{bad} problems")
sys.exit(1 if bad else 0)
