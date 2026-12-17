"""Join native PCB component identities to schematic, BOM and real board pads."""
from collections import defaultdict
from pathlib import Path
import csv
import hashlib
import json
import sys

root = Path(__file__).resolve().parents[3]
hw = root / "hardware"
reports = root / "reports/hardware"
def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))

pcb = hw / "eda/AudiometerLCEDA-Bench-V01/pcb/PCB1.epcb2"
net = read(hw / "exports/AudiometerLCEDA-Schematic.enet")
props = {c["props"]["Designator"]:c["props"] for c in net["components"].values()}
data = read(reports / "pcb-reopened.json")
assert data["pcbSha256"] == hashlib.sha256(pcb.read_bytes()).hexdigest().upper()
attrs = defaultdict(dict)
components = {}
devices = {}
for row in pcb.read_text(encoding="utf8").splitlines():
    h,sep,b = row.partition("||")
    if not sep:
        continue
    head = json.loads(h)
    kind = head["type"]
    body = b.rstrip("|")
    if kind == "DOCHEAD":
        doc = json.loads(body)
        active = doc["docType"]=="PCB"
    elif kind == "META":
        devices[doc["uuid"]] = json.loads(body).get("attributes",{})
    elif active and kind in ["ATTR","COMPONENT"]:
        table = attrs if kind=="ATTR" else components
        if body:
            table[head["id"]] = json.loads(body)
        else:
            table.pop(head["id"],None)
by_id = defaultdict(dict)
for a in attrs.values():
    if a.get("parentId") in components:
        by_id[a["parentId"]][a["key"]] = a["value"]
assert len(components)==len(by_id)==len(props)
with open(hw/"manufacturing/bench-draft/BOM.csv",encoding="utf16") as f:
    bom={ref:r for r in csv.DictReader(f,delimiter="\t") for ref in r["Designator"].split(",")}
with open(hw/"manufacturing/bench-draft/PickPlace-all.csv",encoding="utf16") as f:
    pick={r["Designator"]:r for r in csv.DictReader(f,delimiter="\t")}
pads=read(reports/"pads.json")
result={}
for uid,c in by_id.items():
    ref=c["Designator"]
    p=props[ref]
    assert c["Device"]==p["Device"],ref
    inherited = devices[c["Device"]]["Footprint"]
    assert c.get("Footprint",inherited)==inherited==p["Footprint"],ref
    assert p["Supplier Part"]==bom[ref]["Supplier Part"],ref
    assert p["FootprintName"]==bom[ref]["Footprint"]==pick[ref]["Footprint"],ref
    part=components[uid]
    assert pick[ref]["Layer"]=={1:"T",2:"B"}[part["layerId"]],ref
    actual=[q for q in pads if q["ref"]==ref]
    assert actual and all(q["layer"] in (12,part["layerId"]) for q in actual),ref
    result[ref]=dict(code=p["Supplier Part"],footprint=p["FootprintName"],device=p["Device"],
                     footprint_id=p["Footprint"],layer=part["layerId"],x_mil=part["x"],y_mil=part["y"],
                     angle=part["angle"],pads=len(actual))
assert set(result)==set(pick)==set(bom)==set(props)
assert sum(r["pads"] for r in result.values())==data["padCount"]
if "--write" in sys.argv:
    (reports/"v061/pcb-inventory.json").write_text(json.dumps(result,ensure_ascii=False,indent=2,sort_keys=True)+"\n",encoding="utf8")
else:
    assert result==read(reports/"v061/pcb-inventory.json")
print("Verified PCB device, footprint, board side, pad count, BOM and placement for",len(result),"parts")
