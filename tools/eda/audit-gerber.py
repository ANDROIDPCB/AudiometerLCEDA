"""Screen the actual copper artwork against editor pad nets. This is a raster check, not CAM sign-off."""
from pathlib import Path
from zipfile import ZipFile
from collections import defaultdict, Counter
from io import BytesIO
import sys, json, re
import numpy as np
from PIL import Image
from gerbonara import GerberFile
from resvg_py import svg_to_bytes

archive, snapshot, report = map(Path, sys.argv[1:])
pads = json.loads(snapshot.read_text(encoding="utf-8-sig"))
if isinstance(pads, dict):
    pads = pads["value"]
z = ZipFile(archive)
def raster(ext):
    name = next(n for n in z.namelist() if n.endswith('.'+ext))
    f = GerberFile.from_string(z.read(name).decode())
    svg = str(f.to_svg(force_bounds=((0,0),(70.358,52.578)),fg="black",bg="white"))
    svg = svg.replace('width="70.358mm" height="52.578mm"', 'width="2770" height="2070"')
    raw = svg_to_bytes(svg_string=svg,background="white",dpi=96,width=2770,height=2070)
    return np.asarray(Image.open(BytesIO(raw)))[:,:,0][::-1] < 128

parent=[0]
def root(a):
    while a!=parent[a]:
        parent[a]=parent[parent[a]]
        a=parent[a]
    return a
def union(a,b):
    if a and b and root(a)!=root(b):
        parent[root(a)] = root(b)
def label(mask):
    out = np.zeros(mask.shape,dtype=np.int32)
    prev=[]
    for y,row in enumerate(mask):
        spans = np.flatnonzero(np.diff(row.astype(np.int8),prepend=0,append=0)).reshape(-1,2)
        cur=[]
        j=0
        for l,r in spans:
            k=len(parent)
            parent.append(k)
            while j<len(prev) and prev[j][1]<=l:
                j+=1
            i=j
            while i<len(prev) and prev[i][0]<r:
                union(k,prev[i][2])
                i+=1
            cur.append((l,r,k))
            out[y,l:r]=k
        prev=cur
    return out
copper={}
ant={}
for ext in ('GTL','G1','G2','GBL'):
    metal=raster(ext)
    ant[ext]=int(metal[2053:,650:1430].sum())
    copper[ext]=label(metal)
via_xy = [(float(x)/.0254,float(y)/.0254) for x,y in re.findall(r'^X([.0-9]+)Y([.0-9]+)',z.read('Drill_PTH_Through_Via.DRL').decode(),re.M)]
for x,y in via_xy+[(p['x'],p['y']) for p in pads if p['layer']==12]:
    ids=[int(layer[int(y),int(x)]) for layer in copper.values()]
    for other in ids[1:]:
        union(ids[0],other)
nets=defaultdict(set)
parts=defaultdict(set)
no_metal=[]
for p in pads:
    ref=p['ref']+'.'+p['num']
    n=p['net'] or 'NC_'+ref
    a=root(int(copper['GBL' if p['layer']==2 else 'GTL'][int(p['y']),int(p['x'])]))
    if not a:
        no_metal.append(ref)
    else:
        nets[n].add(a)
        parts[a].add(n)
groups={k:sorted(v) for k,v in parts.items() if len(v)>1}
opens={n:len(v) for n,v in nets.items() if len(v)>1}
counts=Counter()
for layer in copper.values():
    keys,num=np.unique(layer,return_counts=True)
    for key,val in zip(keys,num):
        if key: counts[root(int(key))]+=int(val)
# The four NPTH mounting holes have exactly matching circular copper flashes in EasyEDA.
# Account for these separately and require the drill diameter and island area to agree.
npth=z.read('Drill_NPTH_Through.DRL').decode()
sizes={m[1]:float(m[2]) for m in re.finditer(r'^T(\d+)C([.0-9]+)',npth,re.M)}
mounts=set()
for line in npth.splitlines():
    if re.fullmatch(r'T\d+',line):
        diameter=sizes[line[1:]]
    if line.startswith('X') and diameter>2:
        x,y=(float(a)/.0254 for a in line[1:].split('Y'))
        for layer in copper.values():
            k=root(int(layer[int(y),int(x)]))
            if k not in parts and abs(counts[k]-np.pi*(diameter/.0508)**2)<40:
                mounts.add(k)
floating=[cnt for k,cnt in counts.items() if k not in parts and k not in mounts]
silk=raster('GTO')
openings=raster('GTS')
bottom_ink=raster('GBO') & raster('GBS')
out=dict(method='1 pixel per mil, four-neighbor connectivity, through-pad and via centers linked, before drill subtraction',
         layer_copper_pixels_in_antenna=ant,via_count=len(via_xy),pads_sampled=len(pads),pads_without_metal=no_metal,
         named_nets=len([n for n in nets if not n.startswith('NC_')]),multiple_nets_on_one_region=list(groups.values()),
         split_nets=opens,npth_coincident_flashes=len(mounts),unassigned_regions_pixel_area=sorted(floating,reverse=True)[:25],
         top_silk_on_mask_opening_pixels=int((silk & openings).sum()),
         bottom_silk_on_mask_opening_pixels=int(bottom_ink.sum()),
         btl_distinct_from_ground_and_each_other=len({next(iter(nets[n]),0) for n in ['GND','HP_L_P','HP_L_N','HP_R_P','HP_R_N']})==5)
report.write_text(json.dumps(out,indent=2)+'\n',encoding='utf8')
print(json.dumps(out))
