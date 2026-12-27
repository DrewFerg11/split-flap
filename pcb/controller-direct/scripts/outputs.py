"""Fabrication outputs for JLCPCB into ./fab/

    "C:/Program Files/KiCad/10.0/bin/python.exe" outputs.py

  fab/gerbers/*            Gerbers (Protel names) + Excellon drill, zipped as fab/<board>-gerbers.zip
  fab/<board>-bom-jlc.csv  Comment, Designator, Footprint, LCSC  (DNP parts excluded): every part, JLC fits them all
  fab/<board>-cpl-jlc.csv  Designator, Mid X, Mid Y, Layer, Rotation (DNP excluded)
  fab/<board>-hand-solder.csv  the through-hole parts, for a builder who solders them to save the labour (README)
  fab/<board>.step         3D model for the enclosure check (the enclosure fit check in Fusion)
  fab/images/<board>-{top,bottom,3d}.png   renders
  fab/<board>-layers.pdf   copper/silk/fab prints;  ../<board>-schematic.pdf refreshed
  fab/<board>-ibom.html    interactive BOM (ibom.py)

Rotations/positions go through jlc_cpl.py (JLC model corrections + THT centring); check every
part in JLC's placement preview before paying (the most common error).
"""
import csv, os, subprocess, zipfile
from collections import defaultdict
import sys
import pcbnew
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jlc_cpl                # JLC rotation corrections + THT centring (see jlc_cpl.py)

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = "split-flap-controller-direct"
REV = "v0.1"                          # fab file names carry the board version
OUT = NAME + "-" + REV
PROJ = os.path.dirname(HERE)          # controller-direct/: KiCad project + fab/ (scripts live in scripts/)
PCB = os.path.join(PROJ, NAME + ".kicad_pcb")
SCH = os.path.join(PROJ, NAME + ".kicad_sch")
CLI = r"C:/Program Files/KiCad/10.0/bin/kicad-cli.exe"
FAB = os.path.join(PROJ, "fab")
GERB = os.path.join(FAB, "gerbers")
os.makedirs(GERB, exist_ok=True)


FAILURES = []


def run(*args):
    r = subprocess.run([CLI, *args], capture_output=True, text=True)
    if r.returncode:
        print("FAILED:", " ".join(args), r.stdout[-500:], r.stderr[-500:])
        FAILURES.append(" ".join(args[:3]))
    return r


for f in os.listdir(GERB):
    os.remove(os.path.join(GERB, f))
run("pcb", "export", "gerbers", "--output", GERB + os.sep,
    "--layers", "F.Cu,B.Cu,F.Paste,B.Paste,F.Silkscreen,B.Silkscreen,F.Mask,B.Mask,Edge.Cuts",
    "--use-drill-file-origin", "--subtract-soldermask", PCB)
run("pcb", "export", "drill", "--output", GERB + os.sep, "--format", "excellon", "--excellon-separate-th",
    "--excellon-units", "mm", "--drill-origin", "plot", "--generate-map", "--map-format", "gerberx2", PCB)
NEED = ["-F_Cu.gtl", "-B_Cu.gbl", "-F_Paste.gtp", "-F_Silkscreen.gto", "-B_Silkscreen.gbo", "-F_Mask.gts", "-B_Mask.gbs",
        "-Edge_Cuts.gm1", "-PTH.drl", "-NPTH.drl"]
have = os.listdir(GERB)
for suffix in NEED:
    if not any(f.endswith(suffix) for f in have):
        FAILURES.append("missing fab file *" + suffix)
zpath = os.path.join(FAB, OUT + "-gerbers.zip")
with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(os.listdir(GERB)):
        z.write(os.path.join(GERB, f), f)

# ---------------------------------------------------------------- BOM + CPL from the board
b = pcbnew.LoadBoard(PCB)
groups = defaultdict(list)
# JLC fits every part, as ordered 2026-12-23. The through-hole parts are also listed in the hand-solder file, for a
# builder who prefers to fit them: the two 1x22 sockets for the ESP32-S3 dev board (J8/J9), the barrel jack and the
# four row terminals. The committed BOM and CPL are the files uploaded for that order; this script writes the same
# rows, but sorts the through-hole ones in among the rest.
HAND_OPTION = {"J1", "J2", "J3", "J4", "J5", "J8", "J9"}
BOM_COMMENT = {"C7499337": "1x22 socket", "C918123": "Screw terminal 5P", "C381116": "DC jack"}
hand = []
cpl = []
missing = []
for fp in b.GetFootprints():
    ref = fp.GetReference()
    if fp.IsDNP() or ref.startswith("TP") or fp.GetAttributes() & pcbnew.FP_EXCLUDE_FROM_BOM:
        continue                        # DNP, test points, solder jumpers (copper only), mounting holes
    if ref in HAND_OPTION:
        hand.append((ref, fp.GetValue(), fp.GetFieldText("LCSC") if fp.HasField("LCSC") else ""))
    lcsc = fp.GetFieldText("LCSC") if fp.HasField("LCSC") else ""
    if not lcsc:
        missing.append(ref)
    key = (lcsc, str(fp.GetFPID().GetLibItemName()))       # JLC orders by part, not by label
    groups[key].append((ref, fp.GetValue()))
    pos = fp.GetPosition()
    pads = [(pcbnew.ToMM(q.GetPosition().x), pcbnew.ToMM(q.GetPosition().y), q.GetAttribute() == pcbnew.PAD_ATTRIB_PTH)
            for q in fp.Pads() if q.GetNumber()]
    x, y, rot = jlc_cpl.place(ref, (pcbnew.ToMM(pos.x), pcbnew.ToMM(pos.y)), fp.GetOrientationDegrees(), pads)
    cpl.append((ref, round(x, 3), round(-y, 3), "Bottom" if fp.IsFlipped() else "Top", round(rot % 360, 1)))


