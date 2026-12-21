"""Shared Studio plotting theme and paired PNG/JSON output."""
from pathlib import Path
import json
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D

ROOT = Path(__file__).resolve().parent
CHARTS = ROOT / "charts"
BLUE, RED, INK, GRAY, PAPER = "#2455FF", "#FF384F", "#141419", "#525361", "#F8F7F2"
plt.rcParams.update({"font.size":11, "text.color":INK, "axes.labelcolor":INK,
                     "xtick.color":GRAY, "ytick.color":INK, "axes.spines.top":False,
                     "axes.spines.right":False, "axes.spines.left":True,
                     "axes.spines.bottom":True, "axes.axisbelow":True,
                     "axes.facecolor":"#FFFFFF", "axes.edgecolor":INK, "axes.linewidth":.9, "figure.facecolor":PAPER,
                     "xtick.major.size":0, "ytick.major.size":0, "axes.labelpad":9,
                     "grid.color":"#e0e2e9", "font.sans-serif":["DejaVu Sans","Arial","Liberation Sans"], "text.parse_math":False})


def sheet(number, section, title, sub, note, *, demo=False, height=7):
    fig = plt.figure(figsize=(13, height))
    fig.text(.05,.932, f"ROOMTUNE   /   FIG. {number}    {section.upper()}", color=BLUE,
             fontfamily="monospace", weight="bold", size=12)
    fig.text(.95,.932, "EXAMPLE DATA ONLY" if demo else "OFFLINE VALIDATION",
             ha="right", size=11, weight="bold", fontfamily="monospace",
             bbox=dict(facecolor="#FFDA35" if demo else "white", edgecolor="none", pad=5))
    fig.text(.05,.831,title,weight="bold",size=min(29, 1440/max(len(title),1)))
    fig.text(.05,.772,sub,size=12,color=GRAY)
    for y in (.903,.106):
        fig.add_artist(Line2D([.05,.95],[y,y],color=INK,lw=1.2))
    fig.text(.05,.061,note,size=10.5)
    fig.text(.05,.025,"Screening only  /  No ISO 3382 certification",size=9,color=GRAY)
    return fig


def save(fig, name, data):
    CHARTS.mkdir(exist_ok=True)
    fig.savefig(CHARTS / (name+".png"), dpi=200)
    plt.close(fig)
    out = ROOT / "results"
    out.mkdir(exist_ok=True)
    (out / (name+".json")).write_text(json.dumps(data,indent=2,allow_nan=False)+"\n",
                                       encoding="utf-8")
