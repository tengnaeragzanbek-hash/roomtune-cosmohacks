"""Compare the checked-out engine with an independent image model and decay formulas."""
import argparse
import json

from common import ROOT, hybrid, metrics, np
from room_input import DEFAULT_ROOM, engine, read_room
from validate_early_reflections import compare
from validate_nonuniform_tail import ALPHA, formulas

RULES = {
    "early": "PASS if matched, timing <= 0.01 ms, absolute path and sum error < 0.5 dB",
    "formula": "PASS if all four tail times and edge AP errors <= 1e-8 s",
    "geometry": "PASS if area error <= 1e-7 m² and 24-40 editable zones",
    "budgets": "PASS if cost is within cap, no zones at $0 and finite optimizer scores",
    "limits": "WARN if span < 1.2 m or early window truncated",
    "hybrid": "WARN if AP differs by > 20% of the simulated median (diagnostic only)",
    "failure": "FAIL on failed parity or budget checks, invalid numbers or missing events",
}


def expected_ap(name, case):
    # Independent reference spectra from the project's 500–4000 Hz assumptions.
    x, y, _ = case["size"]
    extra = [.35, .42, .5, .55] if name == "winter" else [.25, .32, .4, .45]
    side = [.03, .03, .02, .02] if name == "glass" else [.05]*4
    vals = []
    for a, area in zip(side, extra):
        floor = min(.95, .05 + area*case["students"]/(x*y))
        vals.append(formulas(case["size"], [.05, (a+.05)/2, (floor+.05)/2])["ap"])
    return np.array(vals)


def run(room):
    size, src, mic = (room[k] for k in ("room_m", "source_m", "receiver_m"))
    data = engine("parity", room)
    fixture = data.pop("fixture")
    checks = {}

    def record(key, passed, **values):
        checks[key] = dict(status="PASS" if passed else "FAIL", **values)

    def warn(key, message):
        checks[key] = dict(status="WARN", message=message)

    if fixture is None:
        warn("early", "Incomplete direct-relative window. No early parity claimed.")
    else:
        try:
            early = compare(fixture)[0]
            record("early", early.pop("passed"), **early)
        except (KeyError, ValueError) as exc:
            record("early", False, error=str(exc))

    theory = formulas(size)
    ts = data["tail"]
    delta = max(abs(ts[k]-v) for k, v in theory.items())
    record("tail_formulas", delta <= 1e-8, max_error_s=delta, python_s=theory,
           typescript_s={k: ts[k] for k in theory}, schroeder_hz=ts["schroeder"])
    simulations = []
    for seed in range(2026, 2031):
        h = hybrid(size, src, mic, ALPHA, seed)
        simulations.append(dict(seed=seed, **metrics(h, 16000)))
    median = float(np.median([v["rt60_s"] for v in simulations]))
    gap = abs(theory["ap"]-median)/median
    checks["hybrid"] = dict(status="WARN" if gap > .20 else "PASS", rays=20000,
                            scattering=0, median_s=median, relative_gap=gap, runs=simulations)

    for name, case in data["cases"].items():
        x, y, z = case["size"]
        error = abs(case["area"]-2*(x*y+x*z+y*z))
        ap = expected_ap(name, case)
        residual = float(np.max(np.abs(case["ap"]-ap)))
        valid = error <= 1e-7 and 24 <= case["zoneCount"] <= 40 and residual <= 1e-8
        record(name, valid, max_ap_error_s=residual, area_error_m2=error, **case)
        if case["truncated"]:
            warn(name+"_window", "80 ms absolute cutoff clips the direct-relative 50 ms window")
        if case["minSpan"] < 1.2-1e-9:
            warn(name+"_span", f"Smallest editable span {case['minSpan']:.3f} m")
    for row in data["budgets"]:
        valid = 0 <= row["cost"] <= row["budget"] and np.isfinite(row["score"])
        valid = valid and (row["zones"] == 0 if row["budget"] == 0 else row["zones"] > 0)
        record(f"budget_{row['budget']}", valid, **row)
        if row["truncated"]:
            warn(f"budget_{row['budget']}_window", "At least one optimizer scenario was truncated")
    return checks


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--room", default=DEFAULT_ROOM)
    args = parser.parse_args()
    room = read_room(args.room)
    for key, rule in RULES.items():
        print(key, rule)
    checks = run(room)
    for name, row in checks.items():
        print(row["status"], name, row.get("message", ""))
    early = checks["early"]
    if "count" in early:
        print(early["count"], "paths, maximum dB error", early["max_path_error_db"])
    print("TS seconds", checks["tail_formulas"]["typescript_s"])
    print("Hybrid median (s)", checks["hybrid"]["median_s"])
    out = ROOT/"results/ts_parity.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(dict(room=room, thresholds=RULES, checks=checks),
                              indent=2, allow_nan=False)+"\n", encoding="utf-8")
    if any(v["status"] == "FAIL" for v in checks.values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
