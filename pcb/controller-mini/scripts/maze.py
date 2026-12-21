"""Grid maze router for the last few connections on the routed board.

Freerouting re-routes the whole board each pass, so a fix in one place can open a gap somewhere else. This routes
one connection at a time on the finished board (F.Cu and B.Cu, 0.1 mm grid, vias allowed; the In1/In2 planes are
never routed), keeps clear of every other
net, the board edge and the keep-outs, and adds the result. GND pours are not obstacles; refill afterwards.

    python maze.py REF:PAD REF:PAD [width]     pad to pad          (KiCad's python)
    python maze.py --gnd                       tie every isolated GND pour group to the main plane
    python maze.py --net REF:PAD [width]       a pad to the nearest copper of its own net
    python maze.py --join REF:PAD [width]      the piece of copper holding the pad to the rest of its net
"""
import heapq
import os
import sys

import numpy as np
import pcbnew

HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.path.join(os.path.dirname(HERE), "split-flap-controller-mini.kicad_pcb")
G = 0.1            # grid pitch, mm
CLR = 0.2          # copper clearance
EDGE = 0.3         # copper to board edge
VIA_D, VIA_DRILL = 0.6, 0.3
VIA_COST = 12
B_COST = float(os.environ.get("B_COST", "1"))   # >1 keeps routes off the back (ground plane) layer
LAYERS = (pcbnew.F_Cu, pcbnew.B_Cu)
STEPS = [(1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.41), (1, -1, 1.41), (-1, 1, 1.41), (-1, -1, 1.41)]


def mm(v):
    return pcbnew.ToMM(v)


def raster(poly, mask):
    """Mark the grid cells whose centres fall inside a SHAPE_POLY_SET (even-odd over outlines and holes)."""
    ny, nx = mask.shape
    bb = poly.BBox()
    i0, i1 = max(0, int(mm(bb.GetLeft()) / G) - 1), min(nx, int(mm(bb.GetRight()) / G) + 2)
    j0, j1 = max(0, int(mm(bb.GetTop()) / G) - 1), min(ny, int(mm(bb.GetBottom()) / G) + 2)
    if i1 <= i0 or j1 <= j0:
        return
    X, Y = np.meshgrid((np.arange(i0, i1) + 0.5) * G, (np.arange(j0, j1) + 0.5) * G)
    inside = np.zeros(X.shape, bool)
    for k in range(poly.OutlineCount()):
        for ch in [poly.Outline(k)] + [poly.Hole(k, h) for h in range(poly.HoleCount(k))]:
            pts = np.array([(mm(ch.CPoint(n).x), mm(ch.CPoint(n).y)) for n in range(ch.PointCount())])
            if len(pts) < 3:
                continue
            for x1, y1, x2, y2 in zip(pts[:, 0], pts[:, 1], np.roll(pts[:, 0], -1), np.roll(pts[:, 1], -1)):
                if y1 == y2:
                    continue
                cond = (Y >= min(y1, y2)) & (Y < max(y1, y2))
                inside ^= cond & (X < x1 + (Y - y1) * (x2 - x1) / (y2 - y1))
    mask[j0:j1, i0:i1] |= inside


def dilate(mask, r):
    n = int(np.ceil(r / G))
    out = mask.copy()
    for di in range(-n, n + 1):
        for dj in range(-n, n + 1):
            if di * di + dj * dj <= (r / G) ** 2:
                out |= np.roll(np.roll(mask, dj, 0), di, 1)
    return out


def shape(item, layer):
    ps = pcbnew.SHAPE_POLY_SET()
    item.TransformShapeToPolygon(ps, layer, 0, pcbnew.FromMM(0.005), pcbnew.ERROR_OUTSIDE)
    return ps


