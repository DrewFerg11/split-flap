"""Write the project footprint library split-flap-controller-mini.pretty.

    python gen_footprints.py

Texas_RPW0010A: the TPS25947 eFuse's VQFN-HR 2 x 2 mm, 0.45 mm pitch, from TI's land pattern (SLVSFC9C, RPW0010A
example board layout): IN and OUT are 0.3 x 2.4 mm bars, the corner pins L-shaped.
BarrelJack_DC-005-5A, TerminalBlock_DB125-2.54-5P: as on controller-direct.
"""
import os, re, uuid

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.path.join(os.path.dirname(HERE), "split-flap-controller-mini.pretty")
STOCK = r"C:/Program Files/KiCad/10.0/share/kicad/footprints"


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


def f(v):
    return f"{v:.4f}".rstrip("0").rstrip(".")


def rpw0010a():
    """TI RPW0010A (VQFN-HR-10, 2 x 2 mm). Top view, pin 1 top left, y down. Land pattern (mm):
    pins 2/3 and 8/9: 0.6 x 0.25 at x = -/+0.9, y = -/+0.225; IN (5) / OUT (6): 0.3 x 2.4 bars at x = -/+0.25;
    corner pins 1/4/7/10: a 0.6 x 0.3 foot at y = -/+0.7 (x 0.6-1.2 from the centre) plus a 0.25 wide leg along
    x 0.6-0.85 out to y -/+1.2. Pad-to-pad gaps 0.2 mm.
    Mask openings 1:1 with the copper (the board's 0 mm expansion; TI's NSMD window is 0 to +0.05): 0.20 mm dams
    over the 0.20 mm gaps, still 0.10 mm (JLC's 1 oz minimum pad spacing) if CAM adds 0.05 mm a side. An IN-OUT
    bridge would bypass the eFuse. Paste inside every opening: 82 % on the IN/OUT bars (TI's stencil example),
    93 % on the other pads (area; the L-shaped corner pads take -0.025 because KiCad scales a custom pad's ratio by
    its 0.3 mm anchor, so -0.018 there gives 95 %)."""
    name = "Texas_RPW0010A_VQFN-HR-10_2x2mm_P0.45mm"
    out = (f'(footprint "{name}"\n\t(version 20260206)\n\t(generator "gen_footprints.py")\n\t(generator_version "10.0")'
           f'\n\t(layer "F.Cu")\n\t(descr "TI RPW0010A VQFN-HR 2x2 mm, 0.45 mm pitch (TPS25947), TI example land pattern")'
           f'\n\t(tags "VQFN-HR RPW0010A TPS25947")\n')
    out += text("Reference", "REF**", 0, -2.0, "F.SilkS")
    out += text("Value", name, 0, 2.0, "F.Fab", size=0.5)
    out += '\t(zone_connect 2)\n\t(attr smd)\n'          # solid: 0.25 mm pins, no room for spokes
    out += rect(-1.0, -1.0, 1.0, 1.0, "F.Fab", 0.1)
    out += line(-1.0, -0.6, -0.6, -1.0, "F.Fab", 0.1)
    out += rect(-1.45, -1.45, 1.45, 1.45, "F.CrtYd", 0.05)
    # silk: corner ticks outside the pads, a pin-1 dot
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        out += line(sx * 1.32, sy * 1.32, sx * 1.32, sy * 1.05, "F.SilkS", 0.15) if sx < 0 or sy > 0 else ""
    out += (f'\t(fp_circle\n\t\t(center -1.35 -1.35)\n\t\t(end -1.27 -1.35)\n\t\t(stroke\n\t\t\t(width 0.15)\n\t\t\t(type solid)'
            f'\n\t\t)\n\t\t(fill yes)\n\t\t(layer "F.SilkS")\n\t\t(uuid "{u()}")\n\t)\n')

    def rpad(num, cx, cy, sx, sy, paste=None):
        pr = f'\n\t\t(solder_paste_margin_ratio {paste})' if paste else ''
        return (f'\t(pad "{num}" smd roundrect\n\t\t(at {f(cx)} {f(cy)})\n\t\t(size {f(sx)} {f(sy)})'
                f'\n\t\t(layers "F.Cu" "F.Mask" "F.Paste")\n\t\t(roundrect_rratio 0.2){pr}\n\t\t(uuid "{u()}")\n\t)\n')

    def lpad(num, sx, sy):
        """Corner pin: anchor = the 0.6 x 0.3 foot; a primitive adds the 0.25 leg to the package edge.
        sx, sy = -1/+1 for the corner."""
        fx, fy = sx * 0.9, sy * 0.7                       # foot centre
        # leg in pad-local coordinates (relative to the foot centre): x 0.6..0.85 from the package centre, y to 1.2
        lx0, lx1 = sx * 0.6 - fx, sx * 0.85 - fx
        ly0, ly1 = sy * 0.55 - fy, sy * 1.2 - fy
        return (f'\t(pad "{num}" smd custom\n\t\t(at {f(fx)} {f(fy)})\n\t\t(size 0.3 0.3)'
                f'\n\t\t(layers "F.Cu" "F.Mask" "F.Paste")\n\t\t(solder_paste_margin_ratio -0.037)\n\t\t(options\n\t\t\t(clearance outline)\n\t\t\t(anchor rect)\n\t\t)'
                f'\n\t\t(primitives\n\t\t\t(gr_rect\n\t\t\t\t(start {f(-0.3)} {f(-0.15)})\n\t\t\t\t(end {f(0.3)} {f(0.15)})'
                f'\n\t\t\t\t(width 0)\n\t\t\t\t(fill yes)\n\t\t\t)'
                f'\n\t\t\t(gr_rect\n\t\t\t\t(start {f(min(lx0, lx1))} {f(min(ly0, ly1))})\n\t\t\t\t(end {f(max(lx0, lx1))} {f(max(ly0, ly1))})'
                f'\n\t\t\t\t(width 0)\n\t\t\t\t(fill yes)\n\t\t\t)\n\t\t)\n\t\t(uuid "{u()}")\n\t)\n')

    out += lpad("1", -1, -1)
    out += rpad("2", -0.9, -0.225, 0.6, 0.25, -0.018)
    out += rpad("3", -0.9, 0.225, 0.6, 0.25, -0.018)
    out += lpad("4", -1, 1)
    out += rpad("5", -0.25, 0, 0.3, 2.4, -0.047)        # 0.906 linear each way = 82 % area
    out += rpad("6", 0.25, 0, 0.3, 2.4, -0.047)
    out += lpad("7", 1, 1)
    out += rpad("8", 0.9, 0.225, 0.6, 0.25, -0.018)
    out += rpad("9", 0.9, -0.225, 0.6, 0.25, -0.018)
    out += lpad("10", 1, -1)
    return name, out + ")\n"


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
    if drop_poly:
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
        drop=lambda x0, y0, x1, y1: min(x0, x1) < -13.0 or max(x0, x1) > 0.85)     # thermal spokes (hole fill)


