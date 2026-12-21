"""Plot held-out RoomTune scores and optional fixed-plan U50 sensitivity sweeps."""
import argparse
import json
from pathlib import Path

from common import BLUE, GRAY, INK, RED, ROOT, np, save, sheet

DEFAULT = ROOT / "examples/benchmark.example.json"
METHODS = {
    "original": "Original", "random": "Random", "uniform": "Uniform",
    "back": "Back wall first", "ceiling": "Ceiling center first", "roomtune": "RoomTune",
}


def number(x):
    if type(x) not in (int, float) or not np.isfinite(x):
        raise ValueError(f"Expected a finite number, received {x!r}")
    return x


def summarize(run):
    budget = number(run["budget"])
    if budget <= 0 or run.get("truncated") is not False:
        raise ValueError("Require a positive budget and truncated=false")
    rows = [*run["benchmarks"], run["randomBaseline"]]
    by_name = {r["name"]: r for r in rows}
    if len(rows) != len(METHODS) or set(by_name) != set(METHODS):
        raise ValueError("Expected each of the six strategies exactly once")
    rand = by_name["random"]
    if rand["seeds"] != 50:
        raise ValueError("Expected exactly 50 random seeds")
    for name, row in by_name.items():
        if name == "random":
            lo, hi = map(number, row["cost"]["range"])
        else:
            lo = hi = number(row["cost"])
        if not 0 <= lo <= hi <= budget + 1e-7 or (name == "original" and hi != 0):
            raise ValueError(f"Invalid cost for {name} at {budget}")
    scores = {k: number(by_name[k]["score"]["mean"]) for k in METHODS}
    base = scores["original"]
    low, high = map(number, rand["scoreCI95"])
    if not low <= scores["random"] <= high:
        raise ValueError("Random 95% CI must bracket the mean score")
    return dict(budget=budget, original_score=base,
                gain={k: v-base for k, v in scores.items()},
                random_gain_ci95=[low-base, high-base])


def sensitivity(run):
    sweep = run["sweep"]
    ref = number(sweep["baseline"])
    rows = []
    for f in sweep["factors"]:
        low, high = number(f["low"]), number(f["high"])
        if low >= high or not f["label"].strip():
            raise ValueError("Supply a factor name and increasing input values")
        rows.append(dict(label=f["label"], low=low, high=high,
                         low_db=number(f["lowU50"])-ref, high_db=number(f["highU50"])-ref))
    if not rows or len({r["label"] for r in rows}) != len(rows):
        raise ValueError("Expected distinct sensitivity factors")
    rows.sort(key=lambda r: abs(r["high_db"]-r["low_db"]), reverse=True)
    return dict(budget=run["budget"], baseline_u50_db=ref, factors=rows)


def parse(data):
    if type(data.get("example")) is not bool:
        raise ValueError("Set example to true for demos or false for a real export")
    rooms = {}
    budgets = set()
    for run in data["runs"]:
        room = run["room"].strip()
        if not room:
            raise ValueError("Missing room name")
        result = summarize(run)
        bucket = rooms.setdefault(room, {})
        if run["budget"] in bucket:
            raise ValueError(f"Duplicate budget in {room}")
        budgets.add(run["budget"])
        bucket[run["budget"]] = (result, sensitivity(run) if "sweep" in run else None)
    if len(budgets) != 3 or len(rooms) < 2 or any(set(r) != budgets for r in rooms.values()):
        raise ValueError("Need at least two rooms with the same three budget caps")
    return {room: [runs[b] for b in sorted(budgets)] for room, runs in rooms.items()}


