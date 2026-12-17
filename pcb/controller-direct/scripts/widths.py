"""Per-net track width audit (Freerouting has dropped power widths before).

    "C:/Program Files/KiCad/10.0/bin/python.exe" widths.py [--fix]
Fails if any power/rail net has a track narrower than its class minimum below.
"""
import os, sys
from collections import defaultdict
import pcbnew
HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.path.join(os.path.dirname(HERE), "split-flap-controller-direct.kicad_pcb")
# What the autorouter adds to the 12 V nets (net classes); the high-current trunk is checked separately below.
MIN = {"+12V_JACK": 0.4, "+12V_IN": 0.4, "+12V_PROT": 0.4, "+12V": 0.4, "+12V_MOD": 0.6, "/BUCK_SW": 0.6,
       "+5V_BUCK": 0.6, "+5V": 0.4, **{f"/ROW{i}_12V": 0.6 for i in range(1, 5)}}
NECK = {}
# gen_board.py's locked trunk: at least this much track of >= 1.0 mm per net, or it went missing (the islands under
# Q1 and Q2, +12V_PROT and +12V at the shunt are zones, checked by DRC connectivity instead)
TRUNK = {"+12V_JACK": 3.0, "+12V_MOD": 50.0, **{f"/ROW{i}_12V": 5.0 for i in range(1, 5)}}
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
wide = defaultdict(float)
for t in b.GetTracks():
    if t.GetClass() != "PCB_VIA" and t.IsLocked() and pcbnew.ToMM(t.GetWidth()) >= 1.0 - 1e-3:
        wide[t.GetNetname()] += pcbnew.ToMM(t.GetLength())
for n, L in TRUNK.items():
    flag = "" if wide[n] >= L else f"  <-- trunk shorter than {L} mm"
    bad += bool(flag)
    print(f"{n:<16} trunk {wide[n]:.1f} mm{flag}")
print("widths:", "OK" if not bad else f"{bad} nets too narrow")
sys.exit(1 if bad else 0)
