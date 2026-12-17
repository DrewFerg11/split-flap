"""Printable fit-check model of the assembled board: fab/<board>-v0.1-fitcheck.stl

    python fitcheck_stl.py

The board with every 3D model (KiCad's STL export), cut flat at the board's underside so it prints without supports:
the through-hole leads that would poke out below are removed. The dev board has no 3D model here, so simple blocks
stand in for it: its PCB on its two 8.5 mm sockets and the header pins' 2.5 mm spacer, the WROOM module with its antenna past the front edge,
and the two USB-C receptacles at the back edge.
For checking the end cap and the wiring space, not for exact dimensions.
"""
import os, subprocess, tempfile
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
NAME = "split-flap-controller-direct"
PCB = os.path.join(PROJ, NAME + ".kicad_pcb")
OUT = os.path.join(PROJ, "fab", NAME + "-v0.1-fitcheck.stl")
CLI = r"C:/Program Files/KiCad/10.0/bin/kicad-cli.exe"

raw = os.path.join(tempfile.gettempdir(), "sfcm-fitcheck-raw.stl")
subprocess.run([CLI, "pcb", "export", "stl", "--subst-models", "--no-dnp", "--force", "-o", raw, PCB],
               check=True, capture_output=True)
mesh = trimesh.load(raw)

# cut every body at z = 0 (the board's underside): keep what is above, close the cut where the body allows it
kept = []
for body in mesh.split(only_watertight=False):
    if body.bounds[1][2] <= 0.0:
        continue                                   # wholly below the board: a lead tip
    if body.bounds[0][2] < 0.0:
        try:
            body = body.slice_plane([0, 0, 0], [0, 0, 1], cap=body.is_watertight)
        except Exception:
            body = body.slice_plane([0, 0, 0], [0, 0, 1], cap=False)
    if body is not None and len(body.faces):
        kept.append(body)

# ESP32-S3 dev board stand-in (board frame: x right, y down; the STL's y is negated). Board top is z ~1.6. In its
# two sockets (8.5 mm) on its header pins' plastic spacer (2.5 mm): the sockets, its PCB, the WROOM module
# overhanging the front edge with its antenna, two USB-C receptacles at the back edge. Dimensions from gen_board.py.
# gen_board.py's geometry constants, read without importing pcbnew (this runs under the Python that has trimesh)
_src = open(os.path.join(HERE, "gen_board.py"), encoding="utf-8").read()
_g = {}
exec(_src[_src.index("W, H, CORNER"):_src.index("# Parts that may sit under the dev board")], _g)
DK_USB_X, DK_ANT_X, DK_Y0, DK_Y1, DK_TOP_Y, DK_BOT_Y = (_g[k] for k in ("DK_USB_X", "DK_ANT_X", "DK_Y0", "DK_Y1", "DK_TOP_Y", "DK_BOT_Y"))
top = 1.6                    # the board's top face (1.6 mm board; the sockets' own models are taller, so not a max())
STRIP = 8.5 + 2.5            # the female socket, then the dev board header's plastic spacer


def box(x0, x1, y0, y1, z0, z1):
    b = trimesh.creation.box(extents=[x1 - x0, y1 - y0, z1 - z0])
    b.apply_translation([(x0 + x1) / 2, -(y0 + y1) / 2, (z0 + z1) / 2])
    return b


z_pcb = top + STRIP
ym = (DK_Y0 + DK_Y1) / 2
pcb_x0 = DK_USB_X - 57.15
kept += [box(pcb_x0, DK_USB_X, DK_Y0, DK_Y1, z_pcb, z_pcb + 1.6),                                    # dev board PCB
         box(pcb_x0 + 1.0, DK_USB_X - 1.0, DK_TOP_Y - 1.27, DK_TOP_Y + 1.27, top, z_pcb),           # sockets + spacers
         box(pcb_x0 + 1.0, DK_USB_X - 1.0, DK_BOT_Y - 1.27, DK_BOT_Y + 1.27, top, z_pcb),
         box(DK_ANT_X, DK_ANT_X + 25.5, ym - 9.0, ym + 9.0, z_pcb + 1.6, z_pcb + 4.7),               # WROOM module
         box(DK_USB_X - 7.3, DK_USB_X + 0.7, ym - 9.5, ym - 0.5, z_pcb + 1.6, z_pcb + 4.8),          # USB-C x 2
         box(DK_USB_X - 7.3, DK_USB_X + 0.7, ym + 0.5, ym + 9.5, z_pcb + 1.6, z_pcb + 4.8)]
out = trimesh.util.concatenate(kept)
assert out.bounds[0][2] >= -1e-6, out.bounds
out.export(OUT)
print(f"wrote {OUT}: {out.extents[0]:.1f} x {out.extents[1]:.1f} x {out.extents[2]:.1f} mm, flat at z = 0")
