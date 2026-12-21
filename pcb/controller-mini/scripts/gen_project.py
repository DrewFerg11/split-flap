"""Write the KiCad project file (net classes, design rules), sym-lib-table and fp-lib-table.

    python gen_project.py
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from netclasses import CLASSES, PATTERNS  # noqa: E402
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
# net classes (netclasses.py): name -> (track, clearance, via_dia, via_drill)
base = dict(ns["classes"][0])
base.update(track_width=0.25, clearance=0.2, via_diameter=0.6, via_drill=0.3)
ns["classes"] = [base] + [dict(base, name=n, track_width=t, clearance=c, via_diameter=vd, via_drill=vr, priority=i)
                          for i, (n, (t, c, vd, vr)) in enumerate(CLASSES.items())]
ds = pro["board"].setdefault("design_settings", {})
ds.setdefault("rules", {}).update({          # JLC 4-layer standard capabilities, with margin
    "min_clearance": 0.15, "min_track_width": 0.15, "min_connection": 0.15,
    "min_via_diameter": 0.5, "min_via_annular_width": 0.1, "min_through_hole_diameter": 0.3,
    "min_hole_to_hole": 0.25, "min_hole_clearance": 0.25, "min_copper_edge_clearance": 0.3,
    "min_silk_clearance": 0.0, "min_text_height": 0.8, "min_text_thickness": 0.12,
    "allow_blind_buried_vias": False, "allow_microvias": False})
ds["track_widths"] = [0.0, 0.25, 0.4, 0.6, 1.0, 1.5]
ds["via_dimensions"] = [{"diameter": 0.0, "drill": 0.0}, {"diameter": 0.6, "drill": 0.3}, {"diameter": 0.8, "drill": 0.4}]
# net -> class (netclasses.py, shared with widths.py so the audit can't drift from the project file)
ns["netclass_patterns"] = [{"netclass": cls, "pattern": net} for net, cls in PATTERNS.items()]
json.dump(pro, open(os.path.join(PROJ, NAME + ".kicad_pro"), "w", encoding="utf-8", newline="\n"), indent=2)
open(os.path.join(PROJ, "sym-lib-table"), "w", newline="\n").write(
    '(sym_lib_table\n  (version 7)\n  (lib (name "sfmn")(type "KiCad")(uri "${KIPRJMOD}/split-flap-controller-mini.kicad_sym")(options "")'
    '(descr "Split-flap controller-mini symbols (power rails, GM3085E, TPS259474L)"))\n)\n')
open(os.path.join(PROJ, "fp-lib-table"), "w", newline="\n").write(
    '(fp_lib_table\n  (version 7)\n  (lib (name "sfmn")(type "KiCad")(uri "${KIPRJMOD}/split-flap-controller-mini.pretty")(options "")'
    '(descr "Split-flap controller-mini footprints (eFuse RPW0010A, jack, terminal)"))\n)\n')
print("wrote", NAME + ".kicad_pro", "sym-lib-table and fp-lib-table")
