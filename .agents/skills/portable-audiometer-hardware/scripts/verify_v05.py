"""Offline V0.5 contract check against real schematic, pad, stock and CAM exports."""
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from zipfile import ZipFile
import csv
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


def check_nets(parts):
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
        "Q4":"VBUS_PROTECTED GND USB_PRESENT_N"
    }
    for ref, nets in pairs.items():
        for i, net in enumerate(nets.split(), 1):
            require((parts[ref]["pinInfoMap"][str(i)]["net"] or "-") == net, f"{ref}.{i} expected {net}")
    for i, ear in enumerate(("L", "R")):
        jack = f"J{3+i}"
        amplifier = f"U{6+i}"
        for tip, sign, pin, n in [("3","N","8",38), ("4","P","5",39)]:
            out = f"HP_{ear}_{sign}"
            feed = f"VO_{ear}_{sign}"
            link = f"R{n+10*i}"
            endpoints = {(r,k) for r,p in parts.items() for k,v in p["pinInfoMap"].items() if v["net"] == out}
            require(endpoints == {(jack,tip),(link,"2")}, f"{jack}.{tip} output endpoints")
            require(parts[amplifier]["pinInfoMap"][pin]["net"] == parts[link]["pinInfoMap"]["1"]["net"]
                    == feed, f"{amplifier}.{pin} feed")
        require(all(not parts[jack]["pinInfoMap"][p]["net"] for p in ("5","6","7")), jack + " contacts")
    codes = {"C51928215":"MIC1", "C5248080":"DS1", "C963429":"U9",
             "C318691":"C4 C5 C7 C8 C9 C20 C28 C29 C33 C43 C50 C51",
             "C54313":"U1", "C2913201":"U4", "C365736":"U5", "C202146":"U6 U7",
             "C48982471":"J3 J4", "C15127":"Q3 Q5", "C8545":"Q1 Q2 Q4 Q6",
             "C126358":"R1 R2 R60", "C14675":"R4 R53 R54", "C1591":"C56", "C98220":"R55 R56",
             "C965840":"D5", "C2286":"D6", "C22548":"R57", "C23138":"R58 R59"}
    for code, refs in codes.items():
        for ref in refs.split():
            require(parts[ref]["props"]["Supplier Part"] == code, ref + " part mismatch")


def check_stock(rows, parts):
    expected = defaultdict(set)
    for ref, part in parts.items():
        expected[part["props"]["Supplier Part"]].add(ref)
    require(len(rows) == len(expected) and {r["code"] for r in rows} == set(expected), "stock coverage")
    for row in rows:
        code = row["code"]
        qty, stock = int(row["qty"]), int(row["stock"])
        require(set(row["refs"].split(",")) == expected[code] and qty == len(expected[code]), code)
        require(row["status"] == "PASS" and stock >= max(200, 100 * qty) and
                int(row["boards"]) == stock // qty, code + " low inventory or stale coverage")
        require(re.fullmatch(r"https://item[.]szlcsc[.]com/\d+[.]html", row["source"])
                and datetime.fromisoformat(row["when"]).tzinfo, code + " stock evidence")


def verify(root):
    hw = root / "hardware"
    reports = root / "reports/hardware"
    parts = {p["props"]["Designator"]:p for p in read(hw/"exports/AudiometerLCEDA-Schematic.enet")["components"].values()}
    mapping = read(hw / "hardware_pinmap.json")
    check_mapping(mapping, parts)
    check_nets(parts)
    require(mapping == read(hw/"pin-map.json"), "pin-map alias")
    with (hw/"gpio.csv").open(encoding="utf-8-sig") as f:
        gpio = list(csv.DictReader(f))
    require(len(gpio) == len(mapping["pins"]) and all(str(pin[k]) == val for row,pin in zip(gpio,mapping["pins"])
            for k,val in row.items()), "gpio.csv stale")
    audio = read(hw/"audio-interface.json")
    require(audio["playback_port"]=="I2S1" and audio["microphone"]==mapping["microphone"], "I2S allocation")
    fmt = audio["serial_audio"]
    require([fmt[k] for k in ("fs_hz","valid_bits","slot_bits","bclk_hz","mclk_hz")] ==
            [48000,24,32,3072000,12288000] and audio["external_pga"] is False
            and audio["i2c"]["address_7bit"] == "0x10", "audio configuration")
    with (reports / "v05/stock.csv").open(encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    check_stock(rows, parts)
    inventory = read(reports/"v051/pcb-inventory.json")
    require(all(inventory[r]["layer"] == 1 for r in ("D4","D5","D6")), "indicator side")
    gerber = read(reports/"gerber-audit.json")
    require(all(gerber[s+"_silk_on_mask_opening_pixels"] == 0 for s in ["top","bottom"]), "silk")
    require(not any(gerber["layer_copper_pixels_in_antenna"].values()) and not gerber["pads_without_metal"]
            and not gerber["split_nets"] and not gerber["multiple_nets_on_one_region"]
            and gerber["btl_distinct_from_ground_and_each_other"] and not gerber["unassigned_regions_pixel_area"], "CAM")
    require(all(inventory[r]["layer"]==2 for r in "MIC1 DS1 U9 D7 C57 C58 C59 C60 R61 R62 R63 R64 R65".split()), "rear")
    require(len(inventory)==137 and gerber["pads_sampled"]==445 and gerber["via_count"]==259, "revision")
    sw = inventory["SW4"]
    require((sw["code"],sw["layer"],sw["x_mil"],sw["y_mil"],sw["angle"]) ==
            ("C318889",2,2240,1070,180), "SW4 screen-side assembly")
    require(mapping["response"]["switch"]=="SW4" and mapping["response"]["face"]=="OLED", "SW4 mapping")
    with ZipFile(hw/"manufacturing/bench-draft/Gerber-and-drills-DRAFT.zip") as z:
        require({".GTP",".GBP",".GBO",".GTO"} <= {Path(n).suffix for n in z.namelist()}, "two-sided CAM")
    erc = read(reports/"v051/ERC.json")
    drc = read(reports/"v051/DRC.json")
    native = read(reports/"pcb-reopened.json")
    require(erc == native["schematicCheck"] and all(w["type"] == "warn" for w in erc), "ERC")
    require(drc == native["drc"] and drc["state"] == "passed" and drc["totalCount"] == 0
            and native["ratlines"]["total"] == 0, "DRC/ratlines")
    return dict(checked_gpios=len(gpio), stock_codes=len(rows), minimum_sets=min(int(r["boards"]) for r in rows),
                erc_groups=[w["rule"] for w in erc], scope="offline snapshot only", manufacturing="BLOCKED")


if __name__ == "__main__":
    print(json.dumps(verify(Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()), indent=2))