def terminal():
    """DORABO DB125-2.54-5P (C918123) on the Phoenix MPT 2.54 pattern, holes 1.20 per its drawing (MPT: 1.1)."""
    return stock_copy("TerminalBlock_Phoenix", "TerminalBlock_Phoenix_MPT-0,5-5-2.54_1x05_P2.54mm_Horizontal",
                      "TerminalBlock_DB125-2.54-5P", [("(drill 1.1)", "(drill 1.2)")],
                      drop_poly="(xy 0.44 3.83)")             # thermal spokes on the ground pin (hole fill)


def wroom():
    """ESP32-S3-WROOM-1 with the exposed pad's thermal vias drilled 0.3 mm (KiCad's: 0.2, under the board's 0.3 rule)
    and the silk over the antenna end and the pin-1 triangle dropped (they hang past the board edge)."""
    return stock_copy("RF_Module", "ESP32-S3-WROOM-1", "ESP32-S3-WROOM-1_Via0.3", [("(drill 0.2)", "(drill 0.3)")],
                      drop=lambda x0, y0, x1, y1: min(y0, y1) < -6.5, drop_poly="(xy -9.2 -6.025)")


def d_sma_edge():
    """SMA for D2, which sits 0.15 mm from the bottom edge: the outline's bottom line dropped and the cathode bar
    shortened to stay on the board (the bar still marks the polarity)."""
    return stock_copy("Diode_SMD", "D_SMA", "D_SMA_Edge", [("(start -3.51 -1.65)\n\t\t(end -3.51 1.65)",
                                                          "(start -3.51 -1.65)\n\t\t(end -3.51 1.4)")],
                      drop=lambda x0, y0, x1, y1: min(y0, y1) > 1.6)


def usbc():
    """HRO TYPE-C-31-M-12 with the silk past the mouth (beyond the board edge) dropped, and the two front shell
    slots at HRO's recommended 0.6 x 1.4 mm (KiCad's stock footprint has 0.6 x 1.2; the rear pair matches)."""
    return stock_copy("Connector_USB", "USB_C_Receptacle_HRO_TYPE-C-31-M-12", "USB_C_HRO_TYPE-C-31-M-12",
                      [("(size 1 1.6)", "(size 1 1.8)"), ("(drill oval 0.6 1.2)", "(drill oval 0.6 1.4)")],
                      drop=lambda x0, y0, x1, y1: max(y0, y1) > 3.7)


if __name__ == "__main__":
    os.makedirs(LIB, exist_ok=True)
    for name, body in (rpw0010a(), jack(), terminal(), wroom(), usbc()):
        open(os.path.join(LIB, name + ".kicad_mod"), "w", encoding="utf-8", newline="\n").write(body)
        print("wrote", name)
