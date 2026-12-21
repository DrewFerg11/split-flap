"""Protect a GND pocket before a route that would cut it off.

    python maze_tie.py ISLANDED.kicad_pcb REF:PAD [width]       (KiCad's python)

ISLANDED is a copy of the board AFTER the problem route (the pocket came out isolated there): its main GND plane is
the goal. On the current board (BEFORE that route) this routes a GND track from REF:PAD to that main plane, so the
next route has to go round it and the pocket stays tied.
"""
import sys

import numpy as np
import pcbnew

import maze

isl, (ref, num) = sys.argv[1], sys.argv[2].split(":")
w = float(sys.argv[3]) if len(sys.argv) > 3 else 0.3
other = pcbnew.LoadBoard(isl)
frags, groups, main = maze.gnd_groups(other)
board = pcbnew.LoadBoard(maze.PCB)
gnd = board.FindNet("GND").GetNetCode()
trk, via_ok = maze.masks(board, gnd, w)
goal = {L: np.zeros(via_ok.shape, bool) for L in maze.LAYERS}
for i in groups[main]:
    k, f = frags[i]
    maze.raster(f, goal[maze.LAYERS[k]])
for L in maze.LAYERS:
    goal[L] &= ~maze.dilate(~goal[L], w / 2 + 0.15)
    goal[L] &= ~trk[L]
pad = board.FindFootprintByReference(ref).FindPadByNumber(num)
starts = [(k, *maze.cell(pad.GetPosition())) for k, L in enumerate(maze.LAYERS) if pad.IsOnLayer(L)]
for st in starts:                       # the pad sits in the pocket, never in the goal
    goal[maze.LAYERS[st[0]]][st[1], st[2]] = False
path = maze.search(trk, via_ok, starts, goal)
if not path:
    sys.exit("no path")
n, v, ln = maze.commit(board, path, gnd, w, pad.GetPosition())
board.Save(maze.PCB)
print(f"tied {ref}:{num} to the main plane: {n} segments, {v} vias, {ln:.1f} mm")
