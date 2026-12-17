"""Exercise V0.6.1 and preserve historical V0.6 switch regression coverage."""
from copy import deepcopy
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
import verify_v06 as legacy
import verify_v061 as verify


def changed_parts():
    n = verify.read(ROOT / "hardware/exports/AudiometerLCEDA-Schematic.enet")
    return {p["props"]["Designator"]:p for p in n["components"].values()}


def historical_switch_fixture():
    """Test fixture only. Rehydrate V0.6 nets from the saved pre-change board."""
    snapshot = legacy.read(DATA / "after.json")
    old = changed_parts()
    for ref, count in {"U10":10, "Q7":3, "R70":2, "R71":2, "C63":2}.items():
        old[ref] = {"props":{}, "pinInfoMap":{str(i+1):{} for i in range(count)}}
    for ref, part in old.items():
        part["props"]["Supplier Part"] = snapshot["parts"][ref][0]
        for pin in part["pinInfoMap"].values():
            pin["net"] = ""
    for net, endpoints in snapshot["nets"].items():
        for endpoint in endpoints:
            ref, pin = endpoint.split(".")
            old[ref]["pinInfoMap"][pin]["net"] = net
    return old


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

    def test_historical_switch_wiring_faults(self):
        legacy.check_nets(historical_switch_fixture())
        for ref,pin,net in [("J7","3","HP_L_P"),("J7","4","TRS_R"),("U10","4","GND"),
                            ("U10","8","GND"),("C61","1","AC2_L"),("C62","2","DAC2_R"),
                            ("D9","1","TRS_L"),("R70","2","GND"),("R71","2","3V3_A"),
                            ("Q7","1","USB_PRESENT_N"),("Q7","3","GND"),("J4","5","TRS_R")]:
            with self.subTest(ref=ref, pin=pin):
                bad = historical_switch_fixture()
                bad[ref]["pinInfoMap"][pin]["net"] = net
                with self.assertRaises(ValueError):
                    legacy.check_nets(bad)

    def test_historical_switch_control(self):
        for ref,code in [("R68","C95177"),("U10","C201663"),("R66","C14675"),("C61","C1591")]:
            bad = historical_switch_fixture()
            bad[ref]["props"]["Supplier Part"] = code
            with self.assertRaises(ValueError):
                legacy.check_nets(bad)
        mapping = verify.read(ROOT/"hardware/hardware_pinmap.json")
        # Only for this historical polarity test. Production mapping must omit GPIO48.
        mapping["revision"] = "Hardware V0.6"
        request = dict(gpio=48, module_pad=25, net="HP2_REQ", direction="output", active_level="high",
                       hardware_role="OUT2_SWITCH_REQUEST", schematic_pin="U4.25", pin_name="IO48", locked=True)
        mapping["pins"].append(request)
        old = historical_switch_fixture()
        legacy.check_mapping(mapping,old)
        request["active_level"] = "low"
        with self.assertRaises(ValueError):
            legacy.check_mapping(mapping,old)

    def test_passive_revision_ancestry(self):
        current = DATA.parent/"v061"
        actual = subprocess.check_output([sys.executable, SCRIPTS/"compare_locked.py",
                current/"before.json", current/"after.json", current/"locks.json"])
        result = json.loads(actual)
        self.assertTrue(result["pass"])
        self.assertEqual(len(result["checks"]), 371)
        self.assertEqual(result, verify.read(current/"locks-result.json"))
        self.assertEqual(verify.read(current/"before.json"), verify.read(DATA/"after.json"))
        after = verify.read(current/"after.json")
        self.assertEqual(after["board"], verify.read(DATA/"after.json")["board"])
        for ear, cap, bleed, series in (("L",61,66,68), ("R",62,67,69)):
            self.assertCountEqual(after["nets"]["AC2_"+ear], [f"C{cap}.2", f"R{bleed}.1", f"R{series}.1"])
        geometry = verify.read(DATA/"geometry-audit.json")
        self.assertEqual(geometry["smd_pads_screened"], 451)
        self.assertEqual(len(geometry["new_traces"]), 10)
        self.assertEqual(geometry["drill_vs_smd_box_hits"], [])

    def test_out2_wiring_faults_rejected(self):
        for ref, pin, net in [("J7","3","HP_L_P"), ("J7","4","TRS_R"), ("J4","5","TRS_R"),
                              ("C61","1","AC2_L"), ("C62","2","DAC2_R"), ("D9","1","TRS_L"),
                              ("R66","2","3V3_A"), ("R67","1","AC2_L"), ("R68","1","SW2_L"),
                              ("R69","1","DAC2_R"), ("R69","2","HP_R_N"), ("U4","25","HP2_REQ"),
                              ("U4","30","AC2_R"), ("U4","30","HP2_EN"), ("U4","30","TRS_L")]:
            with self.subTest(ref=ref,pin=pin,net=net):
                bad = changed_parts()
                bad[ref]["pinInfoMap"][pin]["net"] = net
                with self.assertRaises(ValueError):
                    verify.check_nets(bad)

    def test_passive_parts_and_gpio48(self):
        for ref, code in [("R68","C95177"), ("R66","C14675"), ("C61","C1591"), ("C62","C51018331")]:
            bad = changed_parts()
            bad[ref]["props"]["Supplier Part"] = code
            with self.assertRaisesRegex(ValueError, ref):
                verify.check_nets(bad)
        old = historical_switch_fixture()
        for ref in ("U10", "Q7", "R70", "R71", "C63"):
            bad = changed_parts()
            bad[ref] = old[ref]
            with self.assertRaisesRegex(ValueError, "removed OUT2"):
                verify.check_nets(bad)
        mapping = verify.read(ROOT/"hardware/hardware_pinmap.json")
        bad = changed_parts()
        bad["U4"]["pinInfoMap"]["25"]["net"] = "HP2_REQ"
        with self.assertRaisesRegex(ValueError, "GPIO48"):
            verify.check_mapping(mapping, bad)
        mapping["pins"].append(dict(gpio=48, module_pad=25))
        with self.assertRaisesRegex(ValueError, "GPIO list"):
            verify.check_mapping(mapping, changed_parts())

    def test_usb_mute_scope_and_passive_values(self):
        mapping = verify.read(ROOT/"hardware/hardware_pinmap.json")
        audio = verify.read(ROOT/"hardware/audio-interface.json")
        verify.check_audio(audio, mapping)
        for key, value in (("switch","U10"), ("request_gpio",48), ("usb_hardware_mute",True),
                           ("mute_control","GPIO"), ("coupling_uF",330), ("coupling_lcsc","C51018331"),
                           ("series_ohm",0), ("bleed_ohm",100000), ("sleeve","HP_L_P"),
                           ("tip_pad",2), ("coupling_rating_v",3), ("left_path",["U5.15","J7.4"])):
            bad = deepcopy(audio)
            bad["headphone_output"][key] = value
            with self.assertRaises(ValueError):
                verify.check_audio(bad, mapping)
        for route in ("OUT1_BTL", "OUT2_TRS"):
            bad = deepcopy(audio)
            bad["mute"]["usb_hardware_mute"][route] = route == "OUT2_TRS"
            with self.assertRaisesRegex(ValueError, "USB hardware mute"):
                verify.check_audio(bad, mapping)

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
