# part-models — parts KiCad 10 ships no model for

`gen_board.py` (`LOCAL_3D`) points these footprints at `${KIPRJMOD}/part-models/<footprint>.step`.

| File | Part | Source | Placement |
|---|---|---|---|
| `Fuse_1812_4532Metric.step` | F1, C7500481 class 1812 polyfuse | EasyEDA STEP via `easyeda2kicad`, unchanged | origin and rotation 0 |
| `USB_C_HRO_TYPE-C-31-M-12.step` | J2, C165948 | EasyEDA STEP via `easyeda2kicad` (2026-12-19), unchanged | 180° z rotation (`LOCAL_3D`): the SMD tails then sit on the footprint's pads |

J2's shell front in the model sits ~0.8 mm behind the footprint's F.Fab outline (y +3.65): check the mouth
position against the real part at the enclosure fit check.
