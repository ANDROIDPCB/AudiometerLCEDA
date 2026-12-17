"""Render EasyEDA Pro files via independent Gerbonara + resvg-py. No EDA screenshot required."""
import json
import sys
from pathlib import Path
from zipfile import ZipFile

from gerbonara import GerberFile, ExcellonFile, LayerStack
from resvg_py import svg_to_bytes

source, directory = map(Path, sys.argv[1:])
directory.mkdir(exist_ok=True, parents=True)
layers = {'GTL':('top','copper'), 'GBL':('bottom','copper'), 'G1':('inner_1','copper'),
          'G2':('inner_2','copper'), 'GTS':('top','mask'), 'GBS':('bottom','mask'),
          'GTO':('top','silk'), 'GBO':('bottom','silk'), 'GKO':('mechanical','outline'), 'GTP':('top','paste'), 'GBP':('bottom','paste')}
bounds = ((0,0),(78.486,52.578))
def draw(name, svg, width=1600):
    (directory / (name+'.png')).write_bytes(svg_to_bytes(svg_string=str(svg),width=width,dpi=96,background='#fff8ee'))
files, drills, report = {}, [], {}
with ZipFile(source) as data:
    for member in data.namelist():
        kind = member.rsplit('.',1)[-1]
        if kind in layers:
            obj = GerberFile.from_string(data.read(member).decode('utf8'))
            files[layers[kind]] = obj
            report[member] = {'objects':len(obj.objects),'bounds_mm':obj.bounding_box()}
        elif kind == 'DRL':
            obj = ExcellonFile.from_string(data.read(member).decode('ascii'),plated='NPTH' not in member)
            drills.append(obj)
            report[member] = {'drills_and_slots':len(obj.objects)}
for code, name in [('GTL','L1-top'),('G1','L2-ground'),('G2','L3-power'),('GBL','L4-bottom')]:
    f = files[layers[code]]
    svg=f.to_svg(force_bounds=bounds, fg='#953e14', bg='#fff8ee')
    draw(name,svg)
    draw(name+'-small',svg,620)
stack = LayerStack(graphic_layers=files,drill_layers=drills)
for side in ['top','bottom']:
    svg = stack.to_pretty_svg(side=side, force_bounds=bounds, use=False)
    draw(side,svg)
    draw(side+'-small',svg,840)
(directory/'layers.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
