"""Rebuild the designator-level purchasing table from current stock, native BOM and pad assignments."""
import csv, json
from pathlib import Path

h = Path("hardware")
r = Path("reports/hardware/v06")
def rows(path, native=False):
    with path.open(encoding="utf16" if native else "utf-8-sig") as f:
        return list(csv.DictReader(f, delimiter="\t" if native else ","))

dir_ = h / "manufacturing/bench-draft"
stock = {p["code"]:p for p in rows(r / "stock.csv")}
pick = {p["Designator"]:p for p in rows(dir_ / "PickPlace-all.csv", True)}
inv = json.loads((r / "pcb-inventory.json").read_text(encoding="utf8"))
sources = {
    "C51018331":"https://atta.szlcsc.com/upload/public/pdf/source/20260316/1F0944FD1EB19594469F35852EC0129D.pdf",
    "C105181":"https://www.ti.com/lit/ds/symlink/ts5a22364.pdf",
    "C309282":"https://atta.szlcsc.com/upload/public/pdf/source/20250925/B72426398B6FFED37370B9F4BF3AF24D.pdf",
    "C2939180":"https://atta.szlcsc.com/upload/public/pdf/source/20220120/E4DFE70124EBA60E1C9E3E7C54A9C530.pdf",
    "C22859":stock["C22859"]["source"],
    "C21190":stock["C21190"]["source"],
    "C51928215":"https://atta.szlcsc.com/upload/public/pdf/source/20250928/A56074E4C2F675B0B1D1369AB991B178.pdf",
    "C5248080":"https://atta.szlcsc.com/upload/public/pdf/source/20260402/90B7FD46399D3A4667F2D02135E37758.pdf",
    "C963429":"https://www.ti.com/lit/ds/symlink/tps7a20.pdf",
}
out = h / "component-evidence.csv"
for p in rows(out):
    if p["datasheet"]:
        sources.setdefault(p["LCSC"],p["datasheet"])
table = []
for item in rows(dir_ / "BOM.csv", True):
    code = item["Supplier Part"]
    s = stock[code]
    refs = item["Designator"].split(",")
    assert s["refs"] == item["Designator"] and int(s["qty"]) == len(refs)
    assert all(inv[ref]["code"] == code and inv[ref]["footprint"] == item["Footprint"] for ref in refs)
    p = pick[refs[0]]
    table.append([s["refs"],len(refs),code,item["Manufacturer Part"] or p["Device"],item["Footprint"],
                  "PASS",p["SMD"],s["stock"],s["boards"],s["price"],s["when"],s["source"],
                  sources.get(code,p["Datasheet"]),"LISTED"])
assert len(table)==len(stock)==49
with out.open("w",encoding="utf8",newline="") as f:
    w = csv.writer(f,lineterminator="\n")
    w.writerow("references qty LCSC mpn_or_library_name footprint symbol_and_footprint_sources SMD stock boards_covered CNY_page_price timestamp public_source datasheet status".split())
    w.writerows(table)
