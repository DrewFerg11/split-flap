"""Ramp stress and short-at-enable, AO3401A vs AO4407A, gate resistors 330 k / 680 k."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ngs, sim_switch as S
lines = []
def P(x): print(x); lines.append(x)
for q2 in ("AO3401A", "AO4407A"):
    for rg in ("330k", "680k"):
        for vin, cmod, lab in ((12.0, "1.2m", "12 V"), (13.2, "1.44m", "13.2 V +20 % C")):
            r = ngs.run(S.netlist(q2=q2, r11=rg, r12=rg, vin=vin, cmod=cmod, t_en=0.3, tstop=1.2), S.VEC)
            mod = r["v(mod)"]
            t10 = S.cross(mod, 0.1 * vin, 0.3); t90 = S.cross(mod, 0.9 * vin, 0.3)
            p = S.power(r)
            pk = max(v for t, v in p if t > 0.3)
            e = S.energy(p, 0.3, 1.2)
            # width of the power pulse above half its peak
            above = [t for t, v in p if t > 0.3 and v > pk / 2]
            w = (above[-1] - above[0]) * 1e3 if above else 0
            P(f"{q2} R11=R12={rg} {lab}: delay {((t10 or 0) - 0.3) * 1e3:.0f} ms, ramp {((t90 or 0) - (t10 or 0)) * 1e3:.0f} ms, "
              f"peak {pk:.2f} W, {w:.0f} ms above half-peak, energy {e * 1e3:.0f} mJ")
# short at enable: firmware turns off when VIN_SENSE sags below 10.5 V (+5 ms ADC/filter), or at the deadline
for q2 in ("AO3401A", "AO4407A"):
    r = ngs.run(S.netlist(q2=q2, r11="680k", r12="680k", short=True, t_en=0.05, t_dis=0.35, tstop=0.4), S.VEC)
    vin = r["v(vin)"]
    t_sag = S.cross(vin, 10.5, 0.05, rising=False)
    p = S.power(r)
    if t_sag:
        e5 = S.energy(p, 0.05, t_sag + 0.005)
        pk = max(v for t, v in p if 0.05 < t < t_sag + 0.005)
        P(f"{q2} short at enable (680 k): VIN < 10.5 V at +{(t_sag - 0.05) * 1e3:.0f} ms; to sag +5 ms: peak {pk:.1f} W, energy {e5 * 1e3:.0f} mJ")
    i = r["i(vprb)"]
    P(f"   current before off: {max(x for t, x in i if t < 0.35):.2f} A, energy to the 300 ms deadline {S.energy(p, 0.05, 0.35) * 1e3:.0f} mJ")
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sim_compare-results.txt"), "w").write("\n".join(lines) + "\n")
