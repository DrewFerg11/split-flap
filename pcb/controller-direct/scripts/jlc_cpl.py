"""JLC placement-file (CPL) conventions, used by outputs.py.

1. Rotation: JLC's 3D models are not all oriented like KiCad's footprints. Starting values carried over from the
   controller and module boards' JLC previews (same KiCad 10 libraries and packages):
     U3 GM3085E SOIC-8                                +270
     U1 TPS54202 SOT-23-6                             +270
     Q3 AO3400A SOT-23                                +180
   New on this board, first guesses by package family, all confirmed in this board's JLC preview (2026-12-17):
     U2 INA226 MSOP-10                                +270 (as SOIC-8)
     Q4/Q5 MMBT3906/3904, D6 BAT54S SOT-23            +180 (as Q3)
     Q1/Q2 AOD4185 TO-252                             +180, and centred (JLC_OFFSET). JLC's model has its leads on the
                                                           other side: at 0 they land on the tab pad (seen 2026-12-23;
                                                           the 2026-12-17 check missed it)
     RS1 2512, F5 2410, F1-F4 1812                    0   (seen lying across their lands; two identical ends, so
                                                           180 degrees changes nothing. RS1's Kelvin sense pads are
                                                           board copper in its footprint, not part of the resistor)
   ALWAYS check pin 1 / polarity / tab of every part in JLC's preview before paying, again after any re-upload.
   Through-hole parts (seen on their holes in the preview, 2026-12-23):
     J8/J9 1x22 sockets                               +270 (JLC's model lies along x at 0)
     J1 jack, J2-J5 terminals                         0   (facing outwards)
2. Position: for through-hole parts KiCad's origin is pin 1, but JLC centres its model on the CPL
   point, so THT parts report the centre of their pad pattern. KiCad's TO-252 origin is off-centre too: JLC_OFFSET is
   the JLC model's centre in KiCad footprint coordinates (mm, y down), from the pads of JLC's footprint (C400894).
"""

import math

JLC_ROT = {"U3": 270, "U1": 270, "Q3": 180, "U2": 270, "Q4": 180, "Q5": 180, "D6": 180, "Q1": 180, "Q2": 180,
           "J8": 270, "J9": 270}
JLC_OFFSET = {"Q1": (-1.89, 0), "Q2": (-1.89, 0)}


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
