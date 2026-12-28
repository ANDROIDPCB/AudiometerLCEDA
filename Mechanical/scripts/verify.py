"""Check the actual exports. Usage: python verify.py [--obj /path/to/v061/mesh.obj]."""
import argparse
import hashlib
import itertools
import json
from pathlib import Path

import numpy as np
import trimesh
from basis import ROOT, check
from fixtures import fixtures
from pocket import *

EPS = 1e-5
OBJ_SHA256 = 'f620cede5d15020459b2b0ba5740b5781e3f149c7e561d4be8e125fab3f66229'


def common(a,b):
    aa,bb=a.BoundingBox(),b.BoundingBox()
    for axis in 'xyz':
        if (getattr(aa,axis+'min')>=getattr(bb,axis+'max')-1.e-7 or
                getattr(bb,axis+'min')>=getattr(aa,axis+'max')-1.e-7):
            return 0.
    return sum(s.Volume() for s in a.intersect(b).Solids())


def clash(results, label, a, b):
    v=common(a,b)
    results[label] = round(v,7)
    if v>EPS:
        print('INTERFERENCE',label,v,flush=True)


def mesh_screen(obj, cases):
    # Per-material vertex bounds are conservative. Use only for this exact library export.
    # Full board slab, OLED, toggle and removable jack hardware have separate precise proxies.
    assert hashlib.sha256(obj.read_bytes()).hexdigest()==OBJ_SHA256, 'Re-map OBJ groups before use'
    materials=[]
    with obj.open('rb') as f:
        for line in f:
            if line.startswith(b'usemtl '):
                materials.append([])
            elif line.startswith(b'v '):
                materials[-1].append(list(map(float,line.split()[1:4])))
    assert len(materials)==599
    replaced={337:'SW1 moving actuator',442:'J3 hardware',445:'J4 hardware',
              449:'J7 barrel',596:'board top',597:'board',598:'board bottom'}
    for i in range(549,557):
        replaced[i]='DS1 with unraised library header'
    out={}
    for i,v in enumerate(materials):
        if i in replaced or not v:
            continue
        a,b=np.min(v,0),np.max(v,0)
        # Some sub-mesh batches contain only a few additional (shared edge) vertices.
        if min(b-a)<=1.e-5:
            continue
        box=block(a[0],b[0],a[1],b[1],a[2],b[2]).val()
        for k,s in cases.items():
            if common(box,s)>EPS:
                out.setdefault(k,[]).append(i)
    return {'sha256':OBJ_SHA256,'batches':len(materials),
            'proxy_instead_of_raw_batch':replaced,'candidate_overlaps':out}


