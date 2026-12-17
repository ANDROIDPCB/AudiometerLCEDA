"""Build the dated domestic stock screen from exact official item pages and native BOM."""
import csv, json, re, sys
from pathlib import Path
from datetime import datetime
from urllib.request import urlopen

path = Path("reports/hardware/v061/stock.csv")
db = {}
if sys.argv[1:]:
    for f in sys.argv[1:]:
        for line in Path(f).read_text(encoding="utf-8-sig").splitlines():
            item = json.loads(line)
            db[item["code"]] = item
else:
    with path.open(encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            url = row["source"]
            assert re.fullmatch(r"https://item\.szlcsc\.com/\d+\.html", url)
            text = urlopen(url, timeout=20).read().decode()
            assert '"productCode":"' + row['code'] + '"' in text
            row.update(stock=int(re.search(r'"validStockNumber":(\d+)', text)[1]),
                       price=re.search(r'"price":\s*"?([\d.]+)', text)[1],
                       when=datetime.now().astimezone().isoformat(timespec="seconds"))
            db[row['code']] = row
with open("hardware/exports/AudiometerLCEDA-Schematic.csv", encoding="utf16") as f:
    bom = list(csv.DictReader(f, delimiter="\t"))
assert len({r['Supplier Part'] for r in bom}) == len(bom)
rows = []
for r in bom:
    code = r["Supplier Part"]
    item = db[code]
    n = int(r["Quantity"])
    stock = item["stock"]
    assert len(r["Designator"].split(',')) == n and item["source"].startswith("https://item.szlcsc.com/")
    assert item["name"] == r["Manufacturer Part"] or (code == "C15127" and item["name"] == "AO3401A"), (code, item["name"], r["Manufacturer Part"])
    rows.append([code,item["name"],r["Designator"],n,stock,stock//n,item["price"],item["when"],item["source"],
                 'PASS' if stock >= max(200,100*n) else 'BLOCKED'])
with path.open("w", encoding="utf-8-sig", newline="") as f:
    out = csv.writer(f, lineterminator="\n")
    out.writerow("code name refs qty stock boards price when source status".split())
    out.writerows(sorted(rows, key=lambda x:x[5]))
print(len(rows), "unique codes,",sum(r[3] for r in rows), "parts, minimum coverage",min(r[5] for r in rows))
if any(r[-1]!='PASS' for r in rows):
    raise SystemExit("Stock threshold not met")
