"""Regression tests over the saved editor exports. These tests never replace a fresh native DRC."""
import csv
import hashlib
import json
from pathlib import Path
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
HW = ROOT / "hardware"
REPORTS = ROOT / "reports/hardware"
CAM = HW / "manufacturing/bench-draft"
PCB = HW / "eda/AudiometerLCEDA-Bench-V01/pcb/PCB1.epcb2"


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


class BenchOutputs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = read(REPORTS / "pcb-reopened.json")
        cls.pads = read(REPORTS / "pads.json")
        enet = read(HW / "exports/AudiometerLCEDA-Schematic.enet")
        cls.parts = {p["props"]["Designator"]: p for p in enet["components"].values()}

    def test_native_snapshot(self):
        self.assertEqual(hashlib.sha256(PCB.read_bytes()).hexdigest().upper(), self.report["pcbSha256"])
        self.assertEqual(self.report["drc"]["state"], "passed")
        self.assertEqual(self.report["drc"]["totalCount"], 0)
        self.assertEqual(self.report["ratlines"]["total"], 0)
        self.assertEqual(self.report["conflicts"], [])
        self.assertEqual(self.report["padCount"], len(self.pads))
        self.assertEqual(self.report["partCount"], len(self.parts))
        self.assertEqual({p["layer"] for p in self.report["copper"] if p["regions"]}, {1, 15, 16, 2})
        self.assertEqual({p["net"] for p in self.report["copper"] if p["layer"] == 15}, {"GND"})

    def test_all_connected_pins(self):
        actual = {(p["ref"], p["num"], p["net"]) for p in self.pads if p["net"]}
        expected = {(ref, pin, value["net"]) for ref, part in self.parts.items()
                    for pin, value in part["pinInfoMap"].items() if value.get("net")}
        self.assertEqual(actual, expected)
        self.assertEqual(self.parts["U5"]["props"]["Supplier Part"], "C365736")
        for pin in read(HW / "pin-map.json")["pins"]:
            self.assertIn(("U4", str(pin["module_pad"]), pin["net"]), actual)

    def test_bridge_endpoints(self):
        for index, side in enumerate(("L", "R")):
            jack, amp = f"J{3+index}", f"U{6+index}"
            for polarity, contact, resistor, pin in [("N", "6", 38, "8"), ("P", "2", 39, "5")]:
                output = "HP_"+side+"_"+polarity
                feed = "VO_"+side+"_"+polarity
                link = f"R{resistor+10*index}"
                actual = {(a["ref"], a["num"]) for a in self.pads if a["net"] == output}
                self.assertEqual(actual, {(jack, contact), (link, "2")})
                self.assertEqual(self.parts[amp]["pinInfoMap"][pin]["net"], feed)
                self.assertEqual(self.parts[link]["pinInfoMap"]["1"]["net"], feed)
            self.assertFalse(any(p["net"] for p in self.pads if p["ref"] == jack and p["num"] in {"3","4","5","7"}))

    def test_manufacturing_inventory(self):
        with (CAM / "BOM.csv").open(encoding="utf16") as f:
            rows = list(csv.DictReader(f, delimiter="\t"))
        with (CAM / "PickPlace-all.csv").open(encoding="utf16") as f:
            pick = list(csv.DictReader(f, delimiter="\t"))
        self.assertEqual(sum(int(row["Quantity"]) for row in rows), len(self.parts))
        self.assertCountEqual([row["Designator"] for row in pick], self.parts.keys())
        for row in rows:
            for ref in row["Designator"].split(","):
                self.assertEqual(row["Supplier Part"], self.parts[ref]["props"]["Supplier Part"])
        with ZipFile(CAM / "Gerber-and-drills-DRAFT.zip") as archive:
            self.assertIsNone(archive.testzip())
            suffixes = {Path(n).suffix for n in archive.namelist()}
            self.assertTrue({".GTL", ".G1", ".G2", ".GBL", ".GKO", ".GTS", ".GBS", ".GTP"} <= suffixes)
            for drill in ["PTH_Through", "PTH_Through_Via", "NPTH_Through"]:
                self.assertIn("Drill_"+drill+".DRL", archive.namelist())
            probes = json.loads(archive.read("FlyingProbeTesting.json"))
            placed = {v[1]: v[3:5] for v in probes["components"]["rows"]}
            for row in pick:
                for index, axis in enumerate(["X", "Y"]):
                    mm = float(row["Ref "+axis].removesuffix("mm"))
                    self.assertAlmostEqual(placed[row["Designator"]][index]*.0254, mm, delta=.002)

    def test_gerber_screen(self):
        result = read(REPORTS / "gerber-audit.json")
        self.assertTrue(result["btl_distinct_from_ground_and_each_other"])
        self.assertEqual(result["via_count"], self.report["viaCount"])
        self.assertFalse(result["multiple_nets_on_one_region"])
        self.assertFalse(result["split_nets"])
        self.assertFalse(result["pads_without_metal"])
        self.assertFalse(result["unassigned_regions_pixel_area"])
        self.assertEqual(sum(result["layer_copper_pixels_in_antenna"].values()), 0)
        self.assertEqual(result["top_silk_on_mask_opening_pixels"], 0)
        self.assertEqual(result["bottom_silk_on_mask_opening_pixels"], 0)
