"""Write the KiCad project file (net classes, design rules), sym-lib-table and fp-lib-table.

    python gen_project.py
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
NAME = "split-flap-controller-mini"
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
CLASSES = {"Feed": (0.4, 0.2, 0.6, 0.3), "Module": (1.0, 0.2, 0.8, 0.4), "Ground": (0.25, 0.2, 0.6, 0.3),
           "Power": (0.6, 0.2, 0.6, 0.3)}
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
# The module path (jack -> eFuse -> polyfuse -> terminal, up to ~2.2 A) is locked track and islands drawn by
# gen_board.py. These classes size what the autorouter adds: Module = the module path's own nets, Feed the buck's
# input, the small parts on 12 V and 3V3 (0.4 mm: ~0.5 A peak, and it reaches 0603 pads), Power the switch node.
ns["netclass_patterns"] = (
    [{"netclass": "Feed", "pattern": p} for p in ("+12V_IN", "+12V_BUCK", "+3V3")]
    + [{"netclass": "Module", "pattern": p} for p in ("+12V_MOD", "+12V_OUT")]
    + [{"netclass": "Ground", "pattern": "GND"}]
    + [{"netclass": "Power", "pattern": p} for p in ("/BUCK_SW",)])
json.dump(pro, open(os.path.join(PROJ, NAME + ".kicad_pro"), "w", encoding="utf-8", newline="\n"), indent=2)
open(os.path.join(PROJ, "sym-lib-table"), "w", newline="\n").write(
    '(sym_lib_table\n  (version 7)\n  (lib (name "sfmn")(type "KiCad")(uri "${KIPRJMOD}/split-flap-controller-mini.kicad_sym")(options "")'
    '(descr "Split-flap controller-mini symbols (power rails, GM3085E, TPS259474L)"))\n)\n')
open(os.path.join(PROJ, "fp-lib-table"), "w", newline="\n").write(
    '(fp_lib_table\n  (version 7)\n  (lib (name "sfmn")(type "KiCad")(uri "${KIPRJMOD}/split-flap-controller-mini.pretty")(options "")'
    '(descr "Split-flap controller-mini footprints (eFuse RPW0010A, jack, terminal)"))\n)\n')
print("wrote", NAME + ".kicad_pro", "sym-lib-table and fp-lib-table")
