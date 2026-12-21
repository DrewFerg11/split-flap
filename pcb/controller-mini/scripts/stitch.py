"""GND fan-out: a via beside every top-side SMD GND pad, into the B.Cu ground plane.

    "C:/Program Files/KiCad/10.0/bin/python.exe" stitch.py           # before autorouting
    "C:/Program Files/KiCad/10.0/bin/python.exe" stitch.py --prune   # after routing: drop dangling stubs
    "C:/Program Files/KiCad/10.0/bin/python.exe" stitch.py --fill    # then: extra stitching + zone fill

GND is never autorouted (autoroute.py strips it): the pours plus these vias carry it.
"""
import math, os, subprocess, sys
import pcbnew

HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.path.join(os.path.dirname(HERE), "split-flap-controller-mini.kicad_pcb")
sys.path.insert(0, HERE)
from gen_board import W, H, NOTCH_KEEPOUT, B_NOTCH as NOTCH, B_NO_VIA  # noqa: E402
VIA_D, VIA_DRILL, CLR = 0.6, 0.3, 0.25


def mm(v):
    return pcbnew.FromMM(v)


def obstacles(board):
    """(x, y, radius, net) circles approximating every pad, via and track point (mm)."""
    obs = []
    for fp in board.GetFootprints():
        for p in fp.Pads():
            bb = p.GetBoundingBox()
            x0, y0, x1, y1 = (pcbnew.ToMM(v) for v in (bb.GetX(), bb.GetY(), bb.GetRight(), bb.GetBottom()))
            obs.append(("box", x0, y0, x1, y1, p.GetNetname(), p.IsOnLayer(pcbnew.F_Cu), p.IsOnLayer(pcbnew.B_Cu)))
    for t in board.GetTracks():
        if t.GetClass() == "PCB_VIA":
            c = t.GetPosition(); r = pcbnew.ToMM(t.GetWidth(pcbnew.F_Cu)) / 2
            x, y = pcbnew.ToMM(c.x), pcbnew.ToMM(c.y)
            obs.append(("box", x - r, y - r, x + r, y + r, t.GetNetname(), True, True))
        else:
            a, b = t.GetStart(), t.GetEnd(); hw = pcbnew.ToMM(t.GetWidth()) / 2
            ax, ay, bx, by = (pcbnew.ToMM(v) for v in (a.x, a.y, b.x, b.y))
            obs.append(("seg", ax, ay, bx, by, t.GetNetname(), t.GetLayer() == pcbnew.F_Cu, t.GetLayer() == pcbnew.B_Cu, hw))
    return obs