def masks(board, net, w):
    """Blocked cells per layer for a track of width w on net, and the cells where a via fits."""
    bb = board.GetBoardEdgesBoundingBox()
    shp = (int(mm(bb.GetBottom()) / G) + 1, int(mm(bb.GetRight()) / G) + 1)
    raw = {L: np.zeros(shp, bool) for L in LAYERS}
    holes = np.zeros(shp, bool)
    for it in [p for f in board.GetFootprints() for p in f.Pads()] + list(board.GetTracks()):
        if it.GetNetCode() == net:
            continue
        for L in LAYERS:
            if it.IsOnLayer(L):
                raster(shape(it, L), raw[L])
        if (it.GetClass() == "PAD" and it.HasHole()) or it.GetClass() == "PCB_VIA":
            c = it.GetPosition()
            d = mm(it.GetDrillSizeX() if it.GetClass() == "PAD" else it.GetDrillValue())
            j, i, r = int(mm(c.y) / G), int(mm(c.x) / G), int(np.ceil(d / 2 / G))
            holes[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1] = True
    for z in board.Zones():
        if z.GetIsRuleArea() and z.GetDoNotAllowTracks():
            for L in LAYERS:
                if z.IsOnLayer(L):
                    raster(z.Outline(), raw[L])
    outline = pcbnew.SHAPE_POLY_SET()
    board.GetBoardPolygonOutlines(outline, False)
    inside = np.zeros(shp, bool)
    raster(outline, inside)
    own = np.zeros(shp, bool)            # this net's SMD pads: no via on or against them (solder wicking)
    for f in board.GetFootprints():
        for p in f.Pads():
            if p.GetNetCode() == net and not p.HasHole():
                for L in LAYERS:
                    if p.IsOnLayer(L):
                        raster(shape(p, L), own)
    trk = {L: dilate(raw[L], CLR + w / 2 + G * 0.75) | dilate(~inside, EDGE + w / 2 + G) for L in LAYERS}
    via_ok = ~(dilate(raw[LAYERS[0]], CLR + VIA_D / 2 + G * 0.75) | dilate(raw[LAYERS[1]], CLR + VIA_D / 2 + G * 0.75)
               | dilate(holes, 0.25 + VIA_DRILL / 2 + G) | dilate(~inside, EDGE + VIA_D / 2 + G)
               | dilate(own, 0.25 + VIA_D / 2 + G * 0.75))
    return trk, via_ok


def cell(p):
    return int(mm(p.y) / G), int(mm(p.x) / G)


def search(trk, via_ok, starts, goal):
    """A* from the start nodes (layer, j, i) to any goal cell; start nodes are always enterable."""
    ny, nx = via_ok.shape
    gl = [np.argwhere(goal[L]) for L in LAYERS]
    tgt = np.concatenate([g for g in gl if len(g)]).mean(0)
    h = lambda j, i: abs(j - tgt[0]) + abs(i - tgt[1])
    near = set(starts)
    dist, prev, pq = {}, {}, []
    for st in starts:
        dist[st] = 0
        heapq.heappush(pq, (h(*st[1:]), 0, st))
    while pq:
        _, d, node = heapq.heappop(pq)
        l, j, i = node
        if d > dist.get(node, 1e9):
            continue
        if goal[LAYERS[l]][j, i]:
            path = [node]
            while path[-1] in prev:
                path.append(prev[path[-1]])
            return path[::-1]
        nbrs = [((l, j + dj, i + di), c * (B_COST if l else 1)) for dj, di, c in STEPS]
        if via_ok[j, i]:
            nbrs.append(((1 - l, j, i), VIA_COST))
        for nn, c in nbrs:
            nl, nj, ni = nn
            if not (0 <= nj < ny and 0 <= ni < nx):
                continue
            if trk[LAYERS[nl]][nj, ni] and nn not in near:
                continue
            nd = d + c
            if nd < dist.get(nn, 1e9):
                dist[nn], prev[nn] = nd, node
                heapq.heappush(pq, (nd + h(nj, ni), nd, nn))
    return None


def commit(board, path, net, w, start_xy=None, end_xy=None):
    xy = lambda n: pcbnew.VECTOR2I(pcbnew.FromMM((n[2] + 0.5) * G), pcbnew.FromMM((n[1] + 0.5) * G))
    pts = [path[0]]
    for k in range(1, len(path) - 1):      # keep corners and layer changes only
        p0, p1, p2 = pts[-1], path[k], path[k + 1]
        if p1[0] != p2[0] or p1[0] != p0[0] or (p1[1] - p0[1]) * (p2[2] - p1[2]) != (p1[2] - p0[2]) * (p2[1] - p1[1]):
            pts.append(p1)
    pts.append(path[-1])

    def track(a, b, layer):
        if a == b:
            return
        t = pcbnew.PCB_TRACK(board)
        t.SetStart(a); t.SetEnd(b); t.SetWidth(pcbnew.FromMM(w)); t.SetLayer(layer); t.SetNetCode(net)
        board.Add(t)
    vias = 0
    for p, q in zip(pts, pts[1:]):
        if p[0] != q[0]:
            v = pcbnew.PCB_VIA(board)
            v.SetPosition(xy(p)); v.SetWidth(pcbnew.FromMM(VIA_D)); v.SetDrill(pcbnew.FromMM(VIA_DRILL))
            v.SetNetCode(net); board.Add(v); vias += 1
        else:
            track(xy(p), xy(q), LAYERS[p[0]])
    if start_xy is not None:              # tie the grid-snapped ends to the pad centres
        track(start_xy, xy(path[0]), LAYERS[path[0][0]])
    if end_xy is not None:
        track(end_xy, xy(path[-1]), LAYERS[path[-1][0]])
    return len(pts) - 1 - vias, vias, len(path) * G


