"""v0.3 motor-driver layout fix, applied to the existing routed board (no re-autoroute):
R7 beside U4 pin 7 (short wide shunt path), C10 beside U4 pin 5 (direct VM bypass)."""
import pcbnew
P='split-flap-module-board.kicad_pcb'
b=pcbnew.LoadBoard(P)
mm=pcbnew.FromMM; V=pcbnew.VECTOR2I
def near(p,x,y): return abs(p.x/1e6-x)<.01 and abs(p.y/1e6-y)<.01
def trk(net,a,c,w):
    t=pcbnew.PCB_TRACK(b); t.SetStart(V(mm(a[0]),mm(a[1]))); t.SetEnd(V(mm(c[0]),mm(c[1])))
    t.SetWidth(mm(w)); t.SetLayer(pcbnew.F_Cu); t.SetNet(b.FindNet(net)); b.Add(t)
def via(net,x,y):
    v=pcbnew.PCB_VIA(b); v.SetPosition(V(mm(x),mm(y))); v.SetDrill(mm(0.3)); v.SetWidth(mm(0.6))
    v.SetViaType(pcbnew.VIATYPE_THROUGH); v.SetNet(b.FindNet(net)); b.Add(v)
r7=b.FindFootprintByReference('R7'); c=b.FindFootprintByReference('C10')
# R7: drop the ISEN segments that fed its old pad, place it east of U4, link pad 7 -> pad 1
rm = ([t for t in b.GetTracks() if t.GetClass()!='PCB_VIA' and t.GetNetname()=='/ISEN' and
    ((near(t.GetStart(),22.738,45.4) and near(t.GetEnd(),21.952,45.4)) or
     (near(t.GetStart(),21.952,45.4) and near(t.GetEnd(),20.983,44.431)))])
r7.SetPosition(V(mm(30.66),mm(40.8275))); r7.SetOrientationDegrees(270)
trk('/ISEN',(29.277,39.365),(30.66,39.365),0.6)
trk('GND',(30.66,42.29),(31.13,43.55),0.4)
# C10: next to U4 pin 5, on the existing +12V stub; ground via at its GND pad
c.SetPosition(V(mm(25.825),mm(43.65))); c.SetOrientationDegrees(180)
via('GND',25.05,44.35)
for t in rm: b.Remove(t)      # last: SWIG typing breaks after Remove()
pcbnew.ZONE_FILLER(b).Fill(b.Zones())
pcbnew.SaveBoard(P,b)
for f in (r7,c):
    for p in f.Pads(): print(f.GetReference(),p.GetNumber(),p.GetNetname(),p.GetPosition().x/1e6,p.GetPosition().y/1e6)
