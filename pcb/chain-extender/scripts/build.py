"""Rebuild everything: schematics, boards, ERC/DRC reports and the JLC files in ../fab/<n>u/. Sizes run in parallel.

    "C:/Program Files/KiCad/10.0/bin/python.exe" build.py

Fails if ERC finds anything, or DRC finds more than the two known warnings (J1/J2 silkscreen trimmed to the board).
"""
import csv, os, re, shutil, subprocess, sys, tempfile, zipfile
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sizes import *

ROOT = os.path.dirname(HERE)
CLI = r"C:/Program Files/KiCad/10.0/bin/kicad-cli.exe"
JLC_ROT = {"J1": 90, "J2": 270}         # as the module board's jlc_cpl.py, confirmed in JLC's preview


def run(*a):
    r = subprocess.run([CLI, *a], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(" ".join(a) + r.stdout[-400:] + r.stderr[-400:])


def one(n):
    subprocess.run([sys.executable, os.path.join(HERE, "gen_board.py"), str(n)], check=True, capture_output=True)
    base = os.path.join(ROOT, f"{n}u", stem(n))
    pcb, sch, fab = base + ".kicad_pcb", base + ".kicad_sch", os.path.join(ROOT, "fab", f"{n}u")
    os.makedirs(fab, exist_ok=True)
    img = os.path.join(ROOT, "fab", "images")
    os.makedirs(img, exist_ok=True)
    out = os.path.join(fab, f"{stem(n)}-v{REV}")
    erc, drc = os.path.join(fab, "erc-report.txt"), os.path.join(fab, "drc-report.txt")
    run("sch", "erc", "--severity-all", "-o", erc, sch)
    run("pcb", "drc", "--severity-all", "--schematic-parity", "-o", drc, pcb)
    e, t = open(erc, encoding="utf-8").read(), open(drc, encoding="utf-8").read()
    kinds = re.findall(r"^\[(\w+)\]", t, re.M)
    assert "ERC messages: 0" in e, f"{n}U ERC"
    assert kinds == ["lib_footprint_mismatch"] * 2 and "Found 0 unconnected" in t, f"{n}U DRC {kinds}"

    tmp = tempfile.mkdtemp()
    run("pcb", "export", "gerbers", "--output", tmp + os.sep, "--layers",
        "F.Cu,B.Cu,F.Silkscreen,B.Silkscreen,F.Mask,B.Mask,Edge.Cuts", "--use-drill-file-origin", "--subtract-soldermask", pcb)
    run("pcb", "export", "drill", "--output", tmp + os.sep, "--format", "excellon", "--excellon-units", "mm", "--drill-origin", "plot", pcb)
    with zipfile.ZipFile(out + "-gerbers.zip", "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(os.listdir(tmp)):
            z.write(os.path.join(tmp, f), f)
    shutil.rmtree(tmp)

    parts = (("J1", "CHAIN_IN  5p R/A header", "PinHeader_1x05_P2.54mm_Horizontal", "C492413", j1_x(n)),
             ("J2", "CHAIN_OUT  5p R/A socket", "PinSocket_1x05_P2.54mm_Horizontal", "C2897387", J2_X))
    with open(out + "-bom-jlc.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["Comment", "Designator", "Footprint", "LCSC"])
        w.writerows([v, r, fp, c] for r, v, fp, c, _ in parts)
    with open(out + "-cpl-jlc.csv", "w", newline="", encoding="utf-8") as f:      # origin: bottom-left board corner
        w = csv.writer(f); w.writerow(["Designator", "Mid X", "Mid Y", "Layer", "Rotation"])
        w.writerows([r, f"{x + TAB_L:.3f}mm", f"{BOT - PIN_Y[2]:.3f}mm", "Top", JLC_ROT[r]] for r, _, _, _, x in parts)
    with open(out + "-hand-solder.csv", "w", newline="", encoding="utf-8") as f:   # for bare boards: order from LCSC
        w = csv.writer(f); w.writerow(["Designator", "Value", "LCSC", "Per board", "Note"])
        w.writerows([["J1", parts[0][1], parts[0][3], 1, "XFCN PZ254R-11-05P: pins point past the THIS MODULE end"],
                     ["J2", parts[1][1], parts[1][3], 1, "HCTL PM254-1-05-W-8.5: opening faces out at the NEXT MODULE end"]])
    run("pcb", "export", "step", "--output", out + ".step", "--subst-models", "--force", pcb)
    h = {2: 760, 3: 440, 4: 300, 5: 240, 6: 200}[n]
    for side in ("top", "bottom"):      # zoom is relative to the picture's height: fill its 2000 px width
        run("pcb", "render", "--output", os.path.join(img, f"{stem(n)}-v{REV}-{side}.png"), "--side", side, "--width", "2000",
            "--height", str(h), "--zoom", f"{(1450 if n == 2 else 1700) / h:.2f}", "--background", "opaque", pcb)
    run("sch", "export", "pdf", "--output", base + "-schematic.pdf", sch)
    return f"{n}U  {length(n):.2f} x {BOT - TOP:.1f} mm  ERC 0, DRC 0 errors / 2 known warnings / 0 unconnected"


if __name__ == "__main__":
    subprocess.run([sys.executable, os.path.join(HERE, "gen_schematic.py")], check=True, capture_output=True)
    with ThreadPoolExecutor(3) as ex:
        for s in ex.map(one, SIZES):
            print(s)