def pad_to_pad(board, a, b, w):
    pa = board.FindFootprintByReference(a[0]).FindPadByNumber(a[1])
    pb = board.FindFootprintByReference(b[0]).FindPadByNumber(b[1])
    net = pa.GetNetCode()
    assert pb.GetNetCode() == net, "pads are on different nets"
    trk, via_ok = masks(board, net, w)
    goal = {L: np.zeros(via_ok.shape, bool) for L in LAYERS}
    for L in LAYERS:
        if pb.IsOnLayer(L):
            raster(shape(pb, L), goal[L])
    starts = [(k, *cell(pa.GetPosition())) for k, L in enumerate(LAYERS) if pa.IsOnLayer(L)]
    path = search(trk, via_ok, starts, goal)
    if not path:
        sys.exit("no path")
    n, v, ln = commit(board, path, net, w, pa.GetPosition(), pb.GetPosition() if goal[LAYERS[path[-1][0]]][cell(pb.GetPosition())] else None)
    print(f"routed {a[0]}:{a[1]} -> {b[0]}:{b[1]}: {n} segments, {v} vias, {ln:.1f} mm")


def net_goal(board, net, exclude):
    """Every copper item of net except the given pad (its cluster is just that pad after a move)."""
    goal = None
    for it in [p for f in board.GetFootprints() for p in f.Pads()] + list(board.GetTracks()):
        if it.GetNetCode() != net or it == exclude:
            continue
        if goal is None:
            bb = board.GetBoardEdgesBoundingBox()
            shp = (int(mm(bb.GetBottom()) / G) + 1, int(mm(bb.GetRight()) / G) + 1)
            goal = {L: np.zeros(shp, bool) for L in LAYERS}
        for L in LAYERS:
            if it.IsOnLayer(L):
                raster(shape(it, L), goal[L])
    return goal


def pad_to_net(board, pad, w):
    net = pad.GetNetCode()
    trk, via_ok = masks(board, net, w)
    goal = net_goal(board, net, pad)
    starts = [(k, *cell(pad.GetPosition())) for k, L in enumerate(LAYERS) if pad.IsOnLayer(L)]
    path = search(trk, via_ok, starts, goal)
    if not path:
        return None
    return commit(board, path, net, w, pad.GetPosition())


def move_part(board, ref, cx, cy, rad=6.0, pick=0):
    """Move ref to the free spot nearest (cx, cy): its pads clear of other nets' copper, its courtyard clear of the
    other courtyards. Its old tracks are left dangling: run stitch.py --prune afterwards."""
    fp = board.FindFootprintByReference(ref)
    pads = list(fp.Pads())
    trk = {}
    for p in pads:
        if p.GetNetCode() not in trk:
            trk[p.GetNetCode()] = masks(board, p.GetNetCode(), 0.0)[0][LAYERS[0]]
    others = [f.GetCourtyard(pcbnew.F_CrtYd) for f in board.GetFootprints() if f.GetReference() != ref]
    found = []
    eb = board.GetBoardEdgesBoundingBox()
    eb.Inflate(-pcbnew.FromMM(0.3))
    for rot in (0, 90, 180, 270):
        fp.SetOrientationDegrees(rot)
        for dx in np.arange(-rad, rad + 0.01, 0.25):
            for dy in np.arange(-rad, rad + 0.01, 0.25):
                d = float(np.hypot(dx, dy))
                if d > rad:
                    continue
                fp.SetPosition(pcbnew.VECTOR2I(pcbnew.FromMM(float(cx + dx)), pcbnew.FromMM(float(cy + dy))))
                ok = True
                for p in pads:
                    m = np.zeros(trk[p.GetNetCode()].shape, bool)
                    raster(shape(p, LAYERS[0]), m)
                    if (m & trk[p.GetNetCode()]).any():
                        ok = False; break
                if not ok:
                    continue
                fp.BuildCourtyardCaches()
                cy_ = fp.GetCourtyard(pcbnew.F_CrtYd)
                cb = cy_.BBox()
                if not (eb.GetLeft() <= cb.GetLeft() and cb.GetRight() <= eb.GetRight() and
                        eb.GetTop() <= cb.GetTop() and cb.GetBottom() <= eb.GetBottom()):
                    continue
                if any(o.OutlineCount() and cy_.Collide(o.Outline(0)) for o in others):
                    continue
                found.append((d, rot, float(cx + dx), float(cy + dy)))
    spots = []                      # free spots, nearest first, at least 1.5 mm apart
    for f in sorted(found):
        if all(np.hypot(f[2] - g[2], f[3] - g[3]) >= 1.5 for g in spots):
            spots.append(f)
    print(f"{len(spots)} distinct free spots for {ref}")
    if pick >= len(spots):
        sys.exit(f"no spot {pick} for {ref}")
    _, rot, x, y = spots[pick]
    fp.SetOrientationDegrees(rot)
    fp.SetPosition(pcbnew.VECTOR2I(pcbnew.FromMM(x), pcbnew.FromMM(y)))
    print(f"moved {ref} to ({x:.2f},{y:.2f}) rot {rot}")
    return fp


