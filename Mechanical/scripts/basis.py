"""Recheck the mechanical baseline against the published manufacturing snapshot."""
import csv
import json
import re
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parent
P = json.loads((ROOT / 'layout.json').read_text(encoding='utf-8'))
if __name__ == '__main__' and not __debug__:
    raise RuntimeError('Do not disable assertions')


def check():
    if not __debug__:
        raise RuntimeError('Assertions required')
    inventory = json.loads((REPO / 'reports/hardware/v061/pcb-inventory.json').read_text())
    folder = REPO / 'hardware/manufacturing/bench-draft'
    with (folder / 'PickPlace-all.csv').open(encoding='utf-16', newline='') as f:
        placements = {r['Designator']: r for r in csv.DictReader(f, delimiter='\t')}
    for ref, (x, y, a, layer, code) in P['anchors_xy_angle_layer_code'].items():
        part, row = inventory[ref], placements[ref]
        for expected, axis in [(x, 'X'), (y, 'Y')]:
            assert abs(float(row['Mid '+axis].removesuffix('mm')) - expected) < .001, ref
            assert abs(part[axis.lower()+'_mil'] * .0254 - expected) < .001, ref
        assert (part['angle'], part['layer'], part['code']) == (a, layer, code), ref
        assert row['Layer'] == ('T' if layer == 1 else 'B'), ref
    with ZipFile(folder / 'Gerber-and-drills-DRAFT.zip') as z:
        drill = z.read('Drill_NPTH_Through.DRL').decode()
        outline = z.read('Gerber_BoardOutlineLayer.GKO').decode()
    assert 'T03C2.20980' in drill and '%FSLAX45Y45*%' in outline and '%MOMM*%' in outline
    points = re.findall(r'X([\d.]+)Y([\d.]+)', drill.split('T03')[-1])
    assert sorted([float(x), float(y)] for x, y in points) == sorted(P['holes'])
    x, y = P['board'][:2]
    edges = [(int(a)/1e5, int(b)/1e5) for a, b in re.findall(r'X(\d+)Y(\d+)D0[12]', outline)]
    assert edges == [(0,0),(0,y),(x,y),(x,0),(0,0)], edges
    for ref, offset in [('J3',-1.4),('J4',-1.4),('J7',0)]:
        assert abs(P['jack_axes_yz'][ref][0]-xy(ref)[1]-offset) < .001
    assert abs(xy('MIC1')[1] - .58 - P['mic_xy'][1]) < .001
    assert abs(xy('DS1')[0] - P['display']['center'][0]) < .001
    return {'anchors': len(P['anchors_xy_angle_layer_code']), 'holes':len(points),
            'outline_mm':[x,y], 'source':'Hardware V0.6.1 manufacturing snapshot'}


def xy(ref):
    return P['anchors_xy_angle_layer_code'][ref][:2]


if __name__ == '__main__':
    print(check())
