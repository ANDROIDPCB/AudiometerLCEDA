"""Join native BOM, library lookup, embedded symbol/footprint sources and dated LCSC public offers."""
import csv
from pathlib import Path
import sys
import json

def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))

catalog={row['term']:row['devices'][0] for row in read(sys.argv[1])['value']['results'] if len(row['devices'])==1}
with open(sys.argv[2],encoding='utf-8-sig') as stock:
    offers={row['code']:row for row in csv.DictReader(stock)}
net=read('hardware/exports/AudiometerLCEDA-Schematic.enet')['components']
props={c['props']['Designator']:c['props'] for c in net.values()}
source={}
for line in Path('hardware/eda/AudiometerLCEDA-Bench-V01/pcb/PCB1.epcb2').read_text(encoding='utf8').splitlines():
    hdr,sep,raw=line.partition('||')
    if not sep or not raw.rstrip('|'): continue
    kind=json.loads(hdr)['type']
    if kind=='DOCHEAD':
        doc=json.loads(raw.rstrip('|'))['uuid']
    elif kind=='META':
        source[doc]=json.loads(raw.rstrip('|')).get('source','').split('|')[0]

with open('hardware/manufacturing/bench-draft/BOM.csv',encoding='utf16') as f:
    bom=list(csv.DictReader(f,delimiter='\t'))
with open('hardware/manufacturing/bench-draft/PickPlace-all.csv',encoding='utf16') as f:
    pick={r['Designator']:r for r in csv.DictReader(f,delimiter='\t')}
assert set(pick)==set(props)
total=0
with open('hardware/component-evidence.csv','w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f,lineterminator='\n')
    w.writerow(['references','qty','LCSC','mpn_or_library_name','footprint','symbol_and_footprint_sources','SMD','stock','boards_covered','CNY_page_price','timestamp','public_source','datasheet','status'])
    for row in bom:
        code=row['Supplier Part']
        c=catalog[code]
        refs=row['Designator'].split(',')
        assert len(refs)==int(row['Quantity'])
        for ref in refs:
            p=props[ref]
            assert code==p['Supplier Part']==c['lcsc']
            assert c['symbol']==source[p['Symbol']] and c['footprint']==source[p['Footprint']], (code,ref)
        d=offers.get(code,{})
        state='BLOCKED' if not d else 'NO_STOCK' if int(d['stock'])<max(200,100*len(refs)) else 'LISTED'
        if d and state=='LISTED':
            total+=float(d['price'])*len(refs)
        w.writerow([row['Designator'],len(refs),code,c['mpn'],row['Footprint'],'PASS',pick[refs[0]]['SMD'],
            d.get('stock',''),d.get('boards',''),d.get('price',''),d.get('when',''),
            d.get('source',''),pick[refs[0]]['Datasheet'],state])
        if state!='LISTED':print(code,refs,state)
print(len(bom),'BOM rows,',len(pick),'placements,',len(offers),'exact public offers, CNY at public page prices (indicative only)',round(total,4))