def join(board, pad, w):
    """Route from the copper already connected to pad to the rest of its net (another, separate piece)."""
    net = pad.GetNetCode()
    shp = masks(board, net, w)[1].shape
    cells = {L: np.zeros(shp, bool) for L in LAYERS}
    viaz = np.zeros(shp, bool)
    for it in [p for f in board.GetFootprints() for p in f.Pads()] + list(board.GetTracks()):
        if it.GetNetCode() != net:
            continue
        for L in LAYERS:
            if it.IsOnLayer(L):
                raster(shape(it, L), cells[L])
        if it.GetClass() == "PCB_VIA" or (it.GetClass() == "PAD" and it.HasHole()):
            m = np.zeros(shp, bool)
            raster(shape(it, LAYERS[0]), m)
            viaz |= m
    # flood the piece holding the pad: 4-neighbours on a layer, layer to layer through vias and plated holes
    seen = {L: np.zeros(shp, bool) for L in LAYERS}
    j0, i0 = cell(pad.GetPosition())
    stack = [(k, j0, i0) for k, L in enumerate(LAYERS) if pad.IsOnLayer(L)]
    while stack:
        k, j, i = stack.pop()
        L = LAYERS[k]
        if not (0 <= j < shp[0] and 0 <= i < shp[1]) or seen[L][j, i] or not cells[L][j, i]:
            continue
        seen[L][j, i] = True
        stack += [(k, j + 1, i), (k, j - 1, i), (k, j, i + 1), (k, j, i - 1)]
        if viaz[j, i]:
            stack.append((1 - k, j, i))
    goal = {L: cells[L] & ~dilate(seen[L], 0.15) for L in LAYERS}
    if not any(g.any() for g in goal.values()):
        return "already joined"
    trk, via_ok = masks(board, net, w)
    starts = [(k, int(j), int(i)) for k, L in enumerate(LAYERS) for j, i in np.argwhere(seen[L] & ~trk[L])]
    path = search(trk, via_ok, starts, goal)
    if not path:
        return None
    return commit(board, path, net, w)


