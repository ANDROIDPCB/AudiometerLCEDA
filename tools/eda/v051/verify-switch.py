"""Compare the V0.5.1 PCB to the last released PCB. Measurements in mil unless labelled mm."""
from pathlib import Path
import json, sys, subprocess
from collections import Counter

root=Path(__file__).resolve().parents[3]
pcb='hardware/eda/AudiometerLCEDA-Bench-V01/pcb/PCB1.epcb2'
report=root/'reports/hardware/v051'
def decode(text):
    live={}
    active=False
    for line in text.splitlines():
        h,sep,raw=line.partition('||')
        if not sep:
            continue
        header=json.loads(h)
        kind=header['type']
        raw=raw.rstrip('|')
        if kind=='DOCHEAD':
            active=json.loads(raw)['docType']=='PCB'
        if active and kind in ('VIA','LINE','COMPONENT'):
            key=(kind,header['id'])
            if not raw:
                live.pop(key,None)
                continue
            o=json.loads(raw)
            fields={'VIA':'netName centerX centerY holeDiameter viaDiameter viaType',
                    'LINE':'netName layerId startX startY endX endY width',
                    'COMPONENT':'x y layerId angle'}[kind]
            live[key]=[o[f] for f in fields.split()]
    return live

def verify():
    prior=subprocess.check_output(['git','-c','safe.directory='+root.as_posix(),'show','57c781e:'+pcb],cwd=root)
    base=decode(prior.decode('utf-8-sig'))
    actual=decode((root/pcb).read_text(encoding='utf-8-sig'))
    assert base.keys()<=actual.keys()
    delta={k:actual[k] for k in base if base[k]!=actual[k]}
    added={k:actual[k] for k in actual.keys()-base.keys()}
    assert sorted(a for (kind,_),a in delta.items() if kind=='COMPONENT')==[[2240,1070,2,180]]
    assert sorted(a for (kind,_),a in delta.items() if kind=='LINE')==sorted([
        ['RESP_N',1,2012,1080,2060,1080,8],['RESP_N',2,2060,1080,2122,1142,8],
        ['RESP_N',2,2122,1142,2358,1142,8],['GND',2,2122,998,2236,998,12],
        ['GND',2,2358,998,2472,998,12]])
    assert len(delta)==6 and sorted(added.values())==sorted([
        ['GND',2,2236,998,2272,1034,12],['GND',2,2472,998,2508,1034,12],
        ['RESP_N',2060,1080,12,26,'NORMAL']])
    counts=Counter(kind for kind,_ in actual)
    assert counts==dict(COMPONENT=137,VIA=259,LINE=932)
    # Nominal, not worst-case. X/Y follow native board axes, origin at bottom left.
    return dict(baseline='57c781e',counts=counts,
                changed=[dict(kind=k[0],id=k[1],before=base[k],after=delta[k]) for k in sorted(delta)],
                added=[dict(kind=k[0],id=k[1],after=added[k]) for k in sorted(added)],
                sw4_xy_top_mm=[56.896,27.178],sw4_xy_rear_antenna_up_from_lower_left_mm=[13.462,27.178],
                jack_body_gap_mm=round((1540-602)*.0254-15.8,4),
                nominal_clearance_to_oled_mm=round((2240-1188)*.0254-27.3/2,4),
                switch_face_mm=1.7,nominal_oled_front_mm=13.6,cap_diameter_target_mm=12,
                note='Nominal dimensions only. Check guide, hard stop, solder tails, shell support and tolerances on samples.')
if __name__=='__main__':
    data=verify()
    file=report/'switch.json'
    if '--write' in sys.argv:
        file.write_text(json.dumps(data,indent=2)+'\n',encoding='utf8')
    else:
        assert data==json.loads(file.read_text(encoding='utf8'))
    print('SW4 ECO',dict(data['counts']))
