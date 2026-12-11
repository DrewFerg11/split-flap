"""2 x 2 assembly panel for JLC Economic PCBA (Delivery Format: Panel by Customer).

    "C:/Program Files/KiCad/10.0/bin/python.exe" panel.py

Economic PCBA takes at most 50 pieces and only mouse-bite panels, so 75+ boards go as 19+ panels of 4.
The single-board fab package (outputs.py) is unchanged; this writes fab/panel/:

  <out>.kicad_pcb       the panel (open it in KiCad to look; regenerate rather than edit)
  <out>-gerbers.zip     upload instead of the single-board zip; Column 2, Row 2 on the order page
  <out>-bom-jlc.csv     <out>-cpl-jlc.csv   designators carry the board number: R1_1 .. R1_4
  <out>.png             top render

Layout: boards in 2 columns x 2 rows, joined to a 5 mm frame and a middle rail by 4 mm tabs on their
top and bottom edges (the rail-groove edges; file the nubs flush after snapping). The side edges carry
J1/J2, which overhang the outline (J2 to x -8.0, J1's pins to x 39.98), so the columns sit 50 mm apart
and nothing joins a board at its sides. Mouse-bite holes sit just outside each board edge, clear of the
GND pours (0.3 mm in from the edge).
"""
import csv, os, shutil, subprocess, sys, tempfile, zipfile
from collections import defaultdict
import pcbnew
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jlc_cpl

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = "split-flap-module-board"
REV = "v0.3"
OUT = f"{NAME}-{REV}-panel-2x2"
PROJ = os.path.dirname(HERE)
PCB = os.path.join(PROJ, NAME + ".kicad_pcb")
CLI = r"C:/Program Files/KiCad/10.0/bin/kicad-cli.exe"
DEST = os.path.join(PROJ, "fab", "panel")
HAND = {"C1"}                          # hand-soldered, as in outputs.py

COLS, ROWS = 2, 2
PITCH_X = 50.0                         # J1 pins (39.98) + 2 mm + J2 socket (8.0)
BOARD_H = 54.0
GAP = 2.0                              # slot between a board edge and a rail
RAIL = 5.0
MID = 4.0                              # rail between the rows
PITCH_Y = BOARD_H + GAP + MID + GAP
LEFT_IN, RIGHT_IN = -8.0 - GAP, 39.98 + GAP   # side rails clear the overhanging connectors
TAB_W = 4.0
TABS_TOP = (3.0, 27.0)                 # x centres on the top edge (y 0), clear of the screw notch (14.3-17.7)
TABS_BOT = (6.5, 25.25)                # bottom edge (y 54): between J4 and J5, and under J3
HOLE_D, HOLE_PITCH = 0.5, 0.8
HOLE_OFF = HOLE_D / 2                  # hole centres this far outside the board edge

mm = pcbnew.FromMM


def minus(a, b, cuts):
    """Pieces of the span a..b (a < b) outside the intervals in cuts."""
    out, x = [], a
    for c0, c1 in sorted(cuts):
        if c1 <= x or c0 >= b:
            continue
        if c0 > x:
            out.append((x, c0))
        x = max(x, c1)
    if x < b:
        out.append((x, b))
    return out


def copy(item):
    """Duplicate() comes back untyped from KiCad 10's bindings; the Cast_to_* helpers type it again.
    (The constructors don't copy: PCB_TRACK(item) makes an empty track whose parent is item.)"""
    try:
        d = item.Duplicate()
    except TypeError:                                                # FOOTPRINT.Duplicate(addToParentGroup)
        d = item.Duplicate(False)
    return getattr(pcbnew, "Cast_to_" + item.GetClass())(d)


