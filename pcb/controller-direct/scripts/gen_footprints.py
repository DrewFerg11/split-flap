"""Write the project footprint library split-flap-controller-direct.pretty.

    python gen_footprints.py

R_2512_Kelvin: the 2 mOhm current shunt with Kelvin sense pads (net ties).
MountingHole_M3_Head5.5: M3 hole whose courtyard is the screw head.
"""
import os, re, uuid

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.path.join(os.path.dirname(HERE), "split-flap-controller-direct.pretty")


def u():
    return str(uuid.uuid4())


def line(x1, y1, x2, y2, layer, w):
    return (f'\t(fp_line\n\t\t(start {x1} {y1})\n\t\t(end {x2} {y2})\n\t\t(stroke\n\t\t\t(width {w})\n\t\t\t(type solid)\n\t\t)'
            f'\n\t\t(layer "{layer}")\n\t\t(uuid "{u()}")\n\t)\n')


def rect(x1, y1, x2, y2, layer, w):
    return line(x1, y1, x2, y1, layer, w) + line(x2, y1, x2, y2, layer, w) + line(x2, y2, x1, y2, layer, w) + line(x1, y2, x1, y1, layer, w)


def text(kind, value, x, y, layer, hide=False, size=1.0):
    h = "\n\t\t(hide yes)" if hide else ""
    return (f'\t(property "{kind}" "{value}"\n\t\t(at {x} {y} 0)\n\t\t(layer "{layer}"){h}\n\t\t(uuid "{u()}")'
            f'\n\t\t(effects\n\t\t\t(font\n\t\t\t\t(size {size} {size})\n\t\t\t\t(thickness 0.15)\n\t\t\t)\n\t\t)\n\t)\n')


def kelvin_2512():
    """2512 current shunt with Kelvin taps, on TA-I's land pattern for the 1-3 mOhm RLM25 (RLM25FEER002, drawing
    TRLM-250S149D p. 3): two 3.10 x 4.00 mm lands, 1.30 mm apart. Pads 1 and 4 are the lands (force); the sense pads 2
    (by pad 1) and 3 (by pad 4) sit in the gap, each reaching 0.05 mm into its land's inner edge (copper only, under
    the lands' mask opening). Net ties 1-2 and 4-3. Each sense track leaves its pad 0.22 mm off the centre line and
    runs out through the gap, clear of both lands (Device:R_Shunt numbering)."""
    name = "R_2512_Kelvin"
    out = (f'(footprint "{name}"\n\t(version 20260206)\n\t(generator "gen_footprints.py")\n\t(generator_version "10.0")'
           f'\n\t(layer "F.Cu")\n\t(descr "2512 current shunt, TA-I RLM25 1-3 mOhm land pattern (3.10 x 4.00, gap 1.30), '
           f'Kelvin taps at the inner edges")\n\t(tags "shunt kelvin 2512")\n\t(net_tie_pad_groups "1, 2" "4, 3")\n')
    out += text("Reference", "REF**", 0, -3.0, "F.SilkS")
    out += text("Value", name, 0, 3.0, "F.Fab")
    out += '\t(attr smd)\n'
    out += rect(-3.175, -1.6, 3.175, 1.6, "F.Fab", 0.1)
    out += rect(-3.85, -2.0, 3.85, 2.0, "F.CrtYd", 0.05)       # the lands + 0.1 along, flush across (between two DPAKs)
    for num, x in (("1", -2.2), ("4", 2.2)):
        out += (f'\t(pad "{num}" smd roundrect\n\t\t(at {x} 0)\n\t\t(size 3.1 4.0)\n\t\t(layers "F.Cu" "F.Mask" "F.Paste")'
                f'\n\t\t(roundrect_rratio 0.08)\n\t\t(uuid "{u()}")\n\t)\n')
    for num, x in (("2", -0.425), ("3", 0.425)):
        out += (f'\t(pad "{num}" smd rect\n\t\t(at {x} 0)\n\t\t(size 0.55 0.4)\n\t\t(layers "F.Cu")'
                f'\n\t\t(uuid "{u()}")\n\t)\n')
    # stand-in 3D model (KiCad's 2512 resistor: same body)
    out += ('\t(model "${KICAD10_3DMODEL_DIR}/Resistor_SMD.3dshapes/R_2512_6332Metric.step"\n\t\t(offset\n\t\t\t(xyz 0 0 0)'
            '\n\t\t)\n\t\t(scale\n\t\t\t(xyz 1 1 1)\n\t\t)\n\t\t(rotate\n\t\t\t(xyz 0 0 0)\n\t\t)\n\t)\n')
    return name, out + ")\n"


def m3_hole():
    """M3 mounting hole (3.2 mm NPTH) whose courtyard is the screw head (5.5 mm pan/cheese head) plus 0.15 mm, not
    KiCad's generic 6.9 mm keep-out: the top corner holes sit 0.6 mm from the terminal blocks' rear edge."""
    name = "MountingHole_M3_Head5.5"

    def circ(r, layer, w):
        return (f'\t(fp_circle\n\t\t(center 0 0)\n\t\t(end {r} 0)\n\t\t(stroke\n\t\t\t(width {w})\n\t\t\t(type solid)\n\t\t)'
                f'\n\t\t(fill no)\n\t\t(layer "{layer}")\n\t\t(uuid "{u()}")\n\t)\n')
    out = (f'(footprint "{name}"\n\t(version 20260206)\n\t(generator "gen_footprints.py")\n\t(generator_version "10.0")'
           f'\n\t(layer "F.Cu")\n\t(descr "M3 mounting hole, 3.2 mm NPTH, courtyard = 5.5 mm screw head + 0.15")\n\t(tags "mounting hole M3")\n')
    out += text("Reference", "REF**", 0, -3.6, "F.SilkS")
    out += text("Value", name, 0, 3.6, "F.Fab")
    out += '\t(attr exclude_from_pos_files exclude_from_bom)\n'
    out += circ(2.75, "F.Fab", 0.1) + circ(2.9, "F.CrtYd", 0.05)
    out += (f'\t(pad "" np_thru_hole circle\n\t\t(at 0 0)\n\t\t(size 3.2 3.2)\n\t\t(drill 3.2)'
            f'\n\t\t(layers "*.Cu" "*.Mask")\n\t\t(uuid "{u()}")\n\t)\n')
    return name, out + ")\n"



