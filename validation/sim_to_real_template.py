"""Compare the C4DM classroom Omni ZIP (or extracted files) to an untuned box."""
import argparse
import hashlib
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from scipy.io import wavfile
from scipy.signal import butter, resample_poly, sosfilt
from common import BLUE, INK, GRAY, hybrid, metrics, np, save, sheet

# C4DM grid, on axis, 1.95 m to row zero. Wall offsets and heights estimated.
ROOM = [9.,7.5,3.5]
SRC = [5.,.50,1.5]
CASES = {"35x10y.wav": 2.95, "35x35y.wav": 5.45}
FS = 16000
BAND = butter(4, [1000/np.sqrt(2),1000*np.sqrt(2)],fs=FS,btype="bandpass",output="sos")


def measure(h, fs):
    if h.ndim!=1 or fs<8000 or h.size<fs:
        raise ValueError("Use a mono WAV of at least 1 second sampled at 8 kHz or higher")
    x = resample_poly(h.astype(float),FS,fs)
    x = sosfilt(BAND,x)
    return metrics(x,FS)


def read_case(path, name):
    if path.is_dir():
        raw = (path/name).read_bytes()
    else:
        with ZipFile(path) as archive:
            raw = archive.read("Omni/"+name)
    fs,h = wavfile.read(BytesIO(raw))
    return dict(**measure(h,fs),sha256=hashlib.sha256(raw).hexdigest(),fs_hz=int(fs))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data",type=Path,help="classroomOmni.zip or its extracted Omni directory")
    parser.add_argument("--only",choices=CASES)
    args = parser.parse_args()
    rows = []
    for name,d in CASES.items():
        if args.only and name!=args.only:
            continue
        mic = [SRC[0],SRC[1]+d,SRC[2]]
        observed = read_case(args.data,name)
        sims = [measure(hybrid(ROOM,SRC,mic,[.05]*3,seed,scattering=.1),FS)
                for seed in range(2026,2031)]
        errors = {key:float(np.median([r[key] for r in sims])-observed[key])
                  for key in ("rt60_s","c50_db")}
        rows.append(dict(file=name,distance_m=d,receiver_m=mic,observed=observed,
                         simulations=sims,median_minus_observed=errors))
        print(name, observed, errors)
    fig = sheet("05","Measured classroom","How far does the bare box miss?",
        "C4DM classroom   /   1 kHz octave   /   Uncalibrated ShoeBox, uniform α = 0.05, scattering = 10%",
        "C4DM, Queen Mary University of London  •  Stewart & Sandler (2010)  •  CC BY-NC-SA 4.0  •  Approximate geometry")
    fig.text(.05,.691,"●  Measured",color=BLUE,weight="bold")
    fig.text(.20,.691,"◆  Simulated median and range across five seeds",weight="bold")
    fig.text(.95,.691,"Δ = simulated − measured",color=GRAY,ha="right")
    for k,(key,title,unit) in enumerate([("rt60_s","RT60 from T20","s"),("c50_db","C50","dB")]):
        ax = fig.add_axes([.07+.472*k,.216,.39,.38])
        ax.set_title(f"{title}  ({unit})",loc="left",weight="bold",pad=13)
        values=[]
        for j,row in enumerate(rows):
            m = row["observed"][key]
            v = [run[key] for run in row["simulations"]]
            values.extend([m,*v])
            p = np.median(v)
            y = len(rows)-j-1
            ax.plot([m,p],[y,y],color="#a0a5b5",lw=2)
            ax.errorbar(p,y,xerr=[[p-min(v)],[max(v)-p]],fmt="D",ms=8,capsize=5,color=INK)
            ax.scatter(m,y,s=90,color=BLUE,zorder=4)
            ax.text(.01,y+.24,f"{row['file']}   /   Δ {p-m:+.2f} {unit}",
                    transform=ax.get_yaxis_transform(),weight="bold",size=11)
            for val,color,offset in [(m,BLUE,-.21),(p,INK,-.21 if abs(p-m)>.25 else -.37)]:
                ax.text(val,y+offset,f"{val:.2f}",color=color,ha="center",va="center",size=10)
        span = max(.1,max(values)-min(values))
        ax.set(yticks=[],ylim=(-.53,len(rows)-.50),
               xlim=(min(values)-.15*span,max(values)+.15*span))
        ax.grid(axis="x")
    save(fig,"sim_to_real",dict(room_m=ROOM,source_m=SRC,alpha=.05,scattering=.1,
         band_hz=1000,source="https://isophonics.net/content/room-impulse-response-data-set",
         license="CC BY-NC-SA 4.0",cases=rows))


if __name__=="__main__":
    main()
