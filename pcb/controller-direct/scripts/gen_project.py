"""Write the KiCad project file (net classes, design rules), sym-lib-table and fp-lib-table.

    python gen_project.py
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
NAME = "split-flap-controller-direct"
TEMPLATE = os.path.join(HERE, "project-template.kicad_pro")   # KiCad defaults; this script sets the rest

pro = json.load(open(TEMPLATE, encoding="utf-8"))
pro["meta"]["filename"] = NAME + ".kicad_pro"
pro["schematic"]["top_level_sheets"] = [{"filename": NAME + ".kicad_sch", "name": NAME,
                                         "uuid": "00000000-0000-0000-0000-000000000000"}]
for k in ("sheets", "boards"):
    if k in pro:
        pro[k] = []
ns = pro["net_settings"]
# net classes: name -> (track, clearance, via_dia, via_drill)
CLASSES = {"Feed": (0.4, 0.2, 0.6, 0.3), "Module": (0.6, 0.25, 0.8, 0.4), "Row": (0.6, 0.25, 0.8, 0.4),
           "Ground": (0.4, 0.2, 0.6, 0.3), "Power": (0.6, 0.2, 0.6, 0.3)}
base = dict(ns["classes"][0])
base.update(track_width=0.25, clearance=0.2, via_diameter=0.6, via_drill=0.3)
ns["classes"] = [base] + [dict(base, name=n, track_width=t, clearance=c, via_diameter=vd, via_drill=vr, priority=i)
                          for i, (n, (t, c, vd, vr)) in enumerate(CLASSES.items())]
ds = pro["board"].setdefault("design_settings", {})
ds.setdefault("rules", {}).update({          # JLC 2-layer standard capabilities, with margin
    "min_clearance": 0.15, "min_track_width": 0.15, "min_connection": 0.15,
    "min_via_diameter": 0.5, "min_via_annular_width": 0.1, "min_through_hole_diameter": 0.3,
    "min_hole_to_hole": 0.25, "min_hole_clearance": 0.25, "min_copper_edge_clearance": 0.3,
    "min_silk_clearance": 0.0, "min_text_height": 0.8, "min_text_thickness": 0.12,
    "allow_blind_buried_vias": False, "allow_microvias": False})
ds["track_widths"] = [0.0, 0.25, 0.4, 0.6, 1.0, 1.5]
ds["via_dimensions"] = [{"diameter": 0.0, "drill": 0.0}, {"diameter": 0.6, "drill": 0.3}, {"diameter": 0.8, "drill": 0.4}]
# The high-current paths (jack -> F5 -> Q1 -> shunt -> Q2 -> fuses -> terminals, up to ~5 A) are locked tracks and
# copper islands drawn by gen_board.py (3.5 mm trunks). These classes size what the autorouter adds to those nets: Feed reaches the
# buck's SOT-23-6 VIN pin and the small parts on +12V, and +5V (it passes between the dev board's header pins,
# where only 0.4 mm fits); Module/Row the LED, caps and test pads.
ns["netclass_patterns"] = (
    [{"netclass": "Feed", "pattern": p} for p in ("+12V_JACK", "+12V_IN", "+12V_PROT", "+12V", "+5V")]
    + [{"netclass": "Module", "pattern": "+12V_MOD"}]
    + [{"netclass": "Row", "pattern": f"/ROW{i}_12V"} for i in range(1, 5)]
    + [{"netclass": "Ground", "pattern": "GND"}]
    + [{"netclass": "Power", "pattern": p} for p in ("+5V_BUCK", "/BUCK_SW")])
json.dump(pro, open(os.path.join(PROJ, NAME + ".kicad_pro"), "w", encoding="utf-8", newline="\n"), indent=2)
open(os.path.join(PROJ, "sym-lib-table"), "w", newline="\n").write(
    '(sym_lib_table\n  (version 7)\n  (lib (name "sfcm")(type "KiCad")(uri "${KIPRJMOD}/split-flap-controller-direct.kicad_sym")(options "")'
    '(descr "Split-flap controller-direct symbols (power rails, GM3085E, AOD4185)"))\n)\n')
open(os.path.join(PROJ, "fp-lib-table"), "w", newline="\n").write(
    '(fp_lib_table\n  (version 7)\n  (lib (name "sfcm")(type "KiCad")(uri "${KIPRJMOD}/split-flap-controller-direct.pretty")(options "")'
    '(descr "Split-flap controller-direct footprints (Kelvin shunt, M3 hole)"))\n)\n')
print("wrote", NAME + ".kicad_pro", "sym-lib-table and fp-lib-table")
