"""Compile and run firmware logic on the host without opening any serial port."""
import argparse
import copy
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

import generate_pinmap as pins

ROOT = pins.ROOT
CASES = {
    "safety": ["components/safety/guard.c"],
    "panel": ["components/panel/panel_logic.c"],
    "codec": ["components/es8388/es8388.c"],
    "audio": ["components/audio_engine/audio_signal.c"],
    "bench": ["main/bench.c", "components/safety/guard.c", "components/audio_engine/audio_signal.c"],
}


def check_mapping():
    data = pins.read(pins.HARDWARE / "hardware_pinmap.json")
    nets = pins.read(pins.HARDWARE / "exports/AudiometerLCEDA-Schematic.enet")
    if pins.render(data, nets) != pins.HEADER.read_text(encoding="utf-8"):
        raise ValueError("Stale pin definitions")
    for field, value in [("gpio", 48), ("module_pad", 25), ("net", "WRONG")]:
        bad = copy.deepcopy(data)
        bad["pins"][0][field] = value
        try:
            pins.render(bad, nets)
        except ValueError:
            continue
        raise AssertionError(field)
    print("PASS: real pin map and 3 invalid mappings", flush=True)


def run():
    arg = argparse.ArgumentParser()
    arg.add_argument("--cc", default=os.environ.get("CC") or shutil.which("cc") or shutil.which("zig"))
    compiler = arg.parse_args().cc
    if not compiler:
        arg.error("Use --cc followed by the path to clang, gcc or zig")
    check_mapping()
    command = [compiler]
    if Path(compiler).stem.lower() == "zig":
        command.append("cc")
    options = ["-std=c11", "-DHOST_TEST", "-Wall", "-Wextra", "-Werror", "-Imain"]
    options += ["-Icomponents/" + d + "/include" for d in ("audio_engine", "es8388", "safety")]
    with tempfile.TemporaryDirectory() as temp:
        for case, sources in CASES.items():
            exe = Path(temp) / (case + (".exe" if os.name == "nt" else ""))
            subprocess.run(command + options + sources + ["tests/test_" + case + ".c", "-lm", "-o", exe],
                           check=True, cwd=ROOT)
            subprocess.run([exe], check=True, cwd=ROOT, timeout=30)


if __name__ == "__main__":
    run()
