"""Board pipeline after the schematic: place -> GND fan-out -> autoroute -> finish -> stitch/fill -> width audit -> DRC.

    python route_all.py               (~10 minutes; Freerouting runs 4 tries in parallel)
    python route_all.py --from prune  (resume at a step, by the start of its label)
"""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
KPY = r"C:/Program Files/KiCad/10.0/bin/python.exe"
CLI = r"C:/Program Files/KiCad/10.0/bin/kicad-cli.exe"
PCB = os.path.join(PROJ, "split-flap-controller-mini.kicad_pcb")


FROM = sys.argv[sys.argv.index("--from") + 1] if "--from" in sys.argv else None
_started = [FROM is None]


def step(label, cmd, ok_fail=False, always=False):
    if not _started[0] and not always:
        if not label.startswith(FROM):
            return
        _started[0] = True
    print("==", label, flush=True)
    r = subprocess.run(cmd, cwd=HERE, text=True, capture_output=True)
    print("\n".join(l for l in (r.stdout + r.stderr).splitlines() if "memory leak" not in l and "image handler" not in l)[-4000:])
    if r.returncode and not ok_fail:
        sys.exit(f"failed: {label}")
    return r.stdout


step("board", [KPY, "gen_board.py"])
step("project", [sys.executable, "gen_project.py"])
step("placement check", [KPY, "check_place.py"])
step("GND fan-out", [KPY, "stitch.py"])
step("3V3 fan-out", [KPY, "stitch.py", "--fanout-3v3"])     # every +3V3 pad drops into the In2.Cu plane
out = step("autoroute", [KPY, "autoroute.py"] + os.environ.get("AUTOROUTE_SCHEDULE", "60 80 100 120").split())
if out is None or "best: (0," not in out:        # only when the main pass left something open: a finish
    step("autoroute finish", [KPY, "autoroute.py", "--finish", "30", "40"])   # pass can import a worse route
step("prune", [KPY, "stitch.py", "--prune"])
step("stitch + fill", [KPY, "stitch.py", "--fill"])
step("silkscreen", [KPY, "silk.py"])
step("width audit", [KPY, "widths.py"])
drc = step("DRC", [CLI, "pcb", "drc", "--severity-all", "--schematic-parity", "-o",
                   os.path.join(PROJ, "fab", "drc-report.txt"), PCB], ok_fail=True, always=True)   # gates every export
if drc is not None and not all(f"Found 0 {k}" in drc for k in ("violations", "unconnected items", "schematic parity")):
    # never write fab files from a failing board: finish it (maze.py, by hand), then run --from "DRC"
    sys.exit("DRC not clean: no fab outputs. Fix the board, then: python route_all.py --from DRC")
step("fab outputs", [KPY, "outputs.py"])
IMG = os.path.join(PROJ, "fab", "images", "split-flap-controller-mini-v0.1-")
step("review image: copper + exact references", [sys.executable, "snap.py", IMG + "assembly-top.png", "F.Cu,F.Fab,Edge.Cuts", "0,0,57,37", "500"])
step("review image: bottom", [sys.executable, "snap.py", IMG + "copper-bottom.png", "B.Cu,B.Silkscreen,Edge.Cuts", "0,0,57,37", "500"])