STOCK = r"C:/Program Files/KiCad/10.0/share/kicad/footprints"


def stock_copy(lib, name, new, edits, solid=False, drop=None, drop_poly=None):
    """A stock footprint with drawing-specific edits, saved in the project library (so DRC sees no mismatch)."""
    t = open(f"{STOCK}/{lib}.pretty/{name}.kicad_mod", encoding="utf-8").read()
    t = t.replace(f'(footprint "{name}"', f'(footprint "{new}"', 1)
    if solid:                                   # solid zone connection: no room for spokes on these pads
        t = t.replace("\t(attr", "\t(zone_connect 2)\n\t(attr", 1)
    for a, b in edits:
        assert a in t, (new, a)
        t = t.replace(a, b)

    def silk(m):
        blk = m.group(0)
        if '(layer "F.SilkS")' not in blk:
            return blk
        if drop and drop(*map(float, re.search(r"\(start ([-\d.]+) ([-\d.]+)\)\s*\(end ([-\d.]+) ([-\d.]+)\)", blk).groups())):
            return ""
        return re.sub(r"\(width 0\.1\d*\)", "(width 0.15)", blk)
    t = re.sub(r"\t\(fp_line\n.*?\n\t\)\n", silk, t, flags=re.S)       # JLC: silk lines >= 0.15 mm
    if drop_poly:                               # a silk marker past the board edge (silk.py would trim it on the board)
        t = re.sub(r"\t\(fp_poly\n.*?\n\t\)\n",
                   lambda m: "" if '(layer "F.SilkS")' in m.group(0) and drop_poly in m.group(0) else m.group(0), t, flags=re.S)
    return new, t


def jack():
    """XKB DC-005-5A-2.0 (C381116) drawing: slots 1.0 x 3.5, pins 1-2 5.9 mm apart (KiCad's pattern: 1 x 3, 6.0)."""
    return stock_copy("Connector_BarrelJack", "BarrelJack_Horizontal", "BarrelJack_DC-005-5A", [
        ("(at -6 0)", "(at -5.9 0)"),
        ("(size 3.5 3.5)\n\t\t(drill oval 1 3)", "(size 3.5 4.3)\n\t\t(drill oval 1 3.5)"),
        ("(size 3 3.5)\n\t\t(drill oval 1 3)", "(size 3 4.3)\n\t\t(drill oval 1 3.5)"),
        ("(size 3.5 3.5)\n\t\t(drill oval 3 1)", "(size 4.3 3.5)\n\t\t(drill oval 3.5 1)")],
        # the front face (it overhangs the board edge) and the back-corner marks the larger pads 1 and 3 now cover
        drop=lambda x0, y0, x1, y1: min(x0, x1) < -13.0 or max(x0, x1) > 0.85)


def terminal():
    """DORABO DB125-2.54-5P (C918123) on the Phoenix MPT 2.54 pattern, holes 1.20 per its drawing (MPT: 1.1)."""
    return stock_copy("TerminalBlock_Phoenix", "TerminalBlock_Phoenix_MPT-0,5-5-2.54_1x05_P2.54mm_Horizontal",
                      "TerminalBlock_DB125-2.54-5P", [("(drill 1.1)", "(drill 1.2)")],
                      drop_poly="(xy 0.44 3.83)")                 # pin-1 arrow: past the top edge on this board


def fuse2410():
    """Littelfuse 0451 (NANO2, 2410) on KiCad's pattern; KiCad 10 ships no model for it, so the 2512 resistor's body
    (6.3 x 3.2 against the fuse's 6.1 x 2.5) stands in for the renders and the STEP."""
    return stock_copy("Fuse", "Fuse_Littelfuse-NANO2-451_453", "Fuse_2410_NANO2-451", [
        ("Fuse.3dshapes/Fuse_Littelfuse-NANO2-451_453.step", "Resistor_SMD.3dshapes/R_2512_6332Metric.step")])


def socket22():
    """1 x 22 female socket for the dev board. Its pin-22 end sits at the back edge: the outline lines that reach past
    the edge are dropped here, as silk.py would on the board."""
    return stock_copy("Connector_PinSocket_2.54mm", "PinSocket_1x22_P2.54mm_Vertical", "PinSocket_1x22_P2.54mm_DevBoard", [],
                      drop=lambda x0, y0, x1, y1: max(y0, y1) > 54.0, solid=True)


def msop10():
    """MSOP-10 0.5 mm pitch with 0.30 mm pads (KiCad's 0.35 leave 0.15 mm between pads; the board rule is 0.2)."""
    return stock_copy("Package_SO", "MSOP-10_3x3mm_P0.5mm", "MSOP-10_3x3mm_P0.5mm_Pad0.30",
                      [("(size 1.5 0.35)", "(size 1.5 0.3)")], solid=True)


os.makedirs(LIB, exist_ok=True)
for name, body in (kelvin_2512(), m3_hole(), jack(), terminal(), msop10(), fuse2410(), socket22()):
    open(os.path.join(LIB, name + ".kicad_mod"), "w", encoding="utf-8", newline="\n").write(body)
    print("wrote", name)
