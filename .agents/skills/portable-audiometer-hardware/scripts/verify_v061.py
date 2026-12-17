"""Offline V0.6.1 contract check against real schematic, pad, stock and CAM exports."""
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from zipfile import ZipFile
import csv
import hashlib
import json
import re
import sys


def require(condition, context):
    if not condition:
        raise ValueError(context)


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def gain_codes(half_db, digital=False):
    """Nominal register encoding only. Does not authorize or start playback."""
    require(type(half_db) is int and half_db >= 0, "invalid attenuation")
    steps = 0 if digital else min(30, half_db // 3)
    dac = half_db - 3 * steps
    require(dac <= 192, "attenuation out of range")
    return 30 - steps, dac


def check_mapping(mapping, parts):
    pins = mapping["pins"]
    gpios = {p["gpio"]: p for p in pins}
    module = parts["U4"]["pinInfoMap"]
    require(len(gpios) == len({p["module_pad"] for p in pins}) == len(pins), "duplicate GPIO/pad")
    expected = {0:"BOOT_N", 1:"PDM_DATA", 2:"PDM_CLK_SRC", 38:"OLED_SDA", 39:"OLED_SCL", 4:"RESP_N", 5:"I2S_BCLK_MCU", 6:"I2S_LRCK_MCU", 7:"I2S_DOUT_MCU",
                8:"PA_L_EN", 9:"STATUS_LED", 10:"BAT_ADC", 11:"I2C_SDA", 12:"I2C_SCL",
                13:"I2S_MCLK_MCU", 14:"PA_R_EN", 15:"USB_PRESENT_N", 16:"RGB_R_N", 17:"RGB_G_N",
                18:"RGB_B_N", 19:"USB_DN_MCU", 20:"USB_DP_MCU", 21:"CHG_N", 43:"UART0_TX",
                44:"UART0_RX", 47:"PGOOD_N"}
    require(set(gpios) == set(expected), "unexpected GPIO list")
    for gpio, net in expected.items():
        pin = gpios[gpio]
        pad = str(pin["module_pad"])
        actual = module[pad]
        require(pin["schematic_pin"] == "U4." + pad and pin["locked"] is True, net)
        require(actual["net"] == pin["net"] == net, net)
        require(pin["pin_name"] == actual["name"] == {43:"TXD0",44:"RXD0"}.get(gpio, f"IO{gpio}"), net)
    for gpio in [4, 15, 21, 47, 16, 17, 18, 8, 9, 14]:
        direction = "input" if gpio in [4,15,21,47] else "output"
        level = "high" if gpio in [8,9,14] else "low"
        require((gpios[gpio]["direction"], gpios[gpio]["active_level"]) == (direction, level), gpio)
    for gpio, mode in ((1,'input'),(2,'output'),(38,'open_drain'),(39,'open_drain')):
        require(gpios[gpio]['direction']==mode, gpio)
    require(mapping["revision"] == "Hardware V0.6.1", "pinmap revision")
    require(module["25"]["name"] == "IO48" and not module["25"]["net"], "U4.25 GPIO48 must be NC")
    display, mic = mapping['oled'], mapping['microphone']
    require(display['address_7bit']=='0x3C' and display['bus']=='I2C1' and display['vcc_v']==3
            and (display['sda'],display['scl'])==(38,39) and display['refresh_during_stimulus'] is False, 'display')
    require(mic['bus']=='I2S0 PDM RX' and mic['default_enabled'] is False and mic['edge']=='rising'
            and (mic['data'],mic['clk'])==(1,2) and mic['clock_hz']==48000*mic['decimation']==3072000, 'mic')
    response = mapping["response"]
    require(response["gpio"] == 4 and response["indicator"] == "D4" and response["led_gpio"] == 9
            and gpios[9]["hardware_role"] == "RESP_LED" and response["trigger_on_play"] is False
            and response["event"] == "VALID_RESPONSE_ONLY", "D4 must follow valid responses only")
    require(gpios[10]["multiplexing"] == "ADC1_CH9" and gpios[10]["direction"] == "analog_input", "ADC1")
    require(mapping["adc"]["source"] == "BAT" and mapping["charge_led"]["mcu_driven"] is False,
            "battery and charge indicator")


REMOVED_PARTS = {"U10", "Q7", "R70", "R71", "C63"}
REMOVED_NETS = {"SW2_L", "SW2_R", "HP2_REQ", "HP2_EN"}


def check_nets(parts):
    require(not REMOVED_PARTS.intersection(parts), "removed OUT2 components still present")
    require(not parts["U4"]["pinInfoMap"]["25"]["net"], "U4.25 GPIO48 must be NC")
    pairs = {
        "MIC1":"MIC_VDD GND PDM_CLK PDM_DATA GND GND GND GND",
        "R61":"PDM_CLK_SRC PDM_CLK", "R62":"PDM_CLK_SRC GND", "R63":"3V3_D MIC_VDD",
        "C57":"3V3_D GND", "C58":"MIC_VDD GND", "D7":"MIC_VDD GND",
        "DS1":"GND OLED_3V0 OLED_SCL OLED_SDA", "U9":"3V3_D GND 3V3_D - OLED_3V0",
        "C59":"3V3_D GND", "C60":"OLED_3V0 GND", "R64":"OLED_3V0 OLED_SCL", "R65":"OLED_3V0 OLED_SDA",
        "U1":"BAT_NTC BAT BAT GND GND GND PGOOD_N GND CHG_OD SYS SYS CHG_ILIM VBUS_PROTECTED - - CHG_ISET GND",
        "R1":"CHG_ISET GND", "R2":"CHG_ILIM GND", "J1":"BAT GND BAT_NTC", "SW1":"GND PWR_GATE -",
        "R4":"SYS PWR_GATE", "Q3":"PWR_GATE SYS SYS_SW", "Q5":"PWR_GATE BAT BAT_SENSE_SW",
        "R53":"BAT_SENSE_SW BAT_ADC", "R54":"BAT_ADC GND", "C56":"BAT_ADC GND",
        "R55":"3V3_D PGOOD_N", "R56":"3V3_D CHG_N", "Q6":"3V3_D CHG_N CHG_OD",
        "R60":"CHG_A SYS", "D6":"CHG_A CHG_OD", "D5":"LED_RED_K 3V3_D LED_GREEN_K LED_BLUE_K",
        "R57":"RGB_R_N LED_RED_K", "R58":"LED_GREEN_K RGB_G_N", "R59":"LED_BLUE_K RGB_B_N",
        "SW4":"RESP_N RESP_N GND GND", "R50":"3V3_D RESP_N", "R51":"RESP_N RESP_EXT",
        "J5":"RESP_EXT GND", "R52":"STATUS_LED LED_A", "D4":"LED_A GND",
        "Q1":"VBUS_PROTECTED GND SD_L", "Q2":"VBUS_PROTECTED GND SD_R",
        "Q4":"VBUS_PROTECTED GND USB_PRESENT_N", "R20":"3V3_D USB_PRESENT_N",
        "F1":"VBUS_RAW VBUS_PROTECTED", "R3":"VBUS_PROTECTED GND", "C1":"VBUS_PROTECTED GND",
        "D1":"VBUS_PROTECTED GND", "C13":"3V3_A GND", "C26":"3V3_A GND", "C27":"3V3_A GND", "C28":"3V3_A GND"
    }
    pairs.update({
        "U5": ("I2S_MCLK 3V3_D 3V3_D GND I2S_BCLK I2S_DOUT I2S_LRCK - - CODEC_VREF "
               "DAC_R DAC_L GND DAC2_R DAC2_L 3V3_A 3V3_A GND CODEC_ADCVREF CODEC_VMID "
               "- - - - - GND I2C_SDA I2C_SCL GND"),
        "U8":"AUD_5V GND AUD_5V - 3V3_A",
    })
    # Pin numbers on these three jacks are sparse. No switch contact may be grounded.
    jacks = {"J7":{"2":"TRS_R", "3":"GND", "4":"TRS_L"}}
    for i, ear in enumerate(("L", "R")):
        jacks[f"J{3+i}"] = {"2":f"HP_{ear}_P", "3":"-", "4":"-", "5":"-", "6":f"HP_{ear}_N", "7":"-"}
        base = 30 + i * 10
        pairs[f"U{6+i}"] = f"SD_{ear} BP_{ear} AIN_{ear}_P AIN_{ear}_N VO_{ear}_P AUD_5V GND VO_{ear}_N GND"
        for offset, pair in enumerate(("PA_@_EN SD_@", "SD_@ GND", "GND AC_@_P", "ACOUT_@_P AIN_@_P",
                                       "DAC_@ AC_@_N", "ACOUT_@_N AIN_@_N", "AIN_@_N VO_@_P",
                                       "AIN_@_P VO_@_N", "VO_@_N HP_@_N", "VO_@_P HP_@_P")):
            pairs[f"R{base+offset}"] = pair.replace("@", ear)
        pairs[f"C{base}"] = f"GND BP_{ear}"
        pairs[f"C{base+1}"] = f"AC_{ear}_P ACOUT_{ear}_P"
        pairs[f"C{base+2}"] = f"AC_{ear}_N ACOUT_{ear}_N"
        pairs[f"C{61+i}"] = f"DAC2_{ear} AC2_{ear}"
        pairs[f"R{66+i}"] = f"AC2_{ear} GND"
        pairs[f"R{68+i}"] = f"AC2_{ear} TRS_{ear}"
        pairs[f"D{8+i}"] = f"TRS_{ear} GND"

    expected = {ref:{str(i):net for i, net in enumerate(nets.split(), 1)} for ref, nets in pairs.items()}
    expected.update(jacks)
    for ref, pins in expected.items():
        actual = parts[ref]["pinInfoMap"]
        require(set(actual) == set(pins), f"{ref} pin numbers")
        for pin, net in pins.items():
            require((actual[pin]["net"] or "-") == net, f"{ref}.{pin} expected {net}")

    # Check complete endpoint sets as well as expected pins. A stray third device on
    # a floating output or a pull-up on an inhibit signal is a safety fault.
    endpoints = defaultdict(set)
    for ref, part in parts.items():
        for num, pin in part["pinInfoMap"].items():
            endpoints[pin["net"]].add(f"{ref}.{num}")
    require(not REMOVED_NETS.intersection(endpoints), "obsolete OUT2 nets")
    expected["U4"] = {"8":"USB_PRESENT_N", "12":"PA_L_EN", "22":"PA_R_EN"}
    for net in ("USB_PRESENT_N", "VBUS_PROTECTED", "3V3_A", "PA_L_EN", "PA_R_EN", "SD_L", "SD_R",
                "VO_L_P", "VO_R_P", "VO_L_N", "VO_R_N", "HP_L_P", "HP_R_P", "HP_L_N", "HP_R_N",
                "DAC_L", "DAC_R", "DAC2_L", "DAC2_R", "AC2_L", "AC2_R", "TRS_L", "TRS_R"):
        wanted = {f"{ref}.{pin}" for ref,pins in expected.items() for pin,name in pins.items() if name == net}
        require(endpoints[net] == wanted, f"{net} unexpected endpoints {sorted(endpoints[net] ^ wanted)}")
    codes = {"C51928215":"MIC1", "C5248080":"DS1", "C963429":"U9",
             "C318691":"C4 C5 C7 C8 C9 C20 C28 C29 C33 C43 C50 C51",
             "C54313":"U1", "C2913201":"U4", "C365736":"U5", "C202146":"U6 U7",
             "C309282":"J3 J4", "C2939180":"J7", "C30242":"C61 C62",
             "C21190":"R66 R67", "C22859":"R68 R69", "C96512":"D8 D9",
             "C95177":"R32 R34 R38 R39 R42 R44 R48 R49", "C105575":"R33 R35 R43 R45",
             "C1623":"C31 C32 C41 C42", "C2862740":"U8", "C15127":"Q3 Q5", "C8545":"Q1 Q2 Q4 Q6",
             "C126358":"R1 R2 R60", "C14675":"R3 R4 R53 R54", "C1591":"C26 C27 C56",
             "C98220":"R20 R31 R36 R37 R41 R46 R47 R55 R56", "C106264":"F1", "C2925443":"D1",
             "C965840":"D5", "C2286":"D6", "C22548":"R30 R40 R57", "C23138":"R58 R59"}
    for code, refs in codes.items():
        for ref in refs.split():
            require(parts[ref]["props"]["Supplier Part"] == code, ref + " part mismatch")
    for ref in ("C61", "C62"):
        props = parts[ref]["props"]
        require(props["Manufacturer Part"] == "TLJB227M006R0500" and props["Value"] == "220uF"
                and props["Voltage Rating"] == "6.3V", f"{ref} coupling capacitor")


def check_stock(rows, parts):
    expected = defaultdict(set)
    for ref, part in parts.items():
        expected[part["props"]["Supplier Part"]].add(ref)
    require(len(rows) == len(expected) and {r["code"] for r in rows} == set(expected), "stock coverage")
    for row in rows:
        code = row["code"]
        qty, stock = int(row["qty"]), int(row["stock"])
        require(sorted(row["refs"].split(",")) == sorted(expected[code]) and qty == len(expected[code]), code)
        for ref in expected[code]:
            # The AO3401A schematic library entry lacks a Manufacturer Part field.
            mpn = "AO3401A" if code == "C15127" else parts[ref]["props"]["Manufacturer Part"]
            require(row["name"] == mpn, f"{code} stock MPN {ref}")
        require(float(row["price"]) > 0, code + " price")
        require(row["status"] == "PASS" and stock >= max(200, 100 * qty) and
                int(row["boards"]) == stock // qty, code + " low inventory or stale coverage")
        require(re.fullmatch(r"https://item[.]szlcsc[.]com/\d+[.]html", row["source"])
                and datetime.fromisoformat(row["when"]).tzinfo, code + " stock evidence")


def check_audio(audio, mapping):
    require(audio["revision"] == mapping["revision"], "audio revision")
    require(audio["playback_port"] == "I2S1" and audio["microphone"] == mapping["microphone"], "I2S allocation")
    fmt = audio["serial_audio"]
    require([fmt[k] for k in ("fs_hz","valid_bits","slot_bits","bclk_hz","mclk_hz")] ==
            [48000,24,32,3072000,12288000] and audio["external_pga"] is False
            and audio["i2c"]["address_7bit"] == "0x10", "audio configuration")
    require(audio["human_use"] is False and audio["calibrated_max_output_db_hl"] is None, "unverified calibration")
    require(audio["mute"]["amplifier_shutdown_level"] == "low", "BTL shutdown polarity")
    for i, ear in enumerate(("L", "R")):
        route = audio["route"][i]
        jack = f"J{i+3}"
        require(route["ear"] == ear and route["dac"] == f"U5.{12-i} {ear}OUT1"
                and route["amplifier"] == f"U{i+6}" and route["enable_gpio"] == (8,14)[i]
                and route["enable_net"] == f"PA_{ear}_EN" and route["tip"] == f"{jack}.6 HP_{ear}_N"
                and route["sleeve"] == f"{jack}.2 HP_{ear}_P", jack + " BTL route")
    hp = audio["headphone_output"]
    require([hp[k] for k in ("jack","tip","ring","sleeve")] == ["J7","TRS_L","TRS_R","GND"], "J7 TRS route")
    require(hp["left_path"] == ["U5.15","DAC2_L","C61","AC2_L","R68","TRS_L","J7.4"]
            and hp["right_path"] == ["U5.14","DAC2_R","C62","AC2_R","R69","TRS_R","J7.2"],
            "J7 passive signal chain")
    check_mute_policy(hp, audio["mute"]["usb_hardware_mute"], "request_gpio")


def check_mute_policy(hp, inhibit, gpio_key):
    require(inhibit["OUT1_BTL"] is True and inhibit["OUT2_TRS"] is False, "USB hardware mute coverage")
    require(hp[gpio_key] is None and hp["switch"] is None and hp["usb_hardware_mute"] is False
            and hp["mute_control"] == "ES8388_I2C", "J7 has no hardware mute")
    require([hp[k] for k in ("tip_pad","ring_pad","sleeve_pad")] == [4,2,3], "J7 contact mapping")
    require(hp["coupling_lcsc"] == "C30242" and hp["coupling_mpn"] == "TLJB227M006R0500"
            and hp["coupling_uF"] == 220 and hp["coupling_rating_v"] == 6.3
            and hp["series_ohm"] == 10 and hp["bleed_ohm"] == 1000, "J7 passive network")


def check_bom(path, parts):
    seen = set()
    with path.open(encoding="utf16", newline="") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            refs = row["Designator"].split(",")
            require(len(refs) == int(row["Quantity"]), row["Designator"] + " quantity")
            for ref in refs:
                require(ref in parts and ref not in seen, ref + " BOM identity")
                seen.add(ref)
                props = parts[ref]["props"]
                require(row["Supplier Part"] == props["Supplier Part"] and
                        row["Footprint"] == props["FootprintName"], ref + " BOM part")
    require(seen == set(parts), str(path) + " BOM coverage")


def check_board(parts, inventory, pads):
    require(set(inventory) == set(parts) and len(pads) == 466, "PCB inventory")
    by_ref = defaultdict(list)
    for pad in pads:
        ref, num = pad["ref"], pad["num"]
        by_ref[ref].append(pad)
        require(ref in parts and num in parts[ref]["pinInfoMap"], f"{ref}.{num} unknown pad")
        require((pad["net"] or "") == (parts[ref]["pinInfoMap"][num]["net"] or ""), f"{ref}.{num} pad net")
    for ref, part in parts.items():
        props, pcb = part["props"], inventory[ref]
        require(pcb["device"] == props["Device"] and pcb["footprint_id"] == props["Footprint"]
                and pcb["code"] == props["Supplier Part"] and pcb["footprint"] == props["FootprintName"],
                ref + " PCB identity")
        actual = by_ref[ref]
        require(pcb["pads"] == len(actual) and {p["num"] for p in actual} == set(part["pinInfoMap"])
                and all(p["layer"] in (12, pcb["layer"]) for p in actual), ref + " pad coverage")
    for jack, angle, count in (("J3",0,6),("J4",0,6),("J7",180,3)):
        item = inventory[jack]
        require((item["angle"], item["layer"], item["pads"]) == (angle, 1, count)
                and all(p["layer"] == 12 for p in by_ref[jack]), jack + " right-angle through-hole jack")
    require(all(inventory[r]["layer"] == 1 for r in ("D4","D5","D6")), "indicator side")
    require(all(inventory[r]["layer"] == 2 for r in "MIC1 DS1 U9 D7 C57 C58 C59 C60 R61 R62 R63 R64 R65".split()), "rear")
    require(all(inventory[r]["layer"] == 1 for r in ("C61", "C62")), "C61/C62 top-side assembly")
    sw = inventory["SW4"]
    require((sw["code"],sw["layer"],sw["x_mil"],sw["y_mil"],sw["angle"]) ==
            ("C318889",2,2240,1070,180), "SW4 screen-side assembly")


def check_native(hw, reports, rev):
    native = read(reports/"pcb-reopened.json")
    pcb = hw / "eda/AudiometerLCEDA-Bench-V01/pcb/PCB1.epcb2"
    require(hashlib.sha256(pcb.read_bytes()).hexdigest().upper() == native["pcbSha256"], "stale PCB report")
    require((native["pages"],native["partCount"],native["padCount"]) == (8,146,466)
            and not native["conflicts"], "reopened project counts/conflicts")
    pours = native["copper"]
    require({p["layer"] for p in pours if p["regions"]} == {1,15,16,2}
            and {p["net"] for p in pours if p["layer"] == 15} == {"GND"}, "rebuilt copper/L2")
    # EDA exports can differ in filename case across hosts. Reject ambiguous reports.
    erc_paths = [p for p in rev.iterdir() if p.name.lower() == "erc.json"]
    drc_paths = [p for p in rev.iterdir() if p.name.lower() == "drc.json"]
    require(len(erc_paths) == len(drc_paths) == 1, "missing or ambiguous ERC/DRC")
    erc, drc = read(erc_paths[0]), read(drc_paths[0])
    require(erc == native["schematicCheck"] and all(w["type"] == "warn" for w in erc), "ERC")
    require(drc == native["drc"] and drc["state"] == "passed" and drc["totalCount"] == 0
            and drc["failedItems"] == 0 and not drc["violations"] and drc["groups"]
            and all(g["count"] == 0 for g in drc["groups"]) and native["ratlines"]["total"] == 0,
            "DRC/ratlines")
    return native


def check_cam(hw, reports, native):
    gerber = read(reports/"gerber-audit.json")
    require(all(gerber[s+"_silk_on_mask_opening_pixels"] == 0 for s in ["top","bottom"]), "silk")
    antenna = gerber["layer_copper_pixels_in_antenna"]
    require(set(antenna) == {"GTL","G1","G2","GBL"} and not any(antenna.values())
            and not gerber["pads_without_metal"] and not gerber["split_nets"]
            and not gerber["multiple_nets_on_one_region"] and gerber["btl_distinct_from_ground_and_each_other"]
            and not gerber["unassigned_regions_pixel_area"], "CAM")
    require(gerber["pads_sampled"] == native["padCount"] and gerber["via_count"] == native["viaCount"] > 0,
            "CAM pad/via coverage")
    with ZipFile(hw/"manufacturing/bench-draft/Gerber-and-drills-DRAFT.zip") as z:
        require(z.testzip() is None and {".GTL",".G1",".G2",".GBL",".GKO",".GTS",".GBS",
                ".GTP",".GBP",".GBO",".GTO",".DRL"} <= {Path(n).suffix for n in z.namelist()}, "two-sided CAM")


def verify(root):
    hw = root / "hardware"
    reports = root / "reports/hardware"
    rev = reports/"v061"
    components = read(hw/"exports/AudiometerLCEDA-Schematic.enet")["components"]
    parts = {p["props"]["Designator"]:p for p in components.values()}
    require(len(parts) == len(components) == 146, "schematic part count or duplicate ref")
    mapping = read(hw / "hardware_pinmap.json")
    check_mapping(mapping, parts)
    check_nets(parts)
    require(mapping == read(hw/"pin-map.json"), "pin-map alias")
    with (hw/"gpio.csv").open(encoding="utf-8-sig") as f:
        gpio = list(csv.DictReader(f))
    require(len(gpio) == len(mapping["pins"]) and all(str(pin[k]) == val for row,pin in zip(gpio,mapping["pins"])
            for k,val in row.items()), "gpio.csv stale")
    require(mapping["response"]["switch"] == "SW4" and mapping["response"]["face"] == "OLED", "SW4 mapping")
    check_audio(read(hw/"audio-interface.json"), mapping)
    spec = read(hw/"design-spec.json")
    require(spec["revision"] == mapping["revision"], "design spec revision")
    locked = spec["locked"]
    check_mute_policy(locked["headphone_output"], locked["usb_force_mute"], "enable_gpio")
    check_bom(hw/"exports/AudiometerLCEDA-Schematic.csv", parts)
    with (rev/"stock.csv").open(encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    check_stock(rows, parts)
    require(len(rows) == 48, "stock code count")
    native = check_native(hw, reports, rev)
    pads = read(reports/"pads.json")
    check_board(parts, read(rev/"pcb-inventory.json"), pads)
    check_bom(hw/"manufacturing/bench-draft/BOM.csv", parts)
    check_cam(hw, reports, native)
    locks = read(rev/"locks.json")
    results = read(rev/"locks-result.json")
    after = read(rev/"after.json")
    require(set(after["parts"]) == set(parts), "snapshot component coverage")
    pad_nets = defaultdict(list)
    for p in pads:
        if p["net"]:
            pad_nets[p["net"]].append(p["ref"] + "." + p["num"])
    require(after["nets"] == {k:sorted(v) for k,v in pad_nets.items()}, "snapshot pad nets")
    for section in ("nets", "tracks", "vias"):
        require(not REMOVED_NETS.intersection(after[section]), f"obsolete OUT2 {section}")
    require(read(rev/"before.json") == read(reports/"v06/after.json"), "revision baseline")
    require(results["pass"] is True and len(set(locks)) == len(locks) == 371
            and [c["path"] for c in results["checks"]] == locks
            and all(c["pass"] is True for c in results["checks"]), "locked snapshot report")
    return dict(checked_gpios=len(gpio), stock_codes=len(rows), minimum_sets=min(int(r["boards"]) for r in rows),
                parts=len(parts), pads=native["padCount"], pages=native["pages"], locks=len(locks),
                erc_groups=[w["rule"] for w in native["schematicCheck"]],
                scope="offline snapshot only", manufacturing="BLOCKED")


if __name__ == "__main__":
    print(json.dumps(verify(Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()), indent=2))
