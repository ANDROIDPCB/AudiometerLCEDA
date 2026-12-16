"""V0.4 positive and negative checks. No editor connection or network required."""
import csv
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / ".agents/skills/portable-audiometer-hardware/scripts"
DATA = ROOT / "reports/hardware/v04"
spec = importlib.util.spec_from_file_location("verify_v04", SCRIPTS / "verify_v04.py")
v04 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v04)


def parts():
    enet = v04.read(ROOT / "hardware/exports/AudiometerLCEDA-Schematic.enet")
    return {p["props"]["Designator"]:p for p in enet["components"].values()}


class RevisionTests(unittest.TestCase):
    def test_v04_contract(self):
        result = v04.verify(ROOT)
        self.assertEqual(result["checked_gpios"], 22)
        self.assertEqual(result["stock_codes"], 41)
        self.assertGreaterEqual(result["minimum_sets"], 100)
        self.assertEqual(result["manufacturing"], "BLOCKED")

    def test_real_snapshots(self):
        run = subprocess.run([sys.executable, SCRIPTS/"compare_locked.py",
                              DATA/"before.json", DATA/"after.json", DATA/"locks.json"],
                             capture_output=True, check=True)
        result = json.loads(run.stdout)
        self.assertEqual(result, v04.read(DATA/"locks-result.json"))
        self.assertEqual(len(result["checks"]), 131)
        self.assertTrue(result["pass"])

    def test_native_footprints_and_assembly(self):
        subprocess.run([sys.executable, ROOT/"tools/eda/v04/check-release.py"], check=True, capture_output=True)

    def test_v04_5db_steps(self):
        doc = (ROOT/"hardware/ES8388_GAIN_CONTROL.md").read_text(encoding="utf8")
        table = {int(line.split("|")[1]):line.split("|")[2:5] for line in doc.splitlines()
                 if line.startswith("|") and line.split("|")[1].isdigit()}
        self.assertTrue({0, 5, 45, 95, 100, 140} <= table.keys())
        for a in range(0, 141, 5):
            o, d = v04.gain_codes(2*a)
            self.assertEqual(3*(30-o)+d, 2*a)
            self.assertTrue(0 <= o <= 30 and 0 <= d <= 192)
            self.assertTrue(o == 0 or d < 3)
            if a <= 96:
                self.assertEqual(v04.gain_codes(2*a, True), (30, 2*a))
            else:
                with self.assertRaises(ValueError):
                    v04.gain_codes(2*a, True)
            if a in table:
                self.assertEqual(table[a], [str(o), str(d), str(2*a) if a <= 96 else "拒绝"])
        for invalid in [-1, 283, 1.5, True]:
            with self.assertRaises(ValueError):
                v04.gain_codes(invalid)

    def test_reject_play_trigger_and_gpio_swap(self):
        pinmap = v04.read(ROOT/"hardware/hardware_pinmap.json")
        pinmap["response"]["trigger_on_play"] = True
        with self.assertRaisesRegex(ValueError, "D4"):
            v04.check_mapping(pinmap, parts())
        pinmap["response"]["trigger_on_play"] = False
        next(p for p in pinmap["pins"] if p["gpio"] == 47)["net"] = "CHG_N"
        with self.assertRaisesRegex(ValueError, "PGOOD_N"):
            v04.check_mapping(pinmap, parts())

    def test_reject_cross_domain_and_safety_faults(self):
        for ref, pin, net in [("Q5","2","SYS"), ("R55","1","SYS"), ("Q6","2","CHG_OD"),
                              ("Q2","1","GND"), ("U1","6","3V3_D"), ("J1","3","GND"),
                              ("J3","3","HP_L_P"), ("J4","4","GND")]:
            with self.subTest(ref=ref, pin=pin):
                bad = parts()
                bad[ref]["pinInfoMap"][pin]["net"] = net
                with self.assertRaisesRegex(ValueError, ref):
                    v04.check_nets(bad)

    def test_reject_low_stock_and_incomplete_evidence(self):
        with (DATA/"stock.csv").open(encoding="utf-8-sig") as f:
            rows = list(csv.DictReader(f))
        v04.check_stock(rows, parts())
        with self.assertRaises(ValueError):
            v04.check_stock(rows[:-1], parts())
        for qty in [1, 4]:
            row = next(r for r in rows if int(r["qty"]) == qty)
            n = max(200, qty*100) - 1
            with self.assertRaisesRegex(ValueError, row["code"]):
                v04.check_stock([dict(r, stock=str(n), boards=str(n//qty)) if r is row else r for r in rows], parts())

    def test_routed_geometry_and_source_digests(self):
        for script in ("measure.py", "file-digests.py"):
            subprocess.run([sys.executable, ROOT/"tools/eda/v04"/script], check=True, capture_output=True)
        geometry = v04.read(DATA/"geometry-audit.json")
        self.assertEqual(geometry["drill_vs_smd_box_hits"], [])
        self.assertEqual(geometry["smd_pads_screened"], 383)
        self.assertEqual(len(geometry["new_traces"]), 12)
        self.assertLessEqual(geometry["adc_pad_distance_mm"], 2.25)
