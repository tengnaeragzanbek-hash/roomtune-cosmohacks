"""Compare four directional/whole-room formulas and hybrid simulated T20."""
import argparse
import json
from pathlib import Path
from common import BLUE, INK, RED, GRAY, ROOM, ROOT, hybrid, metrics, np, save, sheet
from room_input import coordinates

ALPHA = [.05,.05,.35]


def formulas(size=ROOM, alpha=ALPHA):
    volume = float(np.prod(size))
    areas = 2*volume/np.asarray(size)
    w = areas/areas.sum()
    k = .161*volume/areas.sum()
    mean = w@alpha
    directional = k / -np.log1p(-np.asarray(alpha))
    return dict(sabine=k/mean, eyring=k/-np.log1p(-mean),
                ap=np.exp(w@np.log(directional)), fitzroy=w@directional)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",nargs="?",type=Path,default=ROOT/"examples/engine.json")
    args = parser.parse_args()
    data = json.loads(args.input.read_text(encoding="utf-8"))
    size, src, mic = coordinates(data)
    theory = formulas(size)
    for key,x in theory.items():
        if not np.isclose(x,data["tail_s"][key],rtol=1e-8,atol=1e-10):
            raise ValueError(f"TypeScript mismatch for {key}, Python predicts {x}")
    runs = []
    for s in (0.,.05,.10,.20):
        for seed in range(2026,2031):
            h = hybrid(size,src,mic,ALPHA,seed,scattering=s)
            runs.append(dict(scattering=s,seed=seed,**metrics(h,16000)))
    values = np.array([x["rt60_s"] for x in runs]).reshape(-1,5)
    med = np.median(values,axis=1)
    lo, hi = values.min(axis=1), values.max(axis=1)
    print("Formula RT60 (s)", {key:round(float(x), 4) for key,x in theory.items()})
    print("Scattering | median T20 estimate | min | max")
    for s,m,l,u in zip([0,.05,.1,.2],med,lo,hi):
        print(f"{s:.2f}   {m:.3f}   {l:.3f}   {u:.3f} s")
    fig = sheet("02","Nonuniform absorption","Why whole-room Eyring misses sideways echo",
        " × ".join(f"{v:g}" for v in size)+" m   /   Wall α = 0.05   /   Floor and ceiling α = 0.35   /   Empty room, no air loss",
        "Whiskers span five seeds at 20,000 rays each. Compare the specular case (0%) with the three scattering scenarios.")
    ax = fig.add_axes([.207,.207,.714,.505])
    labels = ["Sabine","Eyring","Arau-Puchades","Fitzroy","Hybrid   /   0%","Hybrid   /   5%",
              "Hybrid   /   10%","Hybrid   /   20%"]
    vals = [*theory.values(),*med]
    y = np.r_[0:4,4.6:8.6]
    ax.barh(y,vals,color=[GRAY,RED,BLUE,GRAY,INK,INK,INK,INK],height=.61)
    ax.axhline(3.8,color=GRAY,lw=.7)
    ax.errorbar(med,y[4:],xerr=[med-lo,hi-med],fmt="none",ecolor=BLUE,lw=2,capsize=5)
    for i,v in enumerate(vals):
        pos = v if i<4 else hi[i-4]
        ax.text(pos+.055,y[i],f"{v:.2f} s",va="center",weight="bold")
    ax.set(yticks=y,yticklabels=labels,xlim=(0,1.18*max(hi.max(),max(vals))),
           xlabel="RT60 (s)    /    Hybrid bars show median T20 estimates by scattering coefficient")
    ax.invert_yaxis()
    ax.grid(axis="x")
    save(fig,"nonuniform_tail",dict(revision=data.get("revision"),formula_s=theory,
         room_m=size,source_m=src,receiver_m=mic,alpha=ALPHA,rays_per_run=20000,simulations=runs))


if __name__=="__main__":
    main()
