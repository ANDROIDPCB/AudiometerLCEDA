"""Assemble the local handoff using only an explicit set of exports."""
from io import BytesIO
from zipfile import ZipFile, ZIP_DEFLATED
import argparse
import json
import numpy as np
import trimesh
from basis import ROOT, check

# Standard XY table. Rotate upright parts from their assembled position.
# These are suggested initial orientations only. The slicer still controls supports.
AXES = {'Face': (0, 0), 'Back': (0, 180), 'AudioPlate': (1, -90),
        'Key': (0, 0), 'KeyStop': (0, 0), 'Slider': (0, 0)}
NAMES = [*AXES, 'Lens']


def lens_dxf():
    # DXF R12 in mm. 30 x 19, R2.1. No tool compensation.
    out=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1009','0','ENDSEC','0','SECTION','2','ENTITIES']
    for p,q in [((2.1,0),(27.9,0)),((30,2.1),(30,16.9)),((27.9,19),(2.1,19)),((0,16.9),(0,2.1))]:
        out+=['0','LINE','8','CUT','10',str(p[0]),'20',str(p[1]),'11',str(q[0]),'21',str(q[1])]
    for x,y,ang in [(27.9,2.1,270),(27.9,16.9,0),(2.1,16.9,90),(2.1,2.1,180)]:
        out+=['0','ARC','8','CUT','10',str(x),'20',str(y),'40','2.1','50',str(ang),'51',str(ang+90)]
    return '\r\n'.join(out+['0','ENDSEC','0','EOF',''])


def pack(native):
    check()
    report=json.loads((ROOT/'checks/geometry.json').read_text())
    assert all(not v for table in report['intersection_mm3'].values() for v in table.values())
    kit=ROOT/'Kits'
    kit.mkdir(exist_ok=True)
    target=kit/'Pocket-M01-fit.zip'
    with ZipFile(target,'w',compression=ZIP_DEFLATED) as z:
        for name,(axis,angle) in AXES.items():
            mesh=trimesh.load_mesh(ROOT/'STL'/f'{name}.stl')
            assert mesh.is_volume and abs(mesh.volume-report['exports'][name]['stl_mm3']) < .01
            mesh.apply_transform(trimesh.transformations.rotation_matrix(
                np.radians(angle),np.eye(3)[axis]))
            mesh.apply_translation(-mesh.bounds[0])
            z.writestr('Print_mm/'+name+'.stl', mesh.export(file_type='stl'))
        z.writestr('Lens/Lens_mm.dxf',lens_dxf().encode('ascii'))
        z.writestr('README.txt', (
            'Pocket M0.1 结构试装包 | Hardware V0.6.1 | mm\n\n'
            '先看 Images 和 FITTING.md。先单独试配 AudioPlate，复核开孔和绝缘。\n'
            'Print_mm 中 6 个 STL 各一件。每件已单独落到原点，切勿在同一个原点叠放打印。\n'
            'Lens 中是 0.75 mm 透明片的切割轮廓，导入设为 mm，外形须为 30 × 19。STEP 目录供核对。\n'
            'Pocket.step 为外壳装配。PocketFit.step 额外包含简化硬件，切勿将整机送印。\n'
            '模型检查已完成，实物试装、阻燃性能、变形及配合公差均未验证。\n'
            'https://github.com/ANDROIDPCB/AudiometerLCEDA/tree/main/Mechanical\n'
        ).encode('utf-8-sig'))
        for file in ['STEP/Lens.step','Pocket.step','PocketFit.step','Images/Pocket.png',
                     'Images/Exploded.png','FITTING.md','checks/geometry.json',
                     'checks/solidworks.json','layout.json']:
            z.write(ROOT/file,file)
    with ZipFile(target) as z:
        assert z.testzip() is None
        for n in AXES:
            m=trimesh.load_mesh(BytesIO(z.read('Print_mm/'+n+'.stl')),file_type='stl')
            assert m.is_volume and m.body_count == 1 and abs(m.bounds[0]).max()<.001
            assert abs(m.volume-report['exports'][n]['stl_mm3']) < .1
        print(target.name, len(z.namelist()), 'files, 6 print meshes')
    if native:
        sw=ROOT/'SolidWorks'
        r=json.loads((sw/'verification.json').read_text())
        assert r['reopened'] and not r['interference_count'] and len(r['parts'])==7
        for v in r['parts']:
            assert abs(v['volume_mm3']/report['exports'][v['name']]['step_mm3']-1)<.0005
        target=kit/'Pocket-M01-SW2025-local.zip'
        with ZipFile(target,'w',compression=ZIP_DEFLATED) as z:
            for f in ['Pocket.SLDASM','verification.json',*(n+'.SLDPRT' for n in NAMES)]:
                z.write(sw/f,'SolidWorks/'+f)
            z.write(ROOT/'SolidWorks.md','SolidWorks.md')
        with ZipFile(target) as z:
            assert z.testzip() is None and len(z.namelist())==10
            print(target.name,'7 native parts + assembly + report + usage')


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--native',action='store_true')
    pack(ap.parse_args().native)
