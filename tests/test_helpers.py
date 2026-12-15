import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SKILL_SCRIPTS = (
    Path(__file__).resolve().parents[1]
    / ".agents"
    / "skills"
    / "portable-audiometer-hardware"
    / "scripts"
)


def run_helper(script, *args):
    return subprocess.run(
        [sys.executable, str(SKILL_SCRIPTS / script), *map(str, args)],
        capture_output=True,
        text=True,
        timeout=10,
    )


class HardwareHelperTests(unittest.TestCase):
    def test_ideal_load_current_and_power(self):
        result = run_helper("audio_budget.py", "--ohms", 32, "--vrms", 0.5)
        self.assertEqual(result.returncode, 0, result.stderr)
        rows = json.loads(result.stdout)["rows"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["current_rms_mA"], 15.625)
        self.assertEqual(rows[0]["load_mW"], 7.8125)

    def compare_codec(self, updated_codec):
        snapshots = (
            ("before.json", {"audio_codec": "ES8388", "board_width_mm": 60}),
            ("after.json", {"audio_codec": updated_codec, "board_width_mm": 75}),
            ("locks.json", ["/audio_codec"]),
        )
        with tempfile.TemporaryDirectory() as directory:
            paths = []
            for filename, data in snapshots:
                path = Path(directory) / filename
                path.write_text(json.dumps(data), encoding="utf-8")
                paths.append(path)
            result = run_helper("compare_locked.py", *paths)
        self.assertFalse(result.stderr, result.stderr)
        return result.returncode, json.loads(result.stdout)

    def test_unchanged_locked_codec(self):
        returncode, report = self.compare_codec("ES8388")
        self.assertEqual(returncode, 0)
        self.assertTrue(report["pass"])

    def test_rejects_changed_locked_codec(self):
        returncode, report = self.compare_codec("ES8311")
        self.assertEqual(returncode, 1)
        self.assertFalse(report["pass"])
        self.assertEqual(report["checks"][0]["path"], "/audio_codec")
        self.assertEqual(report["checks"][0]["reason"], "changed")
