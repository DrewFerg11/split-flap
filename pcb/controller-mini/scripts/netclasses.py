"""The net classes, in one place: gen_project.py writes them into the project file (so Freerouting and KiCad's
router use them) and widths.py audits the routed board against them. Edit here, nowhere else.

CLASSES: name -> (track width, clearance, via diameter, via drill), mm.
PATTERNS: net name -> class. The module path (jack -> eFuse -> polyfuse -> terminal, up to ~2.2 A) is locked track
and islands drawn by gen_board.py; these classes size what the autorouter adds: Module = the module path's own
nets, Feed the buck's input, the small parts on 12 V and 3V3 (0.4 mm: ~0.5 A peak, and it reaches 0603 pads),
Power the switch node, Ground the GND links (its conductor is the In1 plane and the pours).
"""
CLASSES = {"Feed": (0.4, 0.2, 0.6, 0.3), "Module": (1.0, 0.2, 0.8, 0.4), "Ground": (0.25, 0.2, 0.6, 0.3),
           "Power": (0.6, 0.2, 0.6, 0.3)}
PATTERNS = {"+12V_IN": "Feed", "+12V_BUCK": "Feed", "+3V3": "Feed",
            "+12V_MOD": "Module", "+12V_OUT": "Module",
            "GND": "Ground",
            "/BUCK_SW": "Power"}


def track_min():
    """Net -> its class's track width (what widths.py treats as the minimum; KiCad's DRC only checks the board's
    min_track_width, a net class width is the router's default, not a DRC limit)."""
    return {net: CLASSES[cls][0] for net, cls in PATTERNS.items()}
