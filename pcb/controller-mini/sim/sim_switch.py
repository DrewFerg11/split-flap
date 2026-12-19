"""controller-mini output switch (DESIGN-1 §5.3) in ngspice: plug-in, enable ramp, turn-off, replug, short at enable.

    "C:/Program Files/KiCad/10.0/bin/python.exe" sim_switch.py

Q2 AO3401A (VDMOS fitted to the datasheet: Vth -0.9 V, ~60 mOhm at -4.5 V, Ciss 645 p, Coss 80 p, Crss 55 p),
Q3 AO3400A, the fast turn-off stage (Q5 MMBT3904, Q4 MMBT3906, R23-R26) as on controller-direct.
The adapter is 12 V behind 50 mOhm + 2 uH, current-limited at ILIM (GST36B12: 110-150 % of 3 A).
The modules are CMOD (12 x 100 uF) with an idle load that draws ~0.18 A at 12 V.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ngs

MODELS = """
.model AO3401A VDMOS pchan Vto=-0.9 Kp=8 Rd=0.02 Rs=0.005 lambda=0.01 Cgs=590p Cgdmax=200p Cgdmin=55p Cjo=80p Is=1e-12 Rb=0.02
.model AO3400A VDMOS Vto=1.2 Kp=20 Rd=0.01 Rs=0.005 Cgs=500p Cgdmax=150p Cgdmin=40p Cjo=70p
.model Q3904 NPN(Is=6.734f Xti=3 Eg=1.11 Vaf=74.03 Bf=416.4 Ne=1.259 Ise=6.734f Ikf=66.78m Xtb=1.5 Br=.7371 Nc=2 Rc=1 Cjc=3.638p Mjc=.3085 Vjc=.75 Fc=.5 Cje=4.493p Mje=.2593 Vje=.75 Tr=239.5n Tf=301.2p Itf=.4 Vtf=4 Xtf=2 Rb=10)
.model Q3906 PNP(Is=1.41f Xti=3 Eg=1.11 Vaf=18.7 Bf=180.7 Ne=1.5 Ikf=80m Xtb=1.5 Br=4.977 Nc=2 Rc=2.5 Cjc=9.728p Mjc=.5776 Vjc=.75 Fc=.5 Cje=8.063p Mje=.3677 Vje=.75 Tr=33.42n Tf=179.3p Itf=.4 Vtf=4 Xtf=6 Rb=10)
.model AO4407A VDMOS pchan Vto=-1.8 Kp=43 Rd=0.004 Rs=0.002 lambda=0.01 Cgs=1750p Cgdmax=900p Cgdmin=300p Cjo=330p Is=1e-12 Rb=0.01
.model DZ10 D(Is=1e-12 BV=10 IBV=5m Rs=2)
.model DIDEAL D(Is=1e-14 N=0.05)
"""


def netlist(q2="AO4407A", vin=12.0, cm="100n", cgs="1u", r11="330k", r12="330k", cmod="1.2m", rload=67,
            t_plug=0.0, t_en=0.3, t_dis=None, mod0=0.0, ilim=4.5, tstop=0.6, short=False, en_amp=3.15):
    dis = f"{t_dis}" if t_dis is not None else "100"
    load = "Rshort out 0 0.05" if short else f"Rld out 0 {rload}"
    return f"""mini switch
* adapter: current source ILIM clamped to VIN by an ideal diode to a stiff source (limits at ILIM, else VIN)
Vset vset 0 PWL(0 0 {t_plug} 0 {t_plug + 20e-6} {vin})
Iadp 0 adp PWL(0 0 {t_plug} 0 {t_plug + 20e-6} {ilim})
Dclamp adp vset DIDEAL
Radp adp a1 0.05
Ladp a1 vin 2u
Cin1 vin 0 10u
Cin2 vin 0 10u
* Q2 module switch: source = +12V, drain = +12V_MOD (through a 0 V current probe)
M2 dq g vin vin {q2}
Vprb dq mod 0
Cgs g vin {cgs}
Cm g mod {cm}
R11 g vin {r11}
R12 g x {r12}
Dz g vin DZ10
* Q3 driver: enable node from GPIO2 through 4.7 k, 100 k pull-down
Ven gp 0 PWL(0 0 {t_en} 0 {t_en + 1e-6} {en_amp} {dis} {en_amp} {float(dis) + 1e-6} 0)
Ren gp en 4.7k
R13 en 0 100k
M3 x en 0 0 AO3400A
* fast turn-off stage (controller-direct §5.4)
R23 x vin 51k
R24 x 0 10k
R26 x b5 51k
Q5 c5 b5 0 Q3904
R25 c5 vin 51k
Q4 g c5 vin Q3906
* +12V_MOD: local 10 uF, 2.2 k discharge, polyfuse, the modules
C10 mod 0 10u
Rdis mod 0 2.2k
Rptc mod out 0.03
Cmod out 0 {cmod} IC={mod0}
{load}
{MODELS}
.ic v(out)={mod0} v(mod)={mod0}
.tran 2u {tstop} uic
.end
"""


def series(r, name):
    return r[name]


def at(sig, t):
    for tt, v in sig:
        if tt >= t:
            return v
    return sig[-1][1]


def cross(sig, level, after=0.0, rising=True):
    prev = None
    for t, v in sig:
        if t < after:
            prev = (t, v); continue
        if prev and ((rising and prev[1] < level <= v) or (not rising and prev[1] > level >= v)):
            return t
        prev = (t, v)
    return None


VEC = ["v(vin)", "v(mod)", "v(out)", "v(g)", "i(vprb)", "v(x)"]


def power(r):
    """(t, Vds*Id) for Q2; i(vprb) flows dq -> mod, i.e. Q2's forward current."""
    return [(t, (vi - vm) * i) for (t, vi), (_, vm), (_, i) in zip(r["v(vin)"], r["v(mod)"], r["i(vprb)"])]


