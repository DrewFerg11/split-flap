"""Autoroute every net (GND included) with Freerouting, on top of gen_board.py + stitch.py.

    "C:/Program Files/KiCad/10.0/bin/python.exe" autoroute.py [passes...]
    "C:/Program Files/KiCad/10.0/bin/python.exe" autoroute.py --finish

Export Specctra DSN -> strip GND (it is the pours + stitch.py's vias) -> Freerouting, several
tries in parallel -> keep the fewest-incomplete / fewest-vias result -> import SES -> save.
The net-class widths (netclasses.py, written into the project file by gen_project.py: Module 1.0, Power 0.6,
Feed 0.4, Ground 0.25) go to Freerouting in the DSN; widths.py audits them afterwards (Freerouting has dropped
power widths before). 4 layers: In1.Cu (GND) and In2.Cu (+3V3) are plane layers, never routed.
--finish locks all copper and routes only what is still open.
"""
import os, re, subprocess, sys, tempfile
import pcbnew

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
PCB = os.path.join(PROJ, "split-flap-controller-mini.kicad_pcb")
sys.path.insert(0, HERE)
from gen_board import W, H  # noqa: E402
JAR = os.path.expanduser(r"~/.kicad-mcp/freerouting-2.1.0.jar")
# GND is routed too (2026-11-28): under the dev board the bottom layer is crowded with signal tracks, and a
# pour-only ground left islands there. Tracks guarantee every GND pad is connected; the pours still fill.
POUR_NETS = set()
FINISH = "--finish" in sys.argv
SCHEDULE = [int(x) for x in sys.argv[1:] if x.isdigit()] or [int(x) for x in os.environ.get("AUTOROUTE_SCHEDULE", "").split() if x.isdigit()] or     ([30, 30, 40, 40] if FINISH else [60, 60, 80, 80, 100, 100, 60, 120])
JOB_TIMEOUT = "00:06:00"   # Freerouting stops and writes its best SES (it ignores -mp while anything is unrouted)
TIMEOUT = 600             # s per try: hard kill if it hangs anyway
NO_B_CU = []          # B.Cu is mostly ground plane; signals may hop under, at a cost

# 4 layers: F.Cu and B.Cu are signal layers over In1.Cu (GND plane) and In2.Cu (+3V3 plane); the planes are
# never routed (layer_rule ... active off), Freerouting drops into them with vias.
AUTOROUTE_SETTINGS = """
    (autoroute_settings
      (fanout off)
      (autoroute on)
      (postroute on)
      (vias on)
      (via_costs 30)
      (plane_via_costs 5)
      (start_ripup_costs 100)
      (start_pass_no 1)
      (layer_rule F.Cu (active on) (preferred_direction horizontal)
        (preferred_direction_trace_costs 1.0) (against_preferred_direction_trace_costs 1.2))
      (layer_rule B.Cu (active on) (preferred_direction vertical)
        (preferred_direction_trace_costs 1.0) (against_preferred_direction_trace_costs 1.2))
      (layer_rule In1.Cu (active off))
      (layer_rule In2.Cu (active off))
    )"""


def mm(v):
    return pcbnew.FromMM(v)


def keepout_rect(board, x0, y0, x1, y1, layer):
    z = pcbnew.ZONE(board)
    z.SetIsRuleArea(True)
    z.SetDoNotAllowTracks(True); z.SetDoNotAllowVias(True)
    z.SetDoNotAllowPads(False); z.SetDoNotAllowZoneFills(False); z.SetDoNotAllowFootprints(False)
    z.SetLayer(layer)
    z.SetZoneName("TMP_AUTOROUTE_KEEPOUT")
    ol = z.Outline(); ol.NewOutline()
    for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
        ol.Append(mm(x), mm(y))
    board.Add(z)
    return z


def strip_pour_nets(dsn_text):
    """Remove (net "GND" ...) blocks from the network section and from any class lists."""
    out, i = [], 0
    pat = re.compile(r'\(net\s+("?)(' + "|".join(re.escape(n) for n in POUR_NETS) + r')\1\s')
    while True:
        m = pat.search(dsn_text, i)
        if not m:
            out.append(dsn_text[i:])
            break
        # only strip inside the network section: a (net ...) that owns (pins ...)
        depth, j = 0, m.start()
        while True:
            c = dsn_text[j]
            if c == "(":
                depth += 1
            elif c == ")":
                depth -= 1
                if depth == 0:
                    break
            j += 1
        block = dsn_text[m.start():j + 1]
        if "(pins" in block:
            out.append(dsn_text[i:m.start()])
        else:
            out.append(dsn_text[i:j + 1])
        i = j + 1
    text = "".join(out)
    for n in POUR_NETS:     # class membership lists: (class name net1 "net 2" ...)
        text = re.sub(r'(\(class\s+\S+[^()]*?)\s"?' + re.escape(n) + r'"?(?=[\s)])', r"\1", text)
    return text


def island_count(ses_path):
    """Import one SES into a scratch copy, fill the pours the way stitch.py --fill does and count what KiCad
    itself still sees as unconnected (open signal nets and cut-off GND islands). Freerouting's own
    'incomplete' count misses both."""
    import stitch
    b = pcbnew.LoadBoard(PCB)
    if not pcbnew.ImportSpecctraSES(b, ses_path):
        return 999
    stitch.grid_stitch(b)
    stitch.fill(b)
    iso = 0
    for _ in range(4):
        n = stitch.stitch_fragments(b)
        iso = stitch.ISOLATED
        stitch.fill(b)
        d = stitch.drop_dangling_vias(b)
        if d:
            stitch.fill(b)
        if not n and not d:
            break
    b.BuildConnectivity()
    c = b.GetConnectivity()
    c.RecalculateRatsnest()
    return c.GetUnconnectedCount(False)


