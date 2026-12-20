"""JLC placement-file (CPL) conventions, used by outputs.py.

1. Rotation: JLC's 3D models are not all oriented like KiCad's footprints. Carried over from controller-direct's
   JLC preview (2026-12-17, same KiCad 10 libraries and packages):
     U5 GM3085E SOIC-8                                +270
     U2 TPS54202 SOT-23-6                             +270
     D5 BAT54S SOT-23                                 +180
   New on this board, NOT yet seen in a JLC preview (first guesses):
     U4 SRV05-4 SOT-23-6                              +270 (as U2)
     U3 ESP32-S3-WROOM-1, J2 USB-C, U1 TPS259474L (RPW), SW1 TS-1088, J1 jack, J3 terminal    0
   ALWAYS check pin 1 / polarity / orientation of every part in JLC's preview before paying, with the placements
   overlaid on the pads. Polarised parts by name: U1 pin 1 north-east, U4 pin 1 south-east (turned 180), D2 (SS14, SMA) and
   D4 (SMF5.0A, SOD-123F) cathode left, D3 (LED) cathode up (towards the module), D5 (BAT54S) as above;
   D1 (SMAJ15CA) is bidirectional.
2. Position: for through-hole parts KiCad's origin is pin 1, but JLC centres its model on the CPL
   point, so THT parts (footprint attribute through-hole: J1, J3) report the centre of their pad pattern. SMD parts
   with plated holes (U3's thermal vias, J2's shell pegs) keep their origin (outputs.py passes no THT pads for them).
"""

JLC_ROT = {"U5": 270, "U2": 270, "D5": 180, "U4": 270}


def place(ref, origin, rot, pads):
    tht = [(x, y) for x, y, t in pads if t]
    if tht:
        xs, ys = [p[0] for p in tht], [p[1] for p in tht]
        x, y = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    else:
        x, y = origin
    return x, y, (rot + JLC_ROT.get(ref, 0)) % 360