def gnd_groups(board):
    """GND pour fragments, union-found through GND vias and pads; returns (frags, groups, main root)."""
    frags = []
    for z in board.Zones():
        if z.GetNetname() != "GND" or z.GetIsRuleArea():
            continue
        for k, L in enumerate(LAYERS):
            if z.IsOnLayer(L):
                ps = z.GetFilledPolysList(L)
                for i in range(ps.OutlineCount()):
                    one = pcbnew.SHAPE_POLY_SET(); one.AddOutline(ps.Outline(i))
                    for hh in range(ps.HoleCount(i)):
                        one.AddHole(ps.Hole(i, hh))
                    frags.append((k, one))
    parent = list(range(len(frags)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    anchors = [t for t in board.GetTracks() if t.GetNetname() == "GND"]
    anchors += [p for f in board.GetFootprints() for p in f.Pads() if p.GetNetname() == "GND"]
    for a in anchors:       # a via / THT pad joins both layers; a track or SMD pad joins what it touches on its layer
        pts = [a.GetStart(), a.GetEnd()] if a.GetClass() == "PCB_TRACK" else [a.GetPosition()]
        hit = [i for i, (k, f) in enumerate(frags) if a.IsOnLayer(LAYERS[k]) and any(f.Contains(p) for p in pts)]
        for i in hit[1:]:
            parent[find(i)] = find(hit[0])
    plane = [z for z in board.Zones() if z.GetNetname() == "GND" and not z.GetIsRuleArea() and z.IsOnLayer(pcbnew.In1_Cu)]
    if plane:          # 4 layers: everything a GND via or plated pad touches is tied through the In1.Cu plane
        tied = [i for i, (k, f) in enumerate(frags)
                if any(a.GetClass() != "PCB_TRACK" and (a.GetClass() == "PCB_VIA" or a.HasHole()) and f.Contains(a.GetPosition())
                       for a in anchors)]
        for i in tied[1:]:
            parent[find(i)] = find(tied[0])
    main = find(max(range(len(frags)), key=lambda i: frags[i][1].Area()))
    groups = {}
    for i in range(len(frags)):
        groups.setdefault(find(i), []).append(i)
    return frags, groups, main


def gnd(board, w=float(os.environ.get("GND_W", "0.3"))):
    gnd_net = board.FindNet("GND").GetNetCode()
    frags, groups, main = gnd_groups(board)
    trk, via_ok = masks(board, gnd_net, w)
    goal = {L: np.zeros(via_ok.shape, bool) for L in LAYERS}
    for i in groups[main]:
        k, f = frags[i]
        raster(f, goal[LAYERS[k]])
    for L in LAYERS:        # land well inside the main pour
        goal[L] &= ~dilate(~goal[L], w / 2 + 0.15)
    done = 0
    for root, members in groups.items():
        if root == main:
            continue
        src = {L: np.zeros(via_ok.shape, bool) for L in LAYERS}
        for i in members:
            k, f = frags[i]
            raster(f, src[LAYERS[k]])
        starts = []
        for k, L in enumerate(LAYERS):
            core = src[L] & ~dilate(~src[L], w / 2 + 0.15)
            starts += [(k, int(j), int(i)) for j, i in np.argwhere(core & ~trk[L])]
        if not starts:
            print("  group without room to start a track; skipped")
            continue
        path = search(trk, via_ok, starts, goal)
        if not path:
            print(f"  no path for the group at cell {starts[0]}")
            continue
        n, v, ln = commit(board, path, gnd_net, w)
        done += 1
        print(f"  tied a GND group: {n} segments, {v} vias, {ln:.1f} mm, from ({path[0][2] * G:.1f},{path[0][1] * G:.1f})")
    print(f"GND groups tied: {done} of {len(groups) - 1}")


if __name__ == "__main__":
    brd = pcbnew.LoadBoard(PCB)
    if sys.argv[1] == "--gnd":
        gnd(brd)
    elif sys.argv[1] == "--net":           # --net REF:PAD [width]: route a pad to the nearest copper of its own net
        ref, num = sys.argv[2].split(":")
        pd = brd.FindFootprintByReference(ref).FindPadByNumber(num)
        r = pad_to_net(brd, pd, float(sys.argv[3]) if len(sys.argv) > 3 else 0.2)
        print(f"routed {ref}:{num} -> {pd.GetNetname()}:", f"{r[0]} segments, {r[1]} vias, {r[2]:.1f} mm" if r else "NO PATH")
    elif sys.argv[1] == "--join":          # --join REF:PAD [width]: join the piece holding the pad to the rest of its net
        ref, num = sys.argv[2].split(":")
        pd = brd.FindFootprintByReference(ref).FindPadByNumber(num)
        r = join(brd, pd, float(sys.argv[3]) if len(sys.argv) > 3 else 0.2)
        print(f"joined {ref}:{num} ({pd.GetNetname()}):", r if isinstance(r, str) else
              (f"{r[0]} segments, {r[1]} vias, {r[2]:.1f} mm" if r else "NO PATH"))
    elif sys.argv[1] == "--move":          # --move REF X Y RADIUS K: move a two-pad part to its K-th free spot, then route each pad to its net
        f = move_part(brd, sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5]), int(sys.argv[6]))
        for pd in f.Pads():
            r = pad_to_net(brd, pd, 0.2)
            print(f"  pad {pd.GetNumber()} ({pd.GetNetname()}):", f"{r[0]} segments, {r[1]} vias, {r[2]:.1f} mm" if r else "NO PATH")
    else:
        pad_to_pad(brd, sys.argv[1].split(":"), sys.argv[2].split(":"), float(sys.argv[3]) if len(sys.argv) > 3 else 0.2)
    brd.Save(PCB)