def verify(obj):
    report={'basis':check()}
    files=sorted((ROOT/'STEP').glob('*.step'))
    assert len(files)==7
    step={}; meshes={}
    for p in files:
        part=cq.importers.importStep(str(p)).val()
        assert len(part.Solids())==1 and part.isValid() and part.Volume()>0, p.name
        step[p.stem]=part
        mesh=trimesh.load_mesh(ROOT/'STL'/p.with_suffix('.stl').name)
        assert mesh.is_volume and mesh.is_watertight and mesh.body_count==1, p.name
        assert abs(mesh.volume/part.Volume()-1)<.002, p.name
        meshes[p.stem]={'triangles':len(mesh.faces),'watertight':bool(mesh.is_watertight),
                        'bodies':mesh.body_count,'step_mm3':round(part.Volume(),3),
                        'stl_mm3':round(float(mesh.volume),3)}
    full=cq.importers.importStep(str(ROOT/'Pocket.step')).val()
    assert full.isValid() and len(full.Solids())==7
    assert abs(sum(v.Volume() for v in step.values())-full.Volume()) < .001
    report['exports']=meshes
    report['case_nominal_mm']=[round(x1-x0,3),round(y1-y0,3),round(back-front,3)]
    report['with_caps_and_thread_tips_mm']=[round(87.37-x0,3),round(y1-y0,3),
                                             round(back+1.37-front+key['top_over_face'],3)]
    fixed=fixtures()
    static={}; dynamic={}; cable={}
    for (k,a),(l,b) in itertools.combinations(step.items(),2):
        clash(static,k+'/'+l,a,b)
    for k,a in step.items():
        for l,b in fixed.items():
            clash(static,k+'/'+l,a,b)
    for k in ('Battery','OLED'):
        for l,b in fixed.items():
            if l!=k:
                clash(static,k+'/'+l,fixed[k],b)
    for pos in [key['rest_gap'],key['travel']]:
        moved=step['Key'].translate((0,0,pos))
        for k in ('Face','KeyStop'):
            clash(dynamic,f'key@{pos}/'+k,moved,step[k])
    # Only the actuator follows the cap. Its moving face is checked by travel arithmetic.
    for shift in np.linspace(-2,0,5):
        moved=step['Slider'].translate((float(shift),0,0))
        for k in ('Back','Face','Battery'):
            clash(dynamic,f'slider@{shift}/'+k,moved,step.get(k,fixed.get(k)))
        knob=rect(sx+1+float(shift),sy,1.5,1.5,3.9,6.9).val()
        clash(dynamic,f'slider@{shift}/actuator',moved,knob)
    for k,part in {
        'USB_plug_13x6.4':block(-20,-.35,35.509-6.5,35.509+6.5,-1.54,4.86).edges('|X').fillet(1.45).val(),
        'J7_grip_d8':lateral(81.39,*axes['J7'],4.,15).val(),
        'J3_grip_d14':lateral(87.39,*axes['J3'],7.,15).val(),
        'J4_grip_d14':lateral(87.39,*axes['J4'],7.,15).val(),
        'J1_mated_allowance':block(.43,8.7,9.3,14.6,5.99,12.0).val(),
        'J5_mated_allowance':block(47.2,53.25,4.8,9.8,6,12.1).val(),
    }.items():
        for name in ('Face','Back','AudioPlate','Slider'):
            clash(cable,k+'/'+name,part,step[name])
        if k.startswith('J7'):
            clash(cable,k+'/J3_J4_nuts',part,fixed['Metal'])
    report['intersection_mm3']={'static':static,'travel_samples':dynamic,'plug_envelopes':cable}
    report['switch_nominal_mm']={'free_gap':key['rest_gap'],
            'after_contact':round(key['travel']-key['rest_gap'],3),'switch_tolerance_test':'NOT_RUN'}
    report['battery_free_space_xyz_mm']=[round(ex-bx-cell['nominal_xyz'][0],3),
        round(ey-by-cell['nominal_xyz'][1],3),round(cell['depth']-cell['adhesive']-cell['nominal_xyz'][2],3)]
    assert min(report['battery_free_space_xyz_mm'])>0
    report['physical_tests']={name:'NOT_RUN' for name in ('fit','actuation','antenna','thermal',
              'cable_bend','jack_insulation','microphone','light_guides','drop','charge','load')}
    if obj:
        report['local_obj_screen']=mesh_screen(obj,dict(step,Battery=fixed['Battery'],OLED=fixed['OLED']))
        print(report['local_obj_screen']['candidate_overlaps'])
    else:
        report['local_obj_screen']='NOT_RUN'
    print('tests',len(static),len(dynamic),len(cable))
    print('volumes',meshes)
    if (max([*static.values(),*dynamic.values(),*cable.values()])>EPS or
            (obj and report['local_obj_screen']['candidate_overlaps'])):
        raise ValueError('Review intersections')
    target=ROOT/'checks'/('geometry.json' if obj else 'portable.json')
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(json.dumps(report,indent=2,default=int)+'\n',encoding='utf-8')


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--obj',type=Path)
    verify(ap.parse_args().obj)
