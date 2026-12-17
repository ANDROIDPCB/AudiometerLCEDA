"""V4.1.128 DS1 board-local footprint ECO. Close the editing session before running.
The separate display PCB is supported by the enclosure, not through the main PCB.
Retain the four plated pins and the module envelope. Never run against a parts library.
"""
import json
from pathlib import Path
root = Path('hardware/eda/AudiometerLCEDA-Bench-V01')
for path in (root/'pcb/PCB1.epcb2', next((root/'sch/Schematic1_1').glob('07_*.esch2'))):
    doc = None
    npth = {}
    pins = []
    output = []
    for row in path.read_bytes().splitlines(keepends=True):
        h, sep, raw = row.partition(b'||')
        if sep and raw.rstrip(b'|\r\n'):
            meta = json.loads(h)
            if meta['type'] == 'DOCHEAD':
                doc = json.loads(raw.rstrip(b'|\r\n'))['uuid']
            elif doc == '2c8914bba8f728c9':
                item = json.loads(raw.rstrip(b'|\r\n'))
                if meta['type'] == 'PAD':
                    pins.append(item['hole']['width'])
                if meta['type'] == 'FILL' and item['layerId'] == 12:
                    assert not item['netName'] and not item['networkList'] and not item['locked']
                    npth[meta['id']] = item['path']
                    continue
        output.append(row)
    assert pins == [41.338]*4 and npth == {
        'e'+str(i):['CIRCLE', x, y, 49.213]
        for i,(x,y) in enumerate(((x,y) for y in (-22.051,-959.051) for x in (-458.66,458.66)),17)
    }
    path.write_bytes(b''.join(output))
