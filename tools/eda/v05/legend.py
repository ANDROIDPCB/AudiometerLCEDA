"""One-time, editor closed. Trim assembly legend and remove the redundant unconnected
copper pin-1 dot under the MIC1 silkscreen marker. Never alter pads or connected copper."""
import json
from pathlib import Path

root = Path('hardware/eda/AudiometerLCEDA-Bench-V01')
changes = {}
for path in (root/'pcb/PCB1.epcb2',next((root/'sch/Schematic1_1').glob('07_*.esch2'))):
    out, edits, doc = [], [], None
    for line in path.read_bytes().splitlines(keepends=True):
        h, sep, raw = line.partition(b'||')
        if sep and raw.rstrip(b'|\r\n'):
            meta = json.loads(h)
            if meta['type']=='DOCHEAD':
                doc = json.loads(raw.rstrip(b'|\r\n'))['uuid']
            if meta['type']=='POLY' and doc in ('fda2cdac01cfcbf1','2c8914bba8f728c9'):
                v = json.loads(raw.rstrip(b'|\r\n'))
                ref = meta['id']
                if doc=='fda2cdac01cfcbf1' and ref in ('e28','e29'):
                    assert not v['netName'] and v['layerId']==1 and v['path'][2]=='ARC' and v['path'][1]==-94.488
                    edits.append(ref)
                    continue
                if doc=='fda2cdac01cfcbf1' and ref in ('e13','e14'):
                    assert v['layerId']==3
                    line = line.replace(b'82.677',b'90.5').replace(b'62.992',b'70.5')
                    edits.append(ref)
                if doc=='2c8914bba8f728c9' and ref=='e15':
                    assert v['layerId']==3 and v['path'][-2:]==[-535.4,-1037.821]
                    line = line.replace(b'-535.4,-1037.821',b'-274,-1037.821')
                    edits.append(ref)
                if doc=='2c8914bba8f728c9' and ref=='e16':
                    assert v['layerId']==3 and v['path'][:2]==[-535.4,-1037.821]
                    line = line.replace(b'-535.4,-1037.821',b'-535.4,-290')
                    edits.append(ref)
        out.append(line)
    assert sorted(edits)==['e13','e14','e15','e16','e28','e29'], edits
    changes[path]=b''.join(out)
for path, content in changes.items():
    path.write_bytes(content)
