"""Measure actual V0.6.1 trace centerlines. Projection checks are screening, not a field solver."""
from collections import defaultdict
from pathlib import Path
from math import hypot
from hashlib import sha256
import json
import sys

root = Path(__file__).resolve().parents[3]
reports = root / "reports/hardware"
pcb = root / "hardware/eda/AudiometerLCEDA-Bench-V01/pcb/PCB1.epcb2"


def read(path):
    return json.loads((reports/path).read_text(encoding="utf-8-sig"))


def record(path, output):
    if "--write" in sys.argv:
        (reports/path).write_text(json.dumps(output, indent=2, sort_keys=True)+"\n", encoding="utf8")
    elif output != read(path):
        raise ValueError("Outdated report: " + path)


def point_to_segment(p, a, b):
    dx, dy = b[0]-a[0], b[1]-a[1]
    px, py = p[0]-a[0], p[1]-a[1]
    t = min(1, max(0, (px*dx+py*dy)/(dx*dx+dy*dy))) if dx or dy else 0
    return hypot(px-dx*t, py-dy*t)


def cross(a,b,p):
    return (b[0]-a[0])*(p[1]-a[1]) - (p[0]-a[0])*(b[1]-a[1])


def projected(a,b,c,d):
    if cross(a,b,c)*cross(a,b,d)<0 and cross(c,d,a)*cross(c,d,b)<0:
        return 0
    return min(point_to_segment(p,x,y) for p,x,y in [(a,c,d),(b,c,d),(c,a,b),(d,a,b)])


native = read("pcb-reopened.json")
digest = sha256(pcb.read_bytes()).hexdigest().upper()
if digest != native["pcbSha256"]:
    raise ValueError("PCB differs from reopened source")
active = False
live = {}
for row in pcb.read_text(encoding="utf8").splitlines():
    head, sep, raw = row.partition("||")
    if not sep:
        continue
    h = json.loads(head)
    raw = raw.rstrip("|")
    if h["type"] == "DOCHEAD":
        active = json.loads(raw)["docType"] == "PCB"
    if active and h["type"] in ("LINE","VIA"):
        k = (h["type"], h["id"])
        if raw:
            live[k] = json.loads(raw)
        else:
            live.pop(k, None)

lines = defaultdict(list)
vias = []
for (kind, _), v in live.items():
    if kind == "VIA":
        vias.append(v)
    elif v["layerId"] in (1,2,15,16):
        lines[v["netName"]].append(((v["startX"],v["startY"]), (v["endX"],v["endY"]), v["width"], v["layerId"]))
after = read("v061/after.json")
before = read("v061/before.json")
if len(vias) != native["viaCount"] or {n:len(a) for n,a in lines.items()} != {n:v[0] for n,v in after["tracks"].items()}:
    raise ValueError("Native counts do not match")
geometry = {n:dict(layers=sorted({t[3] for t in ts}), width_mil=sorted({t[2] for t in ts}),
                   length_mm=round(sum(hypot(a[0]-b[0],a[1]-b[1]) for a,b,_,_ in ts)*.0254,4))
            for n,ts in lines.items()}
record("trace-geometry.json", geometry)
new = sorted(set(lines)-set(before["tracks"]))
rerouted = sorted(n for n in lines if n.startswith(('DAC2_','AC2_')) and after['tracks'][n]!=before['tracks'][n])
def nearest(names):
    distance, src, dest = min((projected(a,b,c,d)-(w+v)/2,n,m) for n in rerouted for m in names
                              for a,b,w,_ in lines[n] for c,d,v,_ in lines[m])
    return dict(source=src, destination=dest, projected_gap_mm=round(distance*.0254,4))

pads = read("pads.json")
adc = [(p["x"],p["y"]) for p in pads if (p["ref"],p["num"]) in [("U4","18"),("C56","1")]]
# Conservative bounding boxes include oblong pad corners and polygon cutouts.
def bounds(p):
    kind = p["shape"][0]
    if kind == "POLYGON":
        xy = [v for v in p["shape"][1] if v != "L"]
        return min(xy[::2]), min(xy[1::2]), max(xy[::2]), max(xy[1::2])
    angle = round(p["rotation"]/90)
    if kind not in ("OVAL","RECT") or abs(angle*90-p["rotation"]) > 1e-5:
        raise ValueError(p)
    w,h = p["shape"][1:3]
    if angle % 2:
        w,h = h,w
    return p["x"]-w/2,p["y"]-h/2,p["x"]+w/2,p["y"]+h/2


def box_distance(p,q):
    a,b,c,d = bounds(p)
    x,y,z,w = bounds(q)
    return hypot(max(0,a-z,x-c),max(0,b-w,y-d))


hits = []
smd = [p for p in pads if p["layer"] in [1,2]]
for p in smd:
    x0,y0,x1,y1 = bounds(p)
    for via in vias:
        x,y = via["centerX"],via["centerY"]
        if hypot(max(0,x0-x,x-x1),max(0,y0-y,y-y1)) <= via["holeDiameter"]/2:
            hits.append([p["ref"]+"."+p["num"],via["netName"],x,y])
gap, src, dst = min((box_distance(p,q), p["ref"]+"."+p["num"], q["ref"]+"."+q["num"])
                    for p in smd if p["net"] in rerouted for q in smd if q["net"].startswith("CODEC_"))
audit = dict(pcb_sha256=digest, new_traces=new, rerouted_audio=rerouted, adc_pad_distance_mm=round(hypot(adc[0][0]-adc[1][0],
             adc[0][1]-adc[1][1])*.0254,4),
             method="Projection of rerouted audio traces vs old traces on any layers, and separate SMD pad bounding boxes. No return current or field simulation.",
             codec_reference=nearest([n for n in lines if n.startswith("CODEC_")]),
             codec_pad_gap=dict(source=src,destination=dst,projected_gap_mm=round(gap*.0254,4)),
             audio=nearest([n for n in lines if n.startswith(("AIN_","HP_","VO_","DAC_","AC_","ACOUT_","BP_"))]),
             drill_vs_smd_box_hits=sorted(hits), smd_pads_screened=len(smd))
record("v061/geometry-audit.json", audit)
print(len(lines), "nets", len(vias), "vias", audit)
