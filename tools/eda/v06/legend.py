"""Run once with the editor closed. Trim only local silk lines at the C61, C62 and Q7 mask openings."""
import json
from pathlib import Path
root=Path('hardware/eda/AudiometerLCEDA-Bench-V01')
sch=root/'sch/Schematic1_1'
cap='11e8d9bef522e3da'
display='2c8914bba8f728c9'
edits={cap:{'e7':(-29.108,-39.0),'e10':(-27.001,-39.0),'e11':(27.86,39.0),'e14':(26.998,39.0)},
       display:{'e10':(56.679,-320)}}
outputs={}
for path,count in [(root/'pcb/PCB1.epcb2',5),(next(sch.glob('07_*.esch2')),1),(next(sch.glob('08_*.esch2')),4)]:
    out=[]
    changes=0
    doc=None
    for row in path.read_bytes().splitlines(keepends=True):
        h,sep,raw=row.partition(b'||')
        if sep and raw.rstrip(b'|\r\n'):
            head=json.loads(h)
            kind,ident=head['type'],head.get('id')
            if kind=='DOCHEAD':
                doc=json.loads(raw.rstrip(b'|\r\n'))['uuid']
            if kind=='POLY' and ident in edits.get(doc,{}):
                old,new=edits[doc][ident]
                record=json.loads(raw.rstrip(b'|\r\n'))
                assert record['layerId']==3 and record['path'][2]=='L' and old in record['path']
                assert raw.count(str(old).encode())==1
                row=h+sep+raw.replace(str(old).encode(),str(new).encode())
                changes+=1
        out.append(row)
    assert changes==count,(path,changes)
    outputs[path]=b''.join(out)
for path,raw in outputs.items():
    path.write_bytes(raw)
