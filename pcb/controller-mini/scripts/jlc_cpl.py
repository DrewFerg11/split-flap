"""JLC placement-file (CPL) conventions, used by outputs.py.

1. Rotation: JLC's 3D models are not all oriented like KiCad's footprints. Carried over from controller-direct's
   JLC preview (2026-12-17, same KiCad 10 libraries and packages):
     U5 GM3085E SOIC-8                                +270
     U2 TPS54202 SOT-23-6                             +270
     D5 BAT54S SOT-23                                 +180
   New on this board, checked in its own JLC preview (2026-12-23):
     U4 SRV05-4 SOT-23-6                              +270 (as U2)
     U3 ESP32-S3-WROOM-1, J2 USB-C, U1 TPS259474L (RPW), SW1/SW2 TS-1088, J1 jack, J3 terminal    0
   ALWAYS check pin 1 / polarity / orientation of every part in JLC's preview before paying, with the placements
   overlaid on the pads. Polarised parts by name: U1 pin 1 north-east, U4 pin 1 south-east (turned 180), D2 (SS14, SMA) and
   D4 (SMF5.0A, SOD-123F) cathode left, D3 (LED) cathode up (towards the module), D5 (BAT54S) as above;
   D1 (SMAJ15CA) is bidirectional.
2. Position: JLC centres its model on the CPL point. KiCad's origin is somewhere else on some parts:
     through-hole parts (J1, J3): origin is pin 1, so they report the centre of their pad pattern;
     U3, J2 (SMD, off-centre origin): JLC_OFFSET, the JLC model's centre in KiCad footprint coordinates (mm, y down),
     from the pad positions of JLC's own footprints (C2913202, C165948). In the first preview (2026-12-23), without
     it, U3 sat 3.6 mm and J2 1.4 mm off their pads.
"""

import math

JLC_ROT = {"U5": 270, "U2": 270, "D5": 180, "U4": 270}
JLC_OFFSET = {"U3": (0, 3.62), "J2": (0, -1.41)}


def place(ref, origin, rot, pads):
    # origin, pads and the result are KiCad board coordinates (mm, y DOWN); outputs.py negates y for the CPL file.
    tht = [(x, y) for x, y, t in pads if t]
    if tht:
        xs, ys = [p[0] for p in tht], [p[1] for p in tht]
        x, y = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    else:
        dx, dy = JLC_OFFSET.get(ref, (0, 0))
        a = math.radians(rot)
        x, y = origin[0] + dx * math.cos(a) + dy * math.sin(a), origin[1] - dx * math.sin(a) + dy * math.cos(a)
    return x, y, (rot + JLC_ROT.get(ref, 0)) % 360
