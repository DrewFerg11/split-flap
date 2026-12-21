"""Per-net track width audit (Freerouting has dropped power widths before).

    "C:/Program Files/KiCad/10.0/bin/python.exe" widths.py
Fails if any power/rail net has a track narrower than its net class width (netclasses.py, the same table
gen_project.py writes into the project file). KiCad's DRC never checks this: a net class width is the router's
default, only the board's min_track_width is a DRC limit.
"""
import os, sys
from collections import defaultdict
import pcbnew
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from netclasses import track_min  # noqa: E402
PCB = os.path.join(os.path.dirname(HERE), "split-flap-controller-mini.kicad_pcb")
# Net class widths; GND is left out (its conductor is the In1 plane and the pours, its tracks are pad-to-via links).
MIN = {n: w for n, w in track_min().items() if n != "GND"}
# Allowed narrower pieces, net -> (width, total length): the eFuse necks (0.3 mm where IN and OUT leave the bars),
# and +12V_OUT's taps off the terminal trunk to R7 (the MOD_SENSE divider, ~20 uA) and TP6, 0.4 mm. The trunk
# itself (F1 -> J3) is checked at 1.0 mm by TRUNK below.
NECK = {"+12V_IN": (0.3, 1.0), "+12V_MOD": (0.3, 1.3), "+12V_OUT": (0.4, 5.5)}
# gen_board.py's locked trunks: at least this much track of >= 1.0 mm per net, or it went missing
TRUNK = {"+12V_IN": 15.0, "+12V_MOD": 15.0, "+12V_OUT": 5.0}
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
