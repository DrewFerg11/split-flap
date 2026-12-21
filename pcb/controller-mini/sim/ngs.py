"""Minimal driver for KiCad's bundled ngspice shared library (ctypes): load a netlist, run, dump vectors."""
import ctypes, os, tempfile

KICAD_BIN = r"C:\Program Files\KiCad\10.0\bin"
os.add_dll_directory(KICAD_BIN)
_lib = ctypes.CDLL(os.path.join(KICAD_BIN, "ngspice.dll"))
_out = []
PRINTF = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_void_p)
STAT = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_void_p)
EXIT = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_int, ctypes.c_bool, ctypes.c_bool, ctypes.c_int, ctypes.c_void_p)
_p = PRINTF(lambda s, i, u: (_out.append(s.decode(errors="replace")), 0)[1])
_s = STAT(lambda s, i, u: 0)
_e = EXIT(lambda *a: 0)
_lib.ngSpice_Init(_p, _s, _e, None, None, None, None)


def cmd(c):
    _lib.ngSpice_Command(c.encode())


def run(netlist, vecs):
    """Run a transient netlist; return {vec: [(t, v), ...]}."""
    _out.clear()
    lines = [l for l in netlist.strip().splitlines()]
    arr = (ctypes.c_char_p * (len(lines) + 1))(*[l.encode() for l in lines], None)
    _lib.ngSpice_Circ(arr)
    cmd("run")
    path = os.path.join(tempfile.gettempdir(), "ngs_out.txt").replace("\\", "/")
    if os.path.exists(path):
        os.remove(path)
    cmd("set wr_singlescale")
    cmd("wrdata " + path + " " + " ".join(vecs))
    cmd("remcirc")
    if not os.path.exists(path):
        raise RuntimeError("ngspice produced no data: " + log()[-1500:])
    res = {v: [] for v in vecs}
    with open(path) as f:
        for line in f:
            p = line.split()
            if not p:
                continue
            t = float(p[0])
            for v, x in zip(vecs, p[1:]):
                res[v].append((t, float(x)))
    return res


def log():
    return "".join(l + "\n" for l in _out)
