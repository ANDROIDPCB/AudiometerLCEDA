#!/usr/bin/env python3
"""Pure resistive load estimates, not acoustic output or circuit simulation."""
import argparse, json, math
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--ohms',type=float,nargs='+',default=[10,32,60])
p.add_argument('--vrms',type=float,nargs='+',default=[0.5,1.0])
p.add_argument('--frequency',type=float,default=250)
p.add_argument('--cap-uf',type=float,default=470)
a=p.parse_args()
if any(not math.isfinite(x) or x<=0 for x in a.ohms+a.vrms+[a.frequency,a.cap_uf]): p.error('inputs must be positive finite values')
rows=[]
for r in a.ohms:
    fc=1/(2*math.pi*r*a.cap_uf*1e-6)
    for v in a.vrms:
        rows.append(dict(load_ohm=r,voltage_rms=v,current_rms_mA=round(1000*v/r,4),current_peak_mA=round(1000*math.sqrt(2)*v/r,4),load_mW=round(1000*v*v/r,4),ideal_highpass_fc_hz=round(fc,4),ideal_highpass_gain_db=round(-10*math.log10(1+(fc/a.frequency)**2),4)))
print(json.dumps({'warning':'Ideal resistive load only; no SPL, safety or amplifier capability claim.','rows':rows},indent=2))