def comparison(meta, rows, filename):
    fig = sheet("03."+filename[-2:], "Treatment strategies", "How much does each plan improve the score?",
                f"{meta['room']}   /   Gain over the original layout   /   Same spending cap per column",
                "Whiskers show the 95% confidence interval for the random mean over 50 seeds. Actual spending can vary.",
                demo=meta["example"])
    all_values = [v for r in rows for v in [*r["gain"].values(), *r["random_gain_ci95"]]]
    left, right = min(all_values), max(all_values)
    span = max(1, right-left)
    for col, row in enumerate(rows):
        ax = fig.add_axes([.203+.255*col, .214, .225, .421])
        ax.set_title(f"${row['budget']:,.0f}", loc="left", size=17, weight="bold", pad=12)
        ax.set(xlim=(left-.08*span, right+.25*span), ylim=(5.6, -.6))
        ax.set_yticks(range(len(METHODS)), list(METHODS.values()) if not col else [])
        ax.grid(axis="x", lw=.7)
        ax.axvline(0, color=INK, lw=1)
        for i, (key, v) in enumerate(row["gain"].items()):
            color = {"roomtune": BLUE, "random": "#9aa8cf"}.get(key, GRAY)
            ax.barh(i, v, height=.55, color=color)
            end = v
            if key == "random":
                lo, end = row["random_gain_ci95"]
                ax.errorbar(v, i, xerr=[[v-lo], [end-v]], fmt="o", ms=3,
                            color=INK, lw=1.5, capsize=5)
            if key == "original":
                ax.scatter(0, i, color=INK, s=19, zorder=4)
            ax.text(max(0, end)+.035*span, i, f"{v:.2f}", va="center", size=10,
                    color=BLUE if key == "roomtune" else INK, weight="bold")
        ax.locator_params(axis="x", nbins=4)
    fig.text(.55, .136, "Held-out composite score gain (points)    /    Higher is better",
             ha="center", color=GRAY)
    save(fig, filename, dict(**meta, units="score points", random_seeds=50, comparisons=rows))


def tornado(meta, sweep, filename):
    rows = sweep["factors"]
    fig = sheet("04."+filename.split("_")[-2], "Sensitivity", "Which assumptions change speech clarity most?",
                f"{meta['room']}   /   Fixed ${sweep['budget']:,.0f} plan   /   "
                f"Reference mean U50 = {sweep['baseline_u50_db']:.2f} dB",
                "Each row changes one input. The endpoints show modeled scenarios. They do not estimate statistical uncertainty.",
                demo=meta["example"], height=max(7, len(rows)*1.1))
    fig.text(.05, .682, "Input settings", weight="bold")
    fig.text(.32, .682, "●   Low setting", color=BLUE, weight="bold")
    fig.text(.51, .682, "◆   High setting", color="#bb213b", weight="bold")
    ax = fig.add_axes([.32, .227, .62, .414])
    limit = max(.1, *(abs(r[k]) for r in rows for k in ("low_db", "high_db")))
    ax.set(xlim=(-1.26*limit, 1.26*limit), ylim=(len(rows)-.5, -.5), yticks=[],
           xlabel="Change in mean U50 (dB)")
    ax.grid(axis="x")
    ax.axvline(0, color=INK, lw=1.2)
    for i, r in enumerate(rows):
        y = .227+.414*(1-(i+.5)/len(rows))
        fig.text(.05, y+.006, r["label"], weight="bold")
        fig.text(.05, y-.024, f"{r['low']:g}   /   {r['high']:g}", color=GRAY, size=10)
        a, b = r["low_db"], r["high_db"]
        ax.barh(i, abs(b-a), left=min(a,b), height=.43, color="#cdd6f7")
        for v, other, color, marker in [(a,b,BLUE,"o"), (b,a,RED,"D")]:
            side = -1 if v < other or (v == other and marker == "o") else 1
            ax.scatter(v, i, color=color, marker=marker, s=55, zorder=3)
            ax.annotate(f"{v:+.2f}", (v,i), xytext=(side*10,0), textcoords="offset points",
                        va="center", ha="left" if side > 0 else "right", weight="bold", size=10)
    save(fig, filename, dict(**meta, **sweep))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", nargs="?", type=Path, default=DEFAULT)
    args = parser.parse_args()
    try:
        data = json.loads(args.input.read_text(encoding="utf-8-sig"))
        rooms = parse(data)
    except (ValueError, TypeError, KeyError, OSError, AttributeError) as exc:
        parser.error(f"Invalid benchmark input: {exc}")
    prefix = "example_" if data["example"] else ""
    if prefix:
        print("EXAMPLE DATA ONLY")
    for index, (room, pairs) in enumerate(rooms.items(), 1):
        meta = dict(room=room, example=data["example"], revision=data.get("revision", "unspecified"))
        comparison(meta, [p[0] for p in pairs], f"{prefix}ablation_{index:02d}")
        for row, sweep in pairs:
            if sweep:
                tornado(meta, sweep, f"{prefix}sensitivity_{index:02d}_{row['budget']}")
        print(room, "| 3 budgets | sensitivity sweeps:", sum(s is not None for _, s in pairs))


if __name__ == "__main__":
    main()
