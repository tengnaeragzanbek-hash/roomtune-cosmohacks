"""Match each omnidirectional TypeScript reflection to a ShoeBox image."""
import argparse
import json
from pathlib import Path
from scipy.optimize import linear_sum_assignment
from common import BLUE, GRAY, INK, MIC, RED, ROOM, ROOT, SRC, np, pra, save, sheet
from room_input import coordinates

BANDS = [500, 1000, 2000, 4000]
SPEED, ALPHA = 343., .05
DEFAULT = ROOT / "examples/engine.json"


def reference(size=ROOM, source=SRC, mic=MIC):
    # For an image n cells away, the axial distance is at least (|n|-1)*L.
    # This conservative sum of per-axis bounds includes the entire 50 ms sphere.
    direct = np.linalg.norm(np.subtract(mic, source))
    radius = direct + SPEED*.05
    order = int(np.sum(1 + np.floor(radius / np.array(size))))
    # All four reference bands have the same absorption. One flat ISM is exact.
    room = pra.ShoeBox(size, fs=48000, max_order=order, air_absorption=False,
                       materials=pra.Material(ALPHA, scattering=0.))
    room.set_sound_speed(SPEED)
    room.add_source(source)
    room.add_microphone(mic)
    room.image_source_model()
    src = room.sources[0]
    d = np.linalg.norm(src.images.T.astype(float)-mic, axis=1)
    delay = (d-direct)*1000/SPEED
    keep = (src.orders>0) & (delay>=0) & (delay<=50)
    # PRA damping is pressure. Compare incoherent energy relative to direct.
    power = (src.damping[0].astype(float)*direct/d)**2
    return direct*1000/SPEED, delay[keep], np.repeat(power[keep,None],4,axis=1)


def compare(data):
    size, source, mic = coordinates(data)
    expected = dict(speed_m_s=SPEED,
                    bands_hz=BANDS, alpha=[ALPHA]*4)
    for key, value in expected.items():
        if data.get(key) != value:
            raise ValueError(f"Wrong fixture for {key}, expected {value}")
    direct, t, ref = reference(size, source, mic)
    dt0 = abs(float(data["direct_ms"])-direct)
    events = data["events"]
    if len(t)!=len(events):
        raise ValueError(f"Expected {len(t)} reflections, got {len(events)}")
    ts = np.array([x["delay_ms"] for x in events],float)
    energy = np.array([x["energy"] for x in events],float)
    if (ts.shape!=t.shape or energy.shape!=ref.shape or not np.isfinite(dt0)
            or not np.isfinite(energy).all() or np.any(energy<=0)
            or not np.all((ts>0)&(ts<=50))):
        raise ValueError("Need finite positive energy in four bands and delays in (0,50] ms")
    # Time-first assignment, using energy only to resolve coincident image arrivals.
    diff = np.abs(t[:,None]-ts[None,:])
    tie = np.abs(np.log(ref[:,None,:])-np.log(energy[None,:,:])).mean(axis=2)
    _, idx = linear_sum_assignment(diff + 1e-7*np.minimum(tie,1))
    ts, energy = ts[idx], energy[idx]
    err = 10*np.log10(energy/ref)
    totals = 10*np.log10(energy.sum(axis=0)/ref.sum(axis=0))
    worst_t = float(np.abs(t-ts).max())
    worst_e = float(np.abs(err).max())
    ok = bool(max(worst_t,dt0)<=.01 and max(worst_e,np.abs(totals).max())<.5)
    summary = dict(revision=data.get("revision","unspecified"), bands_hz=BANDS,
                   room_m=size, source_m=source, receiver_m=mic,
                   count=len(t), direct_error_ms=dt0, max_delay_error_ms=worst_t,
                   max_path_error_db=worst_e, reflected_sum_error_db=totals.tolist(),
                   passed=ok)
    return summary, t, ref, ts, energy, err


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", nargs="?", type=Path, default=DEFAULT)
    args = parser.parse_args()
    result,t,ref,ts,e,err = compare(json.loads(args.input.read_text(encoding="utf-8")))
    print(json.dumps(result,indent=2))
    figure = sheet("01","Early reflections","The first 50 ms after direct sound",
        f"{len(t)} paths per band   /   500 Hz to 4 kHz   /   Bare room, α = 0.05   /   Direct sound excluded",
        f"Maximum arrival error   {result['max_delay_error_ms']:.2g} ms      •      "
        f"Maximum path error   {result['max_path_error_db']:.2g} dB      •      Target   < 0.5 dB")
    ax = figure.add_axes([.125,.405,.82,.31])
    ax.grid(axis="y")
    ax.scatter(t,10*np.log10(ref[:,1]),s=35,facecolors="none",edgecolor=BLUE,
               label="ShoeBox   /   1 kHz")
    ax.scatter(ts,10*np.log10(e[:,1]),s=6,c=INK,label="TypeScript   /   1 kHz")
    ax.set(xlim=(0,50),ylabel="Relative energy (dB)",xticklabels=[])
    ax.legend(frameon=False,loc="upper right",ncols=2)
    ax = figure.add_axes([.125,.213,.82,.145])
    ax.axhspan(-.5,.5,color="#e0e6ff")
    ax.axhline(0,color=GRAY,lw=.8)
    ax.axhline(.5,color=RED,lw=1)
    ax.axhline(-.5,color=RED,lw=1)
    ax.scatter(t,err[np.arange(len(t)),np.abs(err).argmax(axis=1)],s=8,color=BLUE)
    lim = max(.59,1.1*result["max_path_error_db"])
    ax.set(xlim=(0,50),ylim=(-lim,lim),ylabel="Error (dB)",xlabel="Delay after direct arrival (ms)")
    ax.text(.01,.79,"Largest absolute error per path, shown with sign",transform=ax.transAxes,size=9)
    save(figure,"early_reflections",result)
    if not result["passed"]:
        raise SystemExit("FAIL: check energy or timing thresholds")


if __name__=="__main__":
    main()
