"""Run only after CLI closed. Shorten D1's local silk stroke. Never modify the catalog or copper."""
from pathlib import Path
import json
import sys

path = Path(sys.argv[1])
rows = path.read_bytes().splitlines(keepends=True)
doc = None
matches = []
for i, row in enumerate(rows):
    head, sep, value = row.partition(b'||')
    if not sep or not value.rstrip(b'|\n\r'):
        continue
    h = json.loads(head)
    if h['type'] == 'DOCHEAD':
        doc = json.loads(value.rstrip(b'|\n\r'))['uuid']
    elif doc == '8986db67c7843be5' and h['type'] == 'POLY' and h['id'] == 'e9':
        poly = json.loads(value.rstrip(b'|\n\r'))
        assert poly['layerId'] == 3 and poly['path'] == [84.996,49.999,'L',84.996,36.2]
        matches.append(i)
        rows[i] = row.replace(b'84.996,36.2]', b'84.996,43.2]')
if len(matches) != 1:
    raise ValueError('Unexpected footprint revision')
new = b''.join(rows)
assert new != path.read_bytes()
path.write_bytes(new)
print('D1 board-local silk e9 shortened 7 mil, footprint and pad IDs retained')