def energy(p, t0, t1):
    e = 0.0
    for (ta, pa), (tb, pb) in zip(p, p[1:]):
        if ta >= t0 and tb <= t1:
            e += (pa + pb) / 2 * (tb - ta)
    return e


def report(label, **kw):
    r = ngs.run(netlist(**kw), VEC)
    return r


def main():
    out = []
    P = lambda s: (print(s), out.append(s))
    # A: plug-in at 13.2 V, enable held low (ESP in reset), rows discharged, +20 % Miller cap
    for cm in ("100n", "120n"):
        r = ngs.run(netlist(vin=13.2, cm=cm, t_plug=0.01, t_en=10, tstop=0.15), VEC)
        vgs = min(g - vi for (_, g), (_, vi) in zip(r["v(g)"], r["v(vin)"]))
        P(f"A plug-in 13.2 V, Cm {cm}, EN low: max +12V_MOD {max(v for _, v in r['v(mod)']):.3f} V, "
          f"min Vgs {vgs:.2f} V, peak Q2 current {max(i for _, i in r['i(vprb)']) * 1e3:.1f} mA")
    # B: enable ramp into 12 modules, nominal and corner
    for vin, cmod, lab in ((12.0, "1.2m", "nominal"), (13.2, "1.44m", "13.2 V, +20 % C")):
        r = ngs.run(netlist(vin=vin, cmod=cmod, t_en=0.3, tstop=0.9), VEC)
        mod = r["v(mod)"]
        t10 = cross(mod, 0.1 * vin, 0.3); t90 = cross(mod, 0.9 * vin, 0.3)
        p = power(r)
        pk = max((v, t) for t, v in p if t > 0.3)
        e = energy(p, 0.3, 0.9)
        vgs_end = at(r["v(g)"], 0.89) - at(r["v(vin)"], 0.89)
        P(f"B enable ramp {lab}: delay to 10 % {((t10 or 0) - 0.3) * 1e3:.0f} ms, 10-90 % {((t90 or 0) - (t10 or 0)) * 1e3:.0f} ms, "
          f"peak Q2 power {pk[0]:.2f} W at +{(pk[1] - 0.3) * 1e3:.0f} ms, energy {e * 1e3:.0f} mJ, "
          f"peak current {max(i for t, i in r['i(vprb)'] if t > 0.3):.2f} A, final Vgs {vgs_end:.2f} V")
        # power profile in 5 ms buckets for the SOA comparison
        buckets = []
        for k in range(0, 30):
            ta, tb = 0.3 + k * 0.005, 0.3 + (k + 1) * 0.005
            vals = [v for t, v in p if ta <= t < tb]
            if vals:
                buckets.append(max(vals))
        P("   peak power per 5 ms after enable: " + " ".join(f"{b:.1f}" for b in buckets[:24]))
    # D: turn-off with the rows on at ~1.07 A (full duty) and at 2.2 A
    for rl, lab in ((11.2, "1.07 A"), (5.45, "2.2 A")):
        r = ngs.run(netlist(rload=rl, t_en=0.05, t_dis=0.6, tstop=0.7), VEC)
        i = r["i(vprb)"]
        t_off = cross(i, 0.01, 0.6, rising=False)
        p = power(r)
        e = energy(p, 0.6, 0.7)
        pk = max(v for t, v in p if t > 0.6)
        P(f"D turn-off at {lab}: Q2 current < 10 mA after {((t_off or 0.7) - 0.6) * 1e3:.2f} ms, "
          f"peak power {pk:.1f} W, energy {e * 1e3:.2f} mJ")
    # E: replug with the rows charged to 10 V, enable low
    r = ngs.run(netlist(t_plug=0.01, t_en=10, mod0=10.0, tstop=0.2), VEC)
    fwd = max(i for t, i in r["i(vprb)"] if t > 0.011)
    P(f"E replug, rows at 10 V, EN low: max Q2 forward current {fwd * 1e3:.2f} mA, +12V_MOD at 0.2 s "
      f"{at(r['v(mod)'], 0.199):.2f} V (decays only)")
    # F: enable into a short at the terminal, adapter limited at 4.5 A; firmware off at +20 ms
    r = ngs.run(netlist(short=True, t_en=0.05, t_dis=0.07, tstop=0.12), VEC)
    p = power(r)
    pk = max((v, t) for t, v in p if t > 0.05)
    e = energy(p, 0.05, 0.12)
    P(f"F enable into a short, firmware off after 20 ms: peak Q2 power {pk[0]:.1f} W at +{(pk[1] - 0.05) * 1e3:.1f} ms, "
      f"energy {e * 1e3:.0f} mJ, peak current {max(i for t, i in r['i(vprb)']):.2f} A, "
      f"min VIN {min(v for t, v in r['v(vin)'] if t > 0.05):.2f} V")
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sim_switch-results.txt"), "w").write("\n".join(out) + "\n")


if __name__ == "__main__":
    main()
