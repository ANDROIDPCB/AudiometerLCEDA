"""Windows VS Code task entry point. Only an explicit flash task writes hardware."""
import argparse
import os
from pathlib import Path
import re
import subprocess
import sys

PROJECT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["build", "test", "menuconfig", "flash", "monitor"])
    parser.add_argument("port", nargs="?")
    args = parser.parse_args()
    if args.action in ("flash", "monitor"):
        if not re.fullmatch(r"COM[1-9]\d*", args.port or "", re.I):
            parser.error("Pass the verified COM port, for example COM7")
    elif args.port:
        parser.error("Unexpected port")
    root = Path(sys.prefix).parent
    sdk = root / "esp-idf-v5.5.7"
    if not (sdk / "tools/idf.py").is_file():
        parser.error("Run with the ESP-IDF 5.5.7 virtual environment in the SDK directory")
    os.chdir(PROJECT)
    os.environ.update(IDF_PATH=str(sdk), IDF_TOOLS_PATH=str(root / "tools"),
                      IDF_PYTHON_ENV_PATH=sys.prefix, IDF_TARGET="esp32s3",
                      IDF_COMPONENT_MANAGER="0", IDF_CCACHE_ENABLE="0", PYTHONUTF8="1")
    if args.action == "test":
        zig = root / "venv/Lib/site-packages/ziglang/zig.exe"
        os.environ.update(ZIG_GLOBAL_CACHE_DIR=str(root / "zig-cache"),
                          ZIG_LOCAL_CACHE_DIR=str(root / "zig-local"))
        return subprocess.call([sys.executable, "tools/test_host.py", "--cc", zig])
    output = subprocess.check_output([sys.executable, sdk / "tools/idf_tools.py",
                                      "export", "--format", "key-value"], encoding="utf-8")
    for entry in output.splitlines():
        key, _, value = entry.partition("=")
        if key == "PATH":
            os.environ[key] = str(Path(sys.executable).parent) + os.pathsep + value.replace(
                "%PATH%", os.environ["PATH"])
        elif key in ("ESP_IDF_VERSION", "ESP_ROM_ELF_DIR", "OPENOCD_SCRIPTS"):
            os.environ[key] = value
    cmd = [sys.executable, sdk / "tools/idf.py", "-B", root / "build"]
    if args.port:
        cmd.extend(["-p", args.port.upper()])
    if args.action == "flash":
        # The board guard must finish successfully before invoking esptool.
        result = subprocess.call(cmd + ["build"])
        if result:
            return result
    return subprocess.call(cmd + [args.action])


if __name__ == "__main__":
    sys.exit(main())
