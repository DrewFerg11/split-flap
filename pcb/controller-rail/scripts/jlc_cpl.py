"""JLC placement-file (CPL) conventions, used by outputs.py.

1. Rotation: JLC's 3D models are not all oriented like KiCad's footprints. Corrections carried over
   from the module board's JLC previews (same KiCad 10 libraries, same packages and parts):
     U3 GM3085E SOIC-8   +270
     Q1 AO3401A SOT-23   +180
   From this board's first JLC preview (2026-11-23, Drew's screenshots):
     J2, J3 1x22 sockets   model lay vertical across the board, must run along x     +90
     J5 was an R/A socket (+270); now a vertical socket like J2/J3: +90 until its preview is checked
   From the second preview (2026-11-30):
     J7 2x7 header         model ran vertical, pads run along x                          +270
     U1 SOT-23-6, U5 MSOP-10  model leads top/bottom, pads left/right, pin 1 90 off     +270
     U4 SC-70-5            model has 3 leads right/2 left, pads 3 left/2 right          +180
     D3 SM712, Q2 SOT-23  model 1 lead left/2 right, pads 2 left/1 right, pin 1 off   +180
     J9 1x2 header         same as J7: model vertical, pads run along x                  +270
     J1 terminal           wire entry must face the top edge (J4/J6 already do; checked in 3D)  +180
   Checked OK 2026-11-30: every part. Count the leads per side (middle ones hide under the label).
   ALWAYS check pin 1 / polarity of every part in JLC's preview after uploading.
2. Position: for through-hole parts KiCad's origin is pin 1, but JLC centres its model on the CPL
   point, so THT parts report the centre of their pad pattern.
"""

JLC_ROT = {"U3": 270, "Q1": 180, "J2": 90, "J3": 90, "J5": 90, "J7": 270, "U1": 270, "U5": 270, "D3": 180, "Q2": 180, "U4": 180, "J9": 270, "J1": 180}


def place(ref, origin, rot, pads):
    tht = [(x, y) for x, y, t in pads if t]
    if tht:
        xs, ys = [p[0] for p in tht], [p[1] for p in tht]
        x, y = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    else:
        x, y = origin
    return x, y, (rot + JLC_ROT.get(ref, 0)) % 360
