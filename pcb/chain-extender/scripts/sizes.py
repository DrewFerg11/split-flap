"""The five boards and their shared geometry. One design; only the length changes with the module size.

Board frame (the module board's, so the connectors land in the same place): mm, +x toward the trunk (J1, the
male end), +y down. x 0 / y 0 are where the module board's body corner would be.
"""
NAME = "split-flap-chain-extender"
TITLE = "Split-flap chain extender"
REV, DATE = "0.1", "2026-12-30"
SIZES = (2, 3, 4, 5, 6)                 # module sizes in units (U) of 41 mm of row width; 1U needs no extender
PITCH = 41.0

TOP, BOT = 2.58, 15.58                  # 13.0 wide: the 12.7 connector bodies plus 0.15 each side
PIN_Y = [4.0 + 2.54 * i for i in range(5)]   # pins 1..5: +12V, GND, A, B, ENUM
J2_X = 2.6                              # female end, far from the trunk
TAB_L, TAB_R = 6.43, 1.14               # board past x 0 / past x W, under the connector bodies
HOLE_X, HOLE_Y, HOLE_D = 16.0, 13.2, 2.7     # holder peg or M2.5 screw; same distance from the J2 end on every size


def width(n):
    """Module-board-equivalent body width: the extender stands in for n - 1 units of row."""
    return PITCH * (n - 1) - 9.0


def j1_x(n):
    return width(n) - 2.6


def length(n):
    return width(n) + TAB_L + TAB_R


def stem(n):
    return f"{NAME}-{n}u"
