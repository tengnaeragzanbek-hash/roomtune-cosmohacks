"""Stress-test the live engine ranges with reproducible modeled inputs."""
import argparse
import numpy as np

from chart_style import BLUE, GRAY, INK, RED, sheet, save
from room_input import DEFAULT_ROOM, engine, read_room

AIR_MAX = np.array([.001, .002, .005, .012])  # scenario bounds, energy loss per metre


def samples(n, seed, count):
    if not 500 <= n <= 1000:
        raise ValueError("Choose 500–1000 samples")
    rng = np.random.default_rng(seed)
    return [dict(alphaScale=rng.uniform(.8, 1.2),
                 students=round(count*rng.uniform(.8, 1.)),
                 clothing="winter" if rng.random() < .5 else "light",
                 noiseOffset=rng.uniform(-3, 3), scattering=rng.uniform(0, .2),
                 air=(rng.random()*AIR_MAX).tolist(),
                 offset=rng.uniform(-.3, .3, 3).tolist(), angle=rng.uniform(-np.pi/6, np.pi/6))
            for _ in range(n)]


def summarize(values, bands):
    if not np.isfinite(values).all():
        raise ValueError("Non-finite samples")
    lo, mid, hi = np.percentile(values, [5, 50, 95])
    result = dict(p05=lo, p50=mid, p95=hi, width=hi-lo)
    for name, (a,b) in bands.items():
        if not np.isfinite([a,b]).all() or a > b:
            raise ValueError("Invalid engine endpoints")
        result[name] = dict(range=[a,b], width=b-a, width_minus_mc=b-a-(hi-lo),
                            fraction_inside=float(np.mean((values>=a) & (values<=b))),
                            status="PASS" if a <= lo and hi <= b else "WARN")
    return result


def plot(data):
    metrics = data["metrics"]
    fig = sheet("06", "Uncertainty", "How much of the sweep fits the app ranges?",
                f"{data['samples']} modeled draws   /   One seat, partial ceiling treatment   /   "
                "Monte Carlo bars span the 5th to 95th percentiles",
                "Red marks the specular-loss stress case. Scattered returns are omitted. The app ranges are screening estimates.")
    for col, (key, title) in enumerate([("rt60_s", "RT60 at 1 kHz (s)"), ("u50_db", "Speech-weighted U50 (dB)")]):
        m = metrics[key]
        ax = fig.add_axes([.15+.466*col, .221, .321, .388])
        ax.set_title(title, loc="left", weight="bold", size=14, pad=17)
        rows = [("Analysis", *m["analyze"]["range"], BLUE),
                ("Screen", *m["screen"]["range"], GRAY),
                ("Sweep", m["p05"], m["p95"], INK)]
        if col:
            stress = metrics["stress_u50_db"]
            rows.append(("Stress", stress["p05"], stress["p95"], RED))
        low, high = min(r[1] for r in rows), max(r[2] for r in rows)
        pad = max(.02, (high-low)*.12)
        ax.set(xlim=(low-pad, high+pad), ylim=(len(rows)-.55, -.86))
        ax.set_yticks(range(len(rows)), [r[0] for r in rows])
        ax.grid(axis="x")
        ax.locator_params(axis="x", nbins=5)
        for y, (_, a,b,color) in enumerate(rows):
            ax.barh(y, b-a, left=a, height=.22, color=color)
            ax.text((a+b)/2, y-.21, f"{a:.2f} to {b:.2f}", ha="center", va="bottom",
                    size=10, weight="bold", color=INK)
    fig.text(.05,.144,"Analysis uses 26 held-out scenarios. Screen uses fixed endpoint combinations.",
             color=GRAY, size=10)
    save(fig, "uncertainty_sweep", data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--room", default=DEFAULT_ROOM)
    parser.add_argument("--samples", type=int, default=800)
    parser.add_argument("--seed", type=int, default=2026)
    args = parser.parse_args()
    room = read_room(args.room)
    draws = samples(args.samples, args.seed, room["students"])
    out = engine("sweep", room, draws=draws)
    values = np.array(out["draws"], float)
    if values.shape != (args.samples, 5) or np.any(values[:,2] > values[:,1]+1e-9):
        raise ValueError("Invalid sample count or scattering increased retained energy")
    metrics = {}
    for i, key in enumerate(["rt60_s", "u50_db", "stress_u50_db", "control_rt60_s", "control_u50_db"]):
        metric = key.removeprefix("stress_").removeprefix("control_")
        stats = summarize(values[:,i], {k:out[k][metric] for k in ("analyze","screen")})
        metrics[key] = stats
        print(key, "P5–P95", round(stats["p05"], 4), round(stats["p95"], 4))
        for k in ("analyze","screen"):
            print(k, stats[k]["status"], stats[k]["range"], "fraction inside", stats[k]["fraction_inside"])
    plot(dict(room=room, samples=args.samples, seed=args.seed, plan=out["plan"],
              air_max_per_m=AIR_MAX.tolist(), metrics=metrics,
              interpretation="Modeled sensitivity only. PASS indicates containment of P5–P95.",
              scattering="0–20% specular energy removed per hit in stress U50 only. AP unchanged."))


if __name__ == "__main__":
    main()