def seg_dist(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def keepouts_ok(x, y, r):
    """Outside the notch's screw-head keep-out, the antenna guard and the rail grooves (gen_board.py)."""
    if any(x0 - r - 0.05 < x < x1 + r + 0.05 and y0 - r - 0.05 < y < y1 + r + 0.05 for x0, y0, x1, y1 in B_NO_VIA):
        return False
    return math.hypot(x - NOTCH[0], y - NOTCH[1]) >= NOTCH_KEEPOUT + r + 0.05


def clear(x, y, r, obs, own_net="GND"):
    if x - r < 0.5 or y - r < 0.5 or x + r > W - 0.5 or y + r > H - 0.5:
        return False
    if not keepouts_ok(x, y, r):
        return False
    for o in obs:
        if o[5] == own_net:
            # a via never sits on or against a pad, even its own: its hole would wick solder from the joint
            if o[0] == "box":
                _, x0, y0, x1, y1 = o[:5]
                if math.hypot(max(x0 - x, 0, x - x1), max(y0 - y, 0, y - y1)) < r + 0.2:
                    return False
            continue
        if o[0] == "box":
            _, x0, y0, x1, y1 = o[:5]
            dx = max(x0 - x, 0, x - x1); dy = max(y0 - y, 0, y - y1)
            if math.hypot(dx, dy) < r + CLR:
                return False
        else:
            _, ax, ay, bx, by, _, _, _, hw = o
            if seg_dist(x, y, ax, ay, bx, by) < r + hw + CLR:
                return False
    return True


def add_via(board, net, x, y):
    v = pcbnew.PCB_VIA(board)
    v.SetPosition(pcbnew.VECTOR2I(mm(x), mm(y))); v.SetWidth(mm(VIA_D)); v.SetDrill(mm(VIA_DRILL))
    v.SetNet(net); v.SetLocked(True)
    board.Add(v)


def add_trk(board, net, a, b, w):
    t = pcbnew.PCB_TRACK(board)
    t.SetStart(pcbnew.VECTOR2I(mm(a[0]), mm(a[1]))); t.SetEnd(pcbnew.VECTOR2I(mm(b[0]), mm(b[1])))
    t.SetWidth(mm(w)); t.SetLayer(pcbnew.F_Cu); t.SetNet(net); t.SetLocked(True)
    board.Add(t)


def fanout(board, netname="GND"):
    """A via beside every top-side SMD pad of netname: GND into the pours and the In1.Cu plane, +3V3 into the
    In2.Cu plane. +3V3 necks are 0.4 mm (the width audit's minimum); a pad a track of its net already leaves is
    skipped for +3V3 (gen_board.py's locked drops)."""
    gnd = board.FindNet(netname)
    n = 0
    have = {(t.GetStart().x, t.GetStart().y) for t in board.GetTracks() if t.GetNetname() == netname} |            {(t.GetEnd().x, t.GetEnd().y) for t in board.GetTracks() if t.GetNetname() == netname}
    for fp in board.GetFootprints():
        if fp.IsFlipped():
            continue
        fc = fp.GetPosition()
        for p in fp.Pads():
            if p.GetNetname() != netname or p.GetAttribute() != pcbnew.PAD_ATTRIB_SMD or not p.GetNumber():
                continue
            if netname != "GND" and (p.GetPosition().x, p.GetPosition().y) in have:
                continue
            px, py = pcbnew.ToMM(p.GetPosition().x), pcbnew.ToMM(p.GetPosition().y)
            sx, sy = (pcbnew.ToMM(v) for v in (p.GetBoundingBox().GetWidth(), p.GetBoundingBox().GetHeight()))
            out = math.atan2(py - pcbnew.ToMM(fc.y), px - pcbnew.ToMM(fc.x))
            obs = obstacles(board)
            done = False
            tw = 0.2 if min(sx, sy) < 0.4 else 0.25 if min(sx, sy) < 0.6 else 0.4   # fine-pitch pads get a thin neck
            if netname != "GND":
                tw = 0.4
            for dist in (0.0, 0.4, 0.8, 1.2, 1.8):
                for k in range(16):
                    a = out + (k // 2) * (1 if k % 2 else -1) * math.pi / 8
                    reach = max(sx, sy) / 2 + VIA_D / 2 + 0.15 + dist
                    x, y = px + reach * math.cos(a), py + reach * math.sin(a)
                    if clear(x, y, VIA_D / 2, obs, own_net=netname) and not near_via(board, x, y) and all(
                            seg_dist(ox, oy, px, py, x, y) > 0 for ox, oy in []):
                        # the joining track must also clear other nets
                        ok = all(o[5] == netname or not o[6] or (o[0] == "box" and not _seg_hits_box(px, py, x, y, o, tw / 2)) or
                                 (o[0] == "seg" and _seg_seg(px, py, x, y, o) >= o[8] + tw / 2 + CLR)
                                 for o in obs)
                        if ok:
                            add_trk(board, gnd, (px, py), (x, y), tw)
                            add_via(board, gnd, x, y)
                            n += 1; done = True
                            break
                if done:
                    break
            if not done:
                print(f"  no fan-out room: {fp.GetReference()}.{p.GetNumber()}")
    return n


def near_via(board, x, y, d=0.9):
    """A via (any net) within d mm, centre to centre: two vias that close break the hole-to-hole rule."""
    for t in board.GetTracks():
        if t.GetClass() == "PCB_VIA":
            c = t.GetPosition()
            if math.hypot(pcbnew.ToMM(c.x) - x, pcbnew.ToMM(c.y) - y) < d:
                return True
    return False


def _seg_hits_box(ax, ay, bx, by, o, hw=0.2):
    _, x0, y0, x1, y1 = o[:5]
    for i in range(21):
        x, y = ax + (bx - ax) * i / 20, ay + (by - ay) * i / 20
        dx = max(x0 - x, 0, x - x1); dy = max(y0 - y, 0, y - y1)
        if math.hypot(dx, dy) < hw + 0.2:
            return True
    return False


def _cross(ax, ay, bx, by, cx, cy, dx, dy):
    """True when segments AB and CD intersect."""
    def orient(px, py, qx, qy, rx, ry):
        return (qx - px) * (ry - py) - (qy - py) * (rx - px)
    d1, d2 = orient(cx, cy, dx, dy, ax, ay), orient(cx, cy, dx, dy, bx, by)
    d3, d4 = orient(ax, ay, bx, by, cx, cy), orient(ax, ay, bx, by, dx, dy)
    return (d1 > 0) != (d2 > 0) and (d3 > 0) != (d4 > 0)


def _seg_seg(ax, ay, bx, by, o):
    _, cx, cy, dx, dy = o[:5]
    if _cross(ax, ay, bx, by, cx, cy, dx, dy):
        return 0.0
    return min(seg_dist(ax, ay, cx, cy, dx, dy), seg_dist(bx, by, cx, cy, dx, dy),
               seg_dist(cx, cy, ax, ay, bx, by), seg_dist(dx, dy, ax, ay, bx, by))


def grid_stitch(board, pitch=4.0):
    """Extra GND vias on a grid where both layers are free, to tie the F pour to the B plane."""
    gnd = board.FindNet("GND")
    obs = obstacles(board)
    n = 0
    y = 2.0
    while y < H - 1.5:
        x = 2.0
        while x < W - 1.5:
            if clear(x, y, VIA_D / 2 + 0.3, obs, own_net=None):
                add_via(board, gnd, x, y)
                obs.append(("box", x - 0.3, y - 0.3, x + 0.3, y + 0.3, "GND", True, True))
                n += 1
            x += pitch
        y += pitch
    return n


def _frags(board):
    out = []          # (layer_name, SHAPE_POLY_SET)
    for z in board.Zones():
        if z.GetNetname() != "GND" or z.GetIsRuleArea():
            continue
        for L, nm in ((pcbnew.F_Cu, "F"), (pcbnew.In1_Cu, "I1"), (pcbnew.B_Cu, "B")):
            if not z.IsOnLayer(L):
                continue
            ps = z.GetFilledPolysList(L)
            for i in range(ps.OutlineCount()):
                one = pcbnew.SHAPE_POLY_SET(); one.AddOutline(ps.Outline(i))
                for h in range(ps.HoleCount(i)):
                    one.AddHole(ps.Hole(i, h))
                out.append((nm, one))
    return out


ISOLATED = 0          # groups the last stitch_fragments() call could not tie to the main plane


def stitch_fragments(board):
    """Union-find over GND pour fragments joined by vias / THT pads; tie every group that is not
    the main one to the main group with a via where they overlap. One via per call per group."""
    gnd = board.FindNet("GND")
    frags = _frags(board)
    parent = list(range(len(frags)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    anchors = [t.GetPosition() for t in board.GetTracks() if t.GetClass() == "PCB_VIA" and t.GetNetname() == "GND"]
    anchors += [p.GetPosition() for fp in board.GetFootprints() for p in fp.Pads()
                if p.GetNetname() == "GND" and p.GetAttribute() == pcbnew.PAD_ATTRIB_PTH]
    for a in anchors:
        hit = [i for i, (_, f) in enumerate(frags) if f.Contains(a)]
        for i in hit[1:]:
            parent[find(i)] = find(hit[0])
    area = lambda f: f.Area()
    main = find(max(range(len(frags)), key=lambda i: area(frags[i][1])))
    groups = {}
    for i in range(len(frags)):
        groups.setdefault(find(i), []).append(i)
    obs = obstacles(board)
    added = 0
    global ISOLATED
    ISOLATED = 0
    for root, members in groups.items():
        if root == main:
            continue
        placed = False
        for i in members:
            lay, f = frags[i]
            other = [frags[j][1] for j in groups[main] if frags[j][0] != lay]
            bb = f.BBox()
            x0, y0, x1, y1 = (pcbnew.ToMM(v) for v in (bb.GetX(), bb.GetY(), bb.GetRight(), bb.GetBottom()))
            y = y0
            while y <= y1 and not placed:
                x = x0
                while x <= x1 and not placed:
                    pts = [(x, y)] + [(x + 0.4 * math.cos(k * math.pi / 4), y + 0.4 * math.sin(k * math.pi / 4)) for k in range(8)]
                    vs = [pcbnew.VECTOR2I(mm(a), mm(b)) for a, b in pts]
                    if all(f.Contains(v) for v in vs) and any(all(o.Contains(v) for v in vs) for o in other) and \
                            keepouts_ok(x, y, VIA_D / 2) and clear(x, y, VIA_D / 2, obs, own_net=None):
                        add_via(board, gnd, x, y); added += 1; placed = True
                    x += 0.2
                y += 0.2
            if placed:
                break
        if not placed and tether(board, [frags[i] for i in members], [frags[j] for j in groups[main]], obs):
            added += 1; placed = True
        if not placed:
            ISOLATED += 1
            bb = frags[members[0]][1].BBox()
            print(f"  isolated GND group near ({pcbnew.ToMM(bb.GetX()):.1f},{pcbnew.ToMM(bb.GetY()):.1f}): no overlap with the main plane")
    return added


TETHERS = set()


def tether(board, iso, main, obs):
    """Tie an isolated GND group to the main plane with a short track from one of its GND pads to a via that lands
    inside a main-plane fragment (either layer). Used when the group overlaps the main plane nowhere."""
    gnd = board.FindNet("GND")
    def inside(frs, x, y, r=0.45):
        pts = [(x, y)] + [(x + r * math.cos(k * math.pi / 4), y + r * math.sin(k * math.pi / 4)) for k in range(8)]
        vs = [pcbnew.VECTOR2I(mm(a), mm(b)) for a, b in pts]
        return any(all(f.Contains(v) for v in vs) for _, f in frs)
    pads = [p for fp in board.GetFootprints() for p in fp.Pads() if p.GetNetname() == "GND" and p.IsOnLayer(pcbnew.F_Cu)
            and any(f.Contains(p.GetPosition()) for _, f in iso)]
    for p in pads:
        px, py = pcbnew.ToMM(p.GetPosition().x), pcbnew.ToMM(p.GetPosition().y)
        for dist in [1.0 + 0.4 * k for k in range(12)]:
            for k in range(24):
                a = k * math.pi / 12
                x, y = px + dist * math.cos(a), py + dist * math.sin(a)
                if not inside(main, x, y) or not clear(x, y, VIA_D / 2, obs):
                    continue
                if not all(o[5] == "GND" or not o[6] or (o[0] == "box" and not _seg_hits_box(px, py, x, y, o, 0.15)) or
                           (o[0] == "seg" and _seg_seg(px, py, x, y, o) >= o[8] + 0.15 + CLR) for o in obs):
                    continue
                if (round(x, 2), round(y, 2)) in TETHERS:      # already tied here: the group is cut off some other way
                    continue
                TETHERS.add((round(x, 2), round(y, 2)))
                add_trk(board, gnd, (px, py), (x, y), 0.3)
                add_via(board, gnd, x, y)
                obs.append(("seg", px, py, x, y, "GND", True, False, 0.15))
                print(f"  tethered GND group at {p.GetParentFootprint().GetReference()}.{p.GetNumber()} -> ({x:.1f},{y:.1f})")
                return True
    return False


def prune(board):
    """Delete track segments with a free end (Freerouting leftovers): one pass. The caller repeats it in a
    fresh process, since SWIG typing breaks after board.Remove()."""
    total = 0
    if True:
        tracks = [t for t in board.GetTracks() if t.GetClass() == "PCB_TRACK"]
        ends = {}
        for t in tracks:
            for p in (t.GetStart(), t.GetEnd()):
                ends[(p.x, p.y, t.GetLayer())] = ends.get((p.x, p.y, t.GetLayer()), 0) + 1
        def anchored(p, layer, net):
            for v in board.GetTracks():
                if v.GetClass() == "PCB_VIA" and v.GetNetname() == net and (v.GetPosition() - p).EuclideanNorm() < mm(0.05):
                    return True
            for fp in board.GetFootprints():
                for pad in fp.Pads():
                    if pad.GetNetname() == net and pad.IsOnLayer(layer) and pad.HitTest(p):
                        return True
            for o in tracks:                # T-junction: the end lands on another segment's middle
                if o.GetNetname() == net and o.GetLayer() == layer and                         (o.GetStart() - p).EuclideanNorm() > mm(0.01) and (o.GetEnd() - p).EuclideanNorm() > mm(0.01) and                         o.HitTest(p, 0):
                    return True
            return False
        # the finish pass locks every track, so "locked" can't mean "keep": the trunk (>= 1.05 mm, gen_board.py)
        # is what must stay
        keep = lambda t: pcbnew.ToMM(t.GetWidth()) >= 1.04          # gen_board's trunks are 1.05 mm and up
        dead = [t for t in tracks if not keep(t) and any(
            ends[(p.x, p.y, t.GetLayer())] < 2 and not anchored(p, t.GetLayer(), t.GetNetname())
            for p in (t.GetStart(), t.GetEnd()))]
        # a short router stub lying wholly inside a wider same-net track adds nothing (and DRC calls its end dangling)
        dead += [t for t in tracks if not keep(t) and t not in dead and pcbnew.ToMM(t.GetLength()) < 2.0 and any(
            o is not t and o.GetNetname() == t.GetNetname() and o.GetLayer() == t.GetLayer() and o.GetWidth() > t.GetWidth()
            and o.HitTest(t.GetStart(), 0) and o.HitTest(t.GetEnd(), 0) for o in tracks)]
        if not dead:
            return total
        for t in dead:
            board.Remove(t)
        total += len(dead)
    return total


def fill(board):
    filler = pcbnew.ZONE_FILLER(board)
    filler.Fill(board.Zones())


def drop_dangling_vias(board):
    """Stitching vias that ended up in a hole of the pour on either layer (no copper around them after the
    fill) connect nothing and DRC flags them. Remove them; the caller refills."""
    polys = {L: [] for L in (pcbnew.F_Cu, pcbnew.B_Cu)}
    for z in board.Zones():
        if z.GetNetname() == "GND" and not z.GetIsRuleArea():
            for L in polys:
                if z.IsOnLayer(L):
                    polys[L].append(z.GetFilledPolysList(L))
    dead = [v for v in board.GetTracks() if v.GetClass() == "PCB_VIA" and v.GetNetname() == "GND"
            and not any(any(ps.Contains(v.GetPosition()) for ps in polys[L]) for L in polys)]
    tracked = {(t.GetStart().x, t.GetStart().y) for t in board.GetTracks() if t.GetClass() == "PCB_TRACK"} |               {(t.GetEnd().x, t.GetEnd().y) for t in board.GetTracks() if t.GetClass() == "PCB_TRACK"}
    dead = [v for v in dead if (v.GetPosition().x, v.GetPosition().y) not in tracked]   # keep fan-out vias
    for v in dead:
        board.Remove(v)
    return len(dead)


if __name__ == "__main__":
    b = pcbnew.LoadBoard(PCB)
    if "--prune" in sys.argv:          # own process per pass: SWIG typing breaks after board.Remove()
        n = prune(b)
        print("pruned dangling segments:", n)
        if n:
            pcbnew.SaveBoard(PCB, b)
            sys.exit(subprocess.run([sys.executable, os.path.abspath(__file__), "--prune"]).returncode)
    elif "--fill" in sys.argv:
        print("grid stitching vias:", grid_stitch(b))
        fill(b)
        for _ in range(8):                  # tie islands, drop vias left in pour holes, refill, until stable
            n = stitch_fragments(b)
            print("fragment stitching vias:", n)
            fill(b)
            d = drop_dangling_vias(b)
            print("dangling stitching vias removed:", d)
            if d:
                fill(b)
            if not n and not d:
                break
    elif "--fanout-3v3" in sys.argv:
        print("+3V3 fan-out vias:", fanout(b, "+3V3"))
    else:
        print("GND fan-out vias:", fanout(b))
    pcbnew.SaveBoard(PCB, b)