def main():
    board = pcbnew.LoadBoard(PCB)
    if FINISH:
        for t in board.GetTracks():
            t.SetLocked(True)
    tmp = [keepout_rect(board, *r, pcbnew.B_Cu) for r in NO_B_CU]
    # the power islands (gen_board.py zones, priority 2): Freerouting doesn't see zones, so without this it routes
    # other nets straight through them and the fill splits the island. Inset so the island's edge stays reachable.
    for z in list(board.Zones()):
        if z.GetIsRuleArea() or z.GetAssignedPriority() < 2:
            continue
        bb = z.GetBoundingBox()
        x0, y0, x1, y1 = (pcbnew.ToMM(v) for v in (bb.GetX(), bb.GetY(), bb.GetRight(), bb.GetBottom()))
        if x1 - x0 > 1.4 and y1 - y0 > 1.4:
            tmp.append(keepout_rect(board, x0 + 0.6, y0 + 0.6, x1 - 0.6, y1 - 0.6, z.GetLayer()))
    # board-edge keep-out (Freerouting otherwise runs copper ~0.2 mm from the edge; rule is 0.3)
    E = 0.45
    for r in ((0, 0, W, E), (0, H - E, W, H), (0, 0, E, H), (W - E, 0, W, H),
              (0, 0, 2.5, 2.5), (W - 2.5, 0, W, 2.5), (0, H - 2.5, 2.5, H), (W - 2.5, H - 2.5, W, H)):  # r 2 corners
        for layer in (pcbnew.F_Cu, pcbnew.B_Cu):
            tmp.append(keepout_rect(board, *r, layer))
    work = tempfile.mkdtemp(prefix="sfcm-route-")
    dsn, ses = os.path.join(work, "board.dsn"), os.path.join(work, "board.ses")
    assert pcbnew.ExportSpecctraDSN(board, dsn), "DSN export failed"
    text = open(dsn, encoding="utf-8").read()
    if POUR_NETS:
        text = strip_pour_nets(text)
    for L in ("In1.Cu", "In2.Cu"):        # the inner planes: power layers, never a routing layer
        text = re.sub(r"(\(layer " + re.escape(L) + r"\s*\(type )signal\)", r"\1power)", text)
    j = text.find("    (boundary", text.find("(structure"))     # right after the (layer ...) blocks
    text = text[:j] + AUTOROUTE_SETTINGS.strip("\n") + "\n" + text[j:]
    open(dsn, "w", encoding="utf-8").write(text)
    print("DSN:", dsn)
    # All tries run at once (Freerouting is single-threaded and its result varies run to
    # run), then the fewest-incomplete / fewest-vias result is kept.
    procs = []
    for k, passes in enumerate(SCHEDULE):
        out = os.path.join(work, f"try{k}.ses")
        log = open(os.path.join(work, f"try{k}.log"), "w", encoding="utf-8")
        procs.append((k, passes, out, log, subprocess.Popen(
            ["java", "-Xmx1200m", "-jar", JAR, "-de", dsn, "-do", out, "-mp", str(passes), "--router.job_timeout=" + JOB_TIMEOUT, "--gui.enabled=false"],
            stdout=log, stderr=subprocess.STDOUT)))
    best = None
    cands = []
    for k, passes, out, log, pr in procs:
        try:
            pr.wait(timeout=TIMEOUT)
        except subprocess.TimeoutExpired:
            pr.kill()
        log.close()
        text_log = open(log.name, encoding="utf-8", errors="replace").read()
        m = re.findall(r'"incomplete_count":\s*(\d+)', text_log)
        v = re.findall(r'"vias":\s*\{\s*"total_count":\s*(\d+)', text_log)
        if not m or not os.path.exists(out):
            print(f"  try {k}: no result"); continue
        score = (int(m[-1]), int(v[-1]) if v else 999)
        print(f"  try {k} (-mp {passes}): incomplete {score[0]}, vias {score[1]}")
        cands.append((score, out))
        if best is None or score < best[0]:
            best = (score, out)
    assert best, "no SES produced"
    if not FINISH:                       # judge every result by KiCad's own connectivity after the pours are filled
        top = cands
        if len(top) > 1:
            scored = []
            for sc, out in top:
                n = island_count(out)
                print(f"  {os.path.basename(out)}: vias {sc[1]}, KiCad-unconnected {n}")
                scored.append(((n, sc[0], sc[1]), out))      # KiCad's own count first: Freerouting's
            best = min(scored)                                 # "incomplete" counts nets, not connections
            best = ((best[0][1], best[0][2]), best[1])
            print("island-checked pick:", best[1])
    import shutil
    shutil.copy(best[1], ses)
    print("best:", best[0])
    assert os.path.exists(ses), "no SES produced"
    for z in tmp:
        board.Remove(z)
    if not pcbnew.ImportSpecctraSES(board, ses):
        if FINISH and best[0][0] == 0:     # nothing was left to route: the board on disk is already complete
            print("finish: nothing new to import; board unchanged")
            return
        sys.exit("SES import failed")
    pcbnew.SaveBoard(PCB, board)
    print("routed ->", PCB)


if __name__ == "__main__":
    main()
