"""Correct three board-local silkscreen graphics in a separate native PCB snapshot."""
import json
from pathlib import Path
import sys

src,dest=map(Path,sys.argv[1:])
if src.resolve()==dest.resolve() or dest.exists():
    raise ValueError('Use a fresh destination, never change an open project')
lines=src.read_text(encoding='utf8').splitlines()
changed=[]
doc=None
for i,record in enumerate(lines):
    head,sep,body=record.partition('||')
    if not sep or not body.rstrip('|'):
        continue
    h=json.loads(head)
    if h['type']=='DOCHEAD':
        doc=json.loads(body.rstrip('|'))['uuid']
    if h['type']!='POLY':
        continue
    p=json.loads(body.rstrip('|'))
    if p.get('layerId')!=3:
        continue
    key=h['id']
    if doc=='32467c027f79b365' and key=='e7':
        if p['path']!=[-47.119,55.166,'L',-47.119,-55.166]:
            raise ValueError('Unexpected SMA polarity marker')
        p['path']=[-38,55.166,'L',-38,-55.166]
    elif (doc=='647009b470ffc4bf' and key in {'e'+str(n) for n in (*range(103,118),122,123)}) or (doc=='1a94dcf2af3ce647' and key in {'e24','e26'}):
        # Retain the dimensions of the overhanging bodies on the document layer.
        p['layerId']=13
    else:
        continue
    changed.append([doc,key])
    lines[i]=head+sep+json.dumps(p,ensure_ascii=False,separators=(',',':'))+('|' if body.endswith('|') else '')
if len(changed)!=20:
    raise ValueError('Embedded footprint revision changed, inspect the graphics manually')
dest.write_text('\n'.join(lines),encoding='utf8',newline='\n')
print('Adjusted',len(changed),'silk primitives')