def group_label(labels):
    """One BOM comment for parts that share an LCSC number. If the labels only differ by qualifiers ("100n" and
    "100n 50V"), the fullest one wins so the voltage or tolerance reaches the order. If they differ in meaning
    ("LED red STATUS" and "LED red 3V3"), keep only the words they all share."""
    longest = max(labels, key=len)
    if all(longest.startswith(v) for v in labels):
        return longest
    common = [t for t in labels[0].split() if all(t in v.split() for v in labels)]
    return " ".join(common) or min(labels, key=len)



def natural(r):
    import re
    m = re.match(r"([A-Z]+)(\d+)", r)
    return (m.group(1), int(m.group(2))) if m else (r, 0)


with open(os.path.join(FAB, OUT + "-bom-jlc.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["Comment", "Designator", "Footprint", "LCSC"])
    for (lcsc, fpn), items in sorted(groups.items(), key=lambda kv: natural(sorted(r for r, _ in kv[1])[0])):
        refs = sorted((r for r, _ in items), key=natural)
        val = BOM_COMMENT.get(lcsc) or group_label([v for _, v in items])
        w.writerow([val, ",".join(refs), fpn, lcsc])
with open(os.path.join(FAB, OUT + "-cpl-jlc.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["Designator", "Mid X", "Mid Y", "Layer", "Rotation"])
    for row in sorted(cpl, key=lambda r: natural(r[0])):
        w.writerow([row[0], f"{row[1]}mm", f"{row[2]}mm", row[3], row[4]])

if hand:
    with open(os.path.join(FAB, OUT + "-hand-solder.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Designator", "Value", "LCSC", "Per board", "Note"])
        notes = {"J8": "1x22 female socket C7499337 for the ESP32-S3 dev board's left row (DevKitC-1 layout, N16R8, "
                       "rows 25.4 mm: controller-rail's board)",
                 "J9": "1x22 female socket C7499337 for the dev board's right row",
                 "J1": "DC jack 5.5 x 2.1, 5 A", "J2": "row terminal 2.54 mm 5-way", "J3": "row terminal 2.54 mm 5-way",
                 "J4": "row terminal 2.54 mm 5-way", "J5": "row terminal 2.54 mm 5-way"}
        for ref, val, lcsc in sorted(hand):
            w.writerow([ref, val, lcsc, 1, notes.get(ref, "")])

# ---------------------------------------------------------------- 3D, renders, PDFs
run("pcb", "export", "step", "--output", os.path.join(FAB, OUT + ".step"), "--subst-models",
    "--no-dnp", "--force", PCB)   # J6 (expansion) is bare holes: no header in the fit-check model
IMG = os.path.join(FAB, "images")
os.makedirs(IMG, exist_ok=True)
for side in ("top", "bottom"):
    run("pcb", "render", "--output", os.path.join(IMG, f"{OUT}-{side}.png"), "--side", side,
        "--width", "2000", "--height", "1500", "--zoom", "0.9", "--quality", "high", "--background", "opaque", PCB)   # landscape board
run("pcb", "render", "--output", os.path.join(IMG, f"{OUT}-3d.png"), "--side", "top", "--rotate", "-35,0,25",
    "--perspective", "--width", "2000", "--height", "1500", "--zoom", "0.85", "--quality", "high", "--background", "opaque", PCB)
run("pcb", "export", "pdf", "--output", os.path.join(FAB, OUT + "-layers.pdf"), "--mode-multipage",
    "--layers", "F.Cu,B.Cu,F.Silkscreen,B.Silkscreen,F.Fab,Edge.Cuts", "--common-layers", "Edge.Cuts",
    "--include-border-title", PCB)
run("sch", "export", "pdf", "--output", os.path.join(PROJ, NAME + "-schematic.pdf"), SCH)
subprocess.run([sys.executable, os.path.join(HERE, "ibom.py")], check=True)

# BOM/CPL parity: every placed part in exactly one BOM line, and nothing in the BOM that isn't placed
bom_refs = sorted(r for items in groups.values() for r, _ in items)
cpl_refs = sorted(r[0] for r in cpl)
if bom_refs != cpl_refs:
    FAILURES.append(f"BOM/CPL mismatch: {sorted(set(bom_refs) ^ set(cpl_refs))}")
if missing:
    FAILURES.append(f"assembled parts without an LCSC number: {missing}")
print("fab outputs in", FAB)
print("BOM lines:", len(groups), " placed parts:", len(cpl), " can be hand-soldered:", sorted(r for r, _, _ in hand),
      " parts without LCSC:", missing or "none")
if FAILURES:
    sys.exit("fab outputs FAILED: " + "; ".join(FAILURES))
