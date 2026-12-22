"""Offline regression checks. No network, Node or recording downloads required."""
import json
import unittest

from common import ROOT, metrics, np
from run_ablation import DEFAULT, parse
from validate_early_reflections import compare
from validate_nonuniform_tail import formulas
from room_input import coordinates
from uncertainty_calibration import samples, summarize


class AcousticsTests(unittest.TestCase):
    def setUp(self):
        self.data = json.loads((ROOT / "examples/engine.json").read_text(encoding="utf-8"))

    def test_reference_is_order_independent(self):
        self.data["events"].reverse()
        summary = compare(self.data)[0]
        self.assertTrue(summary["passed"])
        self.assertEqual(summary["count"], 262)

    def test_rejects_missing_path(self):
        self.data["events"].pop()
        with self.assertRaisesRegex(ValueError, "reflections"):
            compare(self.data)

    def test_detects_one_bad_band(self):
        self.data["events"][0]["energy"][2] *= 2
        self.assertFalse(compare(self.data)[0]["passed"])

    def test_tail_matches_typescript_and_uniform_limit(self):
        for name, estimate in formulas().items():
            self.assertAlmostEqual(estimate, self.data["tail_s"][name], places=10)
        uniform = formulas(alpha=[.12]*3)
        for name in ("fitzroy", "ap"):
            self.assertAlmostEqual(uniform[name], uniform["eyring"])

    def test_known_decay_and_clarity(self):
        # Analytic exponential test vector only. Never used as a classroom recording.
        fs = 16000
        h = 10 ** (-3*np.arange(2*fs)/fs)
        result = metrics(h, fs)
        self.assertAlmostEqual(result["rt60_s"], 1., places=7)
        self.assertAlmostEqual(result["c50_db"], 10*np.log10(10**.3-1), places=7)
        with self.assertRaises(ValueError):
            metrics(np.zeros(fs), fs)


class SweepTests(unittest.TestCase):
    def test_invalid_microphone(self):
        for p in ([1, 1, 1], [8, 1, 1], [1, np.nan, 1]):
            with self.assertRaises(ValueError):
                coordinates(dict(room_m=[8, 6, 3], source_m=[1, 1, 1], receiver_m=p))

    def test_repeatable_draws_and_bounds(self):
        draws = samples(500, 1234, 20)
        self.assertEqual(draws, samples(500, 1234, 20))
        self.assertEqual({r["clothing"] for r in draws}, {"winter", "light"})
        for d in draws:
            self.assertTrue(.8 <= d["alphaScale"] <= 1.2 and 16 <= d["students"] <= 20)
            self.assertTrue(abs(d["noiseOffset"]) <= 3 and 0 <= d["scattering"] <= .2)
        with self.assertRaises(ValueError):
            samples(499, 0, 0)

    def test_interval_position_matters(self):
        result = summarize(np.arange(101), {"aligned": [5,95], "shifted": [6,99]})
        self.assertEqual(result["aligned"]["status"], "PASS")
        self.assertEqual(result["shifted"]["status"], "WARN")
        self.assertEqual(result["aligned"]["fraction_inside"], 91/101)


class BenchmarkTests(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(DEFAULT.read_text(encoding="utf-8"))
        self.first = self.data["runs"][0]

    def test_example_and_shifted_interval(self):
        self.assertIs(self.data["example"], True)
        rooms = parse(self.data)
        self.assertEqual(len(rooms), 2)
        result, _ = rooms[self.first["room"]][0]
        self.assertEqual(result["gain"]["original"], 0)
        ci = self.first["randomBaseline"]["scoreCI95"]
        np.testing.assert_allclose(result["random_gain_ci95"], np.array(ci)-result["original_score"])
        sweep = rooms[self.first["room"]][1][1]
        widths = [abs(r["high_db"]-r["low_db"]) for r in sweep["factors"]]
        self.assertEqual(widths, sorted(widths, reverse=True))

    def test_incomplete_grid(self):
        self.data["runs"].pop()
        with self.assertRaisesRegex(ValueError, "budget caps"):
            parse(self.data)

    def test_bad_random_baseline(self):
        rand = self.first["randomBaseline"]
        for key, value in [("seeds", 49), ("scoreCI95", [2, -2]), ("scoreCI95", [0, np.nan])]:
            original = rand[key]
            rand[key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                parse(self.data)
            rand[key] = original

    def test_rejects_over_budget_and_truncated(self):
        self.first["truncated"] = True
        with self.assertRaisesRegex(ValueError, "truncated"):
            parse(self.data)
        self.first["truncated"] = False
        self.first["benchmarks"][1]["cost"] = self.first["budget"]+1
        with self.assertRaisesRegex(ValueError, "cost"):
            parse(self.data)


if __name__ == "__main__":
    unittest.main()
