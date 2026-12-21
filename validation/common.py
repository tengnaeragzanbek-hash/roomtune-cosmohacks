"""Shared figure layout, simulation settings and screening metrics."""
from pathlib import Path
import json
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
import numpy as np
import pyroomacoustics as pra
from scipy.stats import linregress

ROOT = Path(__file__).resolve().parent
CHARTS = ROOT / "charts"
ROOM, SRC, MIC = [9., 6.5, 3.2], [1.2, 3.1, 1.55], [6.8, 4.35, 1.2]
BLUE, RED, INK, GRAY, PAPER = "#204dff", "#ff384f", "#141419", "#525361", "#f8f7f2"
plt.rcParams.update({"font.size":11, "text.color":INK, "axes.labelcolor":INK,
                     "xtick.color":GRAY, "ytick.color":INK, "axes.spines.top":False,
                     "axes.spines.right":False, "axes.spines.left":False,
                     "axes.spines.bottom":False, "axes.axisbelow":True,
                     "axes.facecolor":PAPER, "figure.facecolor":PAPER,
                     "xtick.major.size":0, "ytick.major.size":0, "axes.labelpad":9,
                     "grid.color":"#d2d3d8", "text.parse_math":False})


def sheet(number, section, title, sub, note, *, demo=False, height=7):
    fig = plt.figure(figsize=(13, height))
    fig.text(.05,.932, f"ROOMTUNE   /   {number}    {section.upper()}", color=BLUE,
             fontfamily="monospace", weight="bold", size=12)
    fig.text(.95,.932, "EXAMPLE DATA ONLY" if demo else "OFFLINE VALIDATION",
             ha="right", size=11, weight="bold", fontfamily="monospace",
             bbox=dict(facecolor="#ffda35" if demo else "white", edgecolor="none", pad=5))
    fig.text(.05,.831,title,weight="bold",size=min(29, 1440/max(len(title),1)))
    fig.text(.05,.772,sub,size=12,color=GRAY)
    for y in (.903,.106):
        fig.add_artist(Line2D([.05,.95],[y,y],color=INK,lw=1.2))
    fig.text(.05,.061,note,size=10.5)
    fig.text(.05,.025,"Screening only  /  No ISO 3382 certification",size=9,color=GRAY)
    return fig


def save(fig, name, data):
    CHARTS.mkdir(exist_ok=True)
    fig.savefig(CHARTS / (name+".png"), dpi=180)
    plt.close(fig)
    out = ROOT / "results"
    out.mkdir(exist_ok=True)
    (out / (name+".json")).write_text(json.dumps(data,indent=2,allow_nan=False)+"\n",
                                       encoding="utf-8")


def hybrid(size, src, mic, alpha, seed, fs=16000, scattering=0.):
    """Three opposing-face absorption coefficients, specular, no air loss."""
    pra.seed(seed)
    walls = ("west","east","north","south","floor","ceiling")
    materials = {wall:pra.Material(float(alpha[i//2]), scattering=scattering) for i,wall in enumerate(walls)}
    room = pra.ShoeBox(size, fs=fs, materials=materials, max_order=3,
                       ray_tracing=True, air_absorption=False)
    room.set_ray_tracing(n_rays=20000, receiver_radius=.5, time_thres=4.,
                         energy_thres=1e-8, hist_bin_size=.004)
    room.add_source(src)
    room.add_microphone(mic)
    room.compute_rir()
    return np.asarray(room.rir[0][0],dtype=float)


def metrics(h, fs):
    """Direct onset at -20 dB relative to peak. Schroeder integral and T20 fit."""
    h = np.asarray(h,dtype=float)
    if h.ndim != 1 or h.size < fs*.15 or not np.isfinite(h).all() or not np.any(h):
        raise ValueError("Need a finite non-silent mono impulse response of at least 150 ms")
    h = h/np.max(np.abs(h))
    onset = int(np.flatnonzero(np.abs(h)>=.1)[0])
    e = h[onset:]**2
    split = round(.05*fs)
    if e[split:].sum() <= 0:
        raise ValueError("No measurable late energy")
    edc = np.cumsum(e[::-1])[::-1]
    db = 10*np.log10(np.maximum(edc/edc[0],1e-30))
    fit = np.flatnonzero((db<=-5)&(db>=-25))
    if fit.size < .02*fs or db[-1] > -25:
        raise ValueError("Insufficient decay range for T20")
    slope, _, r, *_ = linregress(fit/fs,db[fit])
    if slope >= 0 or not np.isfinite(slope):
        raise ValueError("Invalid decay slope")
    return dict(rt60_s=float(-60/slope), fit_r2=float(r*r),
                c50_db=float(10*np.log10(e[:split].sum()/e[split:].sum())),
                onset_sample=onset)

