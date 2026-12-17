"""Exercise the V0.6 audio variant, source locks and connector tooling."""
import json
import math
import re
import subprocess
import sys
import unittest
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT/".agents/skills/portable-audiometer-hardware/scripts"
DATA = ROOT/"reports/hardware/v06"
sys.path.insert(0, str(SCRIPTS))
import verify_v06 as verify


def changed_parts():
    n = verify.read(ROOT / "hardware/exports/AudiometerLCEDA-Schematic.enet")
    return {p["props"]["Designator"]:p for p in n["components"].values()}


def tools(text):
    sizes = {k:float(val) for k,val in re.findall(r"^T(\d+)C([\d.]+)",text,re.M)}
    for row in text.splitlines():
        if re.fullmatch(r"T\d+", row):
            diameter = sizes[row[1:]]
        if row.startswith("X"):
            xy = [tuple(map(float,pt)) for pt in re.findall(r"X([\d.]+)Y([\d.]+)",row)]
            yield diameter, xy


class StereoRevision(unittest.TestCase):
    def test_confirm_locks_and_ancestry(self):
        actual = subprocess.check_output([sys.executable, SCRIPTS/"compare_locked.py",
                DATA/"before.json", DATA/"after.json", DATA/"locks.json"])
        result = json.loads(actual)
        self.assertTrue(result["pass"])
        self.assertEqual(len(result["checks"]),349)
        self.assertEqual(result, verify.read(DATA/"locks-result.json"))
        self.assertEqual(verify.read(DATA/"before.json"), verify.read(DATA.parent/"v051/after.json"))
        self.assertEqual(verify.read(DATA/"after.json")["board"]["outline"],
                         [[0,0,"L",0,2070,3090,2070,3090,0,0,0]])

    def test_out2_wiring_faults_rejected(self):
        for ref,pin,net in [("J7","3","HP_L_P"),("J7","4","TRS_R"),("U10","4","GND"),
                            ("U10","8","GND"),("C61","1","AC2_L"),("C62","2","DAC2_R"),
                            ("D9","1","TRS_L"),("R70","2","GND"),("R71","2","3V3_A"),
                            ("Q7","1","USB_PRESENT_N"),("Q7","3","GND"),("J4","5","TRS_R")]:
            with self.subTest(ref=ref, pin=pin):
                bad = changed_parts()
                bad[ref]["pinInfoMap"][pin]["net"] = net
                with self.assertRaises(ValueError):
                    verify.check_nets(bad)

    def test_limits_and_switch_control(self):
        for ref,code in [("R68","C95177"),("U10","C201663"),("R66","C14675"),("C61","C1591")]:
            bad = changed_parts()
            bad[ref]["props"]["Supplier Part"] = code
            with self.assertRaises(ValueError):
                verify.check_nets(bad)
        mapping = verify.read(ROOT/"hardware/hardware_pinmap.json")
        next(p for p in mapping["pins"] if p["gpio"]==48)["active_level"] = "low"
        with self.assertRaises(ValueError):
            verify.check_mapping(mapping,changed_parts())

    def test_btl_pairs_on_top(self):
        g = verify.read(DATA.parent/"trace-geometry.json")
        for side in "LR":
            pair = [g["HP_"+side+"_"+p] for p in "PN"]
            for path in pair:
                self.assertEqual(path["layers"],[1])
                self.assertEqual(path["width_mil"],[20])
            self.assertLess(abs(pair[0]["length_mm"]-pair[1]["length_mm"]),0.02)

    def test_connector_slots_and_locator_holes(self):
        with ZipFile(ROOT/"hardware/manufacturing/bench-draft/Gerber-and-drills-DRAFT.zip") as z:
            slots = [(dia,xy) for dia,xy in tools(z.read("Drill_PTH_Through.DRL").decode()) if len(xy)==2]
            holes = [xy[0] for dia,xy in tools(z.read("Drill_NPTH_Through.DRL").decode()) if abs(dia-1.2)<.001]
        self.assertEqual(len(holes),2)
        for x in [70.5504,76.5504]:
            self.assertLess(min(math.dist((x,26.416),p) for p in holes),0.002)
        jacks = [p for p in verify.read(DATA.parent/"pads.json") if p["ref"] in {"J3","J4","J7"}]
        self.assertEqual(len(jacks),15)
        for p in jacks:
            center = (p["x"]*.0254, p["y"]*.0254)
            ends = [(d,x,y) for d,(x,y) in slots if math.dist(center,[(a+b)/2 for a,b in zip(x,y)])<.003]
            self.assertEqual(len(ends),1)
            dia,x,y=ends[0]
            length,width = (1.30,.70) if p["ref"]=="J7" else (1.80,.90)
            self.assertAlmostEqual(dia,width,delta=.001)
            self.assertAlmostEqual(math.dist(x,y)+dia,length,delta=.001)
            self.assertAlmostEqual(x[1],y[1],delta=.001)
