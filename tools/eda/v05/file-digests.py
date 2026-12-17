"""Record byte-exact native sources and delivered outputs, excluding text-normalized reports."""
from hashlib import sha256
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[3]
hw = root / "hardware"
reports = root / "reports/hardware"
source = hw / "eda/AudiometerLCEDA-Bench-V01"
paths = []
for folder, suffixes in [
    (source, {".eprj3",".esch2",".epcb2"}),
    (hw / "exports", {".csv",".pdf",".enet"}),
    (hw / "manufacturing/bench-draft", {".csv",".pdf",".zip"}),
    (reports / "previews", {".png"}),
]:
    paths.extend(p for p in folder.rglob("*") if p.is_file() and p.suffix in suffixes)
if len([p for p in paths if p.suffix == ".eprj3"]) != 1:
    raise ValueError("Expected the original project")
files = sorted(p.relative_to(root).as_posix() for p in paths)
content = "".join(f"{sha256((root/name).read_bytes()).hexdigest()}  {name}\n" for name in files)
manifest = reports / "v051/SHA256SUMS"
if "--write" in sys.argv:
    manifest.write_text(content,encoding="utf8")
elif manifest.read_text(encoding="utf8") != content:
    raise ValueError("Native source or output differs from the reviewed revision")
print("V0.5.1 manifest:",len(files),"files")
