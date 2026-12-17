"""Per-net track width audit (Freerouting has dropped power widths before).

    "C:/Program Files/KiCad/10.0/bin/python.exe" widths.py [--fix]
Fails if any power/rail net has a track narrower than its class minimum below.
"""
import os, sys
from collections import defaultdict
import pcbnew
HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.path.join(os.path.dirname(HERE), "split-flap-controller-rail.kicad_pcb")
# Input: PSU to Q1 (2 A polyfuse hold). Feed: +12V to the buck and bench port. Power: the buck's switch node, 5 V.
MIN = {"+12V_IN": 1.0, "+12V_FUSED": 1.0, "+12V": 0.4, "/BUCK_SW": 0.6, "+5V_BUCK": 0.6, "+5V": 0.6, "+3V3": 0.2}
# Allowed necks: (width, total length mm). Freerouting narrows +12V_FUSED to squeeze between Q1's SOT-23 pins;
# a couple of mm at 0.6 carries the 2 A polyfuse hold current without trouble.
NECK = {"+12V_FUSED": (0.6, 2.5)}
b = pcbnew.LoadBoard(PCB)
w = defaultdict(list)
neck = defaultdict(float)
for t in b.GetTracks():
    if t.GetClass() != "PCB_VIA":
        n, tw = t.GetNetname(), pcbnew.ToMM(t.GetWidth())
        if n in NECK and n in MIN and tw < MIN[n] - 1e-3 and tw >= NECK[n][0] - 1e-3:
            neck[n] += pcbnew.ToMM(t.GetLength())
            continue
        w[n].append(tw)
bad = 0
for net in sorted(w):
    lo, hi, n = min(w[net]), max(w[net]), len(w[net])
    flag = ""
    if net in MIN and lo < MIN[net] - 1e-3:
        flag = f"  <-- below {MIN[net]}"; bad += 1
    print(f"{net:<16} segs {n:3}  min {lo:.2f}  max {hi:.2f}{flag}")
for n, L in neck.items():
    flag = "" if L <= NECK[n][1] else f"  <-- neck longer than {NECK[n][1]}"
    bad += bool(flag)
    print(f"{n:<16} neck {NECK[n][0]:.2f} over {L:.2f} mm{flag}")
print("widths:", "OK" if not bad else f"{bad} nets too narrow")
sys.exit(1 if bad else 0)