def main():
    b = pcbnew.LoadBoard(PCB)
    width = b.GetDesignSettings().GetLineThickness(pcbnew.Edge_Cuts)

    def seg(x0, y0, x1, y1):
        s = pcbnew.PCB_SHAPE(b)
        s.SetShape(pcbnew.SHAPE_T_SEGMENT)
        s.SetLayer(pcbnew.Edge_Cuts)
        s.SetWidth(width)
        s.SetStart(pcbnew.VECTOR2I(mm(x0), mm(y0)))
        s.SetEnd(pcbnew.VECTOR2I(mm(x1), mm(y1)))
        b.Add(s)
        return s

    def tabs(xs):
        return [(xc - TAB_W / 2, xc + TAB_W / 2) for xc in xs]

    # Open the board's own outline where the tabs join: split its straight top (y 0) and bottom (y 54) lines.
    for d in [d.Cast() for d in b.GetDrawings() if d.GetLayer() == pcbnew.Edge_Cuts]:
        if d.GetShape() != pcbnew.SHAPE_T_SEGMENT:
            continue
        (x0, y0), (x1, y1) = [(pcbnew.ToMM(v.x), pcbnew.ToMM(v.y)) for v in (d.GetStart(), d.GetEnd())]
        if abs(y0 - y1) > 1e-6 or not any(abs(y0 - e) < 1e-6 for e in (0.0, BOARD_H)):
            continue
        cuts = tabs(TABS_TOP if abs(y0) < 1e-6 else TABS_BOT)
        b.Remove(d)
        for a, c in minus(min(x0, x1), max(x0, x1), cuts):
            seg(a, y0, c, y0)

    originals = [i.Cast() for i in list(b.GetFootprints()) + list(b.GetTracks()) + list(b.Zones()) + list(b.GetDrawings())]
    offsets = [(c * PITCH_X, r * PITCH_Y) for r in range(ROWS) for c in range(COLS)]   # board n = index + 1
    for dx, dy in offsets[1:]:
        for item in originals:
            dup = copy(item)
            dup.Move(pcbnew.VECTOR2I(mm(dx), mm(dy)))
            b.Add(dup)

    # Frame, one slot per row (open where tabs cross), tab sides, mouse-bite holes.
    top, bot = -GAP - RAIL, (ROWS - 1) * PITCH_Y + BOARD_H + GAP + RAIL
    xl, xr = LEFT_IN - RAIL, (COLS - 1) * PITCH_X + RIGHT_IN + RAIL
    for x0, y0, x1, y1 in ((xl, top, xr, top), (xr, top, xr, bot), (xr, bot, xl, bot), (xl, bot, xl, top)):
        seg(x0, y0, x1, y1)
    holes = []
    for r in range(ROWS):
        sy0, sy1 = r * PITCH_Y - GAP, r * PITCH_Y + BOARD_H + GAP
        sx0, sx1 = LEFT_IN, (COLS - 1) * PITCH_X + RIGHT_IN
        seg(sx0, sy0, sx0, sy1)
        seg(sx1, sy0, sx1, sy1)
        for y, xs in ((sy0, TABS_TOP), (sy1, TABS_BOT)):
            cuts = [(c * PITCH_X + a, c * PITCH_X + e) for c in range(COLS) for a, e in tabs(xs)]
            for a, e in minus(sx0, sx1, cuts):
                seg(a, y, e, y)
    for dx, dy in offsets:
        for xs, edge, out in ((TABS_TOP, 0.0, -1), (TABS_BOT, BOARD_H, 1)):
            for xc in xs:
                for x in (dx + xc - TAB_W / 2, dx + xc + TAB_W / 2):
                    seg(x, dy + edge, x, dy + edge + out * GAP)
                n = int(TAB_W // HOLE_PITCH)
                for k in range(n):
                    holes.append((dx + xc + (k - (n - 1) / 2) * HOLE_PITCH, dy + edge + out * HOLE_OFF))

    for k, (x, y) in enumerate(holes):                                    # mouse bites as NPTH
        fp = pcbnew.FOOTPRINT(b)
        fp.SetReference(f"MB{k + 1}")
        fp.Reference().SetVisible(False)
        fp.Value().SetVisible(False)
        fp.SetAttributes(pcbnew.FP_EXCLUDE_FROM_BOM | pcbnew.FP_EXCLUDE_FROM_POS_FILES | pcbnew.FP_BOARD_ONLY)
        p = pcbnew.PAD(fp)
        p.SetAttribute(pcbnew.PAD_ATTRIB_NPTH)
        p.SetShape(pcbnew.PAD_SHAPE_CIRCLE)
        p.SetSize(pcbnew.VECTOR2I(mm(HOLE_D), mm(HOLE_D)))
        p.SetDrillSize(pcbnew.VECTOR2I(mm(HOLE_D), mm(HOLE_D)))
        p.SetLayerSet(pcbnew.PAD.UnplatedHoleMask())
        fp.Add(p)
        fp.SetPosition(pcbnew.VECTOR2I(mm(x), mm(y)))
        b.Add(fp)

    ds = b.GetDesignSettings()
    ds.SetAuxOrigin(pcbnew.VECTOR2I(mm(xl), mm(bot)))                    # panel's bottom-left corner
    os.makedirs(DEST, exist_ok=True)
    panel_pcb = os.path.join(DEST, OUT + ".kicad_pcb")
    b.Save(panel_pcb)
    print(f"panel {xr - xl:.1f} x {bot - top:.1f} mm, {len(offsets)} boards, {len(holes)} mouse-bite holes")

    # ------------------------------------------------------------ gerbers + drill (zip only)
    tmp = tempfile.mkdtemp()
    def run(*args):
        r = subprocess.run([CLI, *args], capture_output=True, text=True)
        if r.returncode:
            print("FAILED:", " ".join(args), r.stdout[-500:], r.stderr[-500:])
    run("pcb", "export", "gerbers", "--output", tmp + os.sep,
        "--layers", "F.Cu,B.Cu,F.Paste,B.Paste,F.Silkscreen,B.Silkscreen,F.Mask,B.Mask,Edge.Cuts",
        "--use-drill-file-origin", "--subtract-soldermask", panel_pcb)
    run("pcb", "export", "drill", "--output", tmp + os.sep, "--format", "excellon",
        "--excellon-units", "mm", "--drill-origin", "plot", "--generate-map", "--map-format", "gerberx2", panel_pcb)
    with zipfile.ZipFile(os.path.join(DEST, OUT + "-gerbers.zip"), "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(os.listdir(tmp)):
            z.write(os.path.join(tmp, f), f)
    shutil.rmtree(tmp)
    run("pcb", "render", "--output", os.path.join(DEST, OUT + ".png"), "--side", "top",
        "--width", "1600", "--height", "1800", "--quality", "basic", "--background", "opaque", panel_pcb)

    # ------------------------------------------------------------ BOM + CPL from the single board
    src = pcbnew.LoadBoard(PCB)
    groups = defaultdict(list)
    cpl = []
    for fp in src.GetFootprints():
        ref = fp.GetReference()
        if fp.IsDNP() or ref.startswith("TP") or ref in HAND:
            continue
        lcsc = fp.GetFieldText("LCSC") if fp.HasField("LCSC") else ""
        pos = fp.GetPosition()
        pads = [(pcbnew.ToMM(q.GetPosition().x), pcbnew.ToMM(q.GetPosition().y), q.GetAttribute() == pcbnew.PAD_ATTRIB_PTH)
                for q in fp.Pads() if q.GetNumber()]
        x, y, rot = jlc_cpl.place(ref, (pcbnew.ToMM(pos.x), pcbnew.ToMM(pos.y)), fp.GetOrientationDegrees(), pads)
        for n, (dx, dy) in enumerate(offsets, 1):
            d = f"{ref}_{n}"
            groups[(lcsc, str(fp.GetFPID().GetLibItemName()))].append((d, fp.GetValue()))
            # CPL is relative to the panel's aux origin (bottom-left), y up
            cpl.append((d, round(x + dx - xl, 3), round(bot - (y + dy), 3), "Bottom" if fp.IsFlipped() else "Top", round(rot % 360, 1)))

    import re
    def natural(r):
        m = re.match(r"([A-Z]+)(\d+)_(\d+)", r)
        return (m.group(1), int(m.group(2)), int(m.group(3))) if m else (r, 0, 0)
    with open(os.path.join(DEST, OUT + "-bom-jlc.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Comment", "Designator", "Footprint", "LCSC"])
        for (lcsc, fpn), items in sorted(groups.items(), key=lambda kv: natural(min((r for r, _ in kv[1]), key=natural))):
            w.writerow([min((v for _, v in items), key=len), ",".join(sorted((r for r, _ in items), key=natural)), fpn, lcsc])
    with open(os.path.join(DEST, OUT + "-cpl-jlc.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Designator", "Mid X", "Mid Y", "Layer", "Rotation"])
        for row in sorted(cpl, key=lambda r: natural(r[0])):
            w.writerow([row[0], f"{row[1]}mm", f"{row[2]}mm", row[3], row[4]])
    print("BOM lines:", len(groups), " placed parts:", len(cpl), " ->", DEST)


if __name__ == "__main__":
    main()
