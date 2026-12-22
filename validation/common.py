"""Shared simulation settings and screening metrics."""
import numpy as np
import pyroomacoustics as pra
from scipy.stats import linregress

from chart_style import BLUE, RED, INK, GRAY, ROOT, save, sheet

ROOM, SRC, MIC = [9., 6.5, 3.2], [1.2, 3.1, 1.55], [6.8, 4.35, 1.2]


def hybrid(size, src, mic, alpha, seed, fs=16000, scattering=0.):
    """Three opposing-face absorption coefficients, configurable scattering, no air loss."""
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
