"""Charts for the white report. Run from the ml folder with PYTHONPATH=. and ml/.venv."""
import json
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

import charts
from charts import BLUE, GRAY, INK, MUTED, ORANGE
from evaluate import confidence, patient_table

OUT = Path(__file__).resolve().parent / "figures"
TEAL = "#0B9C88"
REGIONS = {"WT": "Whole tumor", "TC": "Tumor core", "ET": "Enhancing tumor"}


def save(fig, name):
    fig.tight_layout()
    fig.savefig(OUT / f"report_{name}.png", dpi=220)
    plt.close(fig)


def main():
    ours, rival = (pd.read_csv(f"results/scores_{m}_test.csv") for m in ("ours", "segresnet"))
    logs = {m: pd.DataFrame(json.load(open(f"results/training_{m}.json"))) for m in ("ours", "segresnet")}
    fig, axes = plt.subplots(1, 2, figsize=(10, 3.5))
    for (m, log), color, name in zip(logs.items(), (TEAL, ORANGE), ("Our model", "SegResNet")):
        axes[0].plot(log.step / 1000, log.loss, color=color, lw=2, label=name)
        axes[1].plot(log.step / 1000, log[list(REGIONS)].mean(axis=1), color=color, lw=2, label=name)
    for ax, title, top in zip(axes, ("Training loss", "Validation Dice (average of three regions)"), ((0, 1), (0.5, 0.9))):
        ax.set_title(title), ax.set_ylim(*top), ax.set_xlabel("Training steps (thousands)"), ax.set_xticks(range(0, 21, 5)), ax.legend()
    save(fig, "training")

    both = {"Our model": (patient_table(ours), TEAL), "SegResNet": (patient_table(rival), ORANGE)}
    mean = lambda v: (v.mean(), *confidence(v.to_numpy()))
    series = {n: ([mean(t[f"{r}_dice"]) for r in REGIONS], c) for n, (t, c) in both.items()}
    series["Simple rule (no AI)"] = ([mean(both["Our model"][0].baseline_WT_dice), None, None], GRAY)
    fig, ax = plt.subplots(figsize=(9, 3.6))
    charts.range_dots(ax, list(REGIONS.values()), series, "Average Dice on 31 unseen patients, with 95% ranges")
    save(fig, "results")

    papers = pd.read_csv("results/published_same_data.csv").set_index("model").WT / 100
    names = ["SETR (MLA)", "TransUNet", "CoTr", "U-Net (basic training)", "Attention U-Net", "TransBTS", "UNETR"]
    bars = [(n.split(" (")[0], papers[n]) for n in names] + [("SegResNet *", both["SegResNet"][0].WT_dice.mean()), ("Ours *", both["Our model"][0].WT_dice.mean())]
    fig, axes = plt.subplots(1, 2, figsize=(10, 3.6))
    charts.bars(axes[0], *zip(*bars[::-1]), "Whole tumor Dice", [TEAL] + [GRAY] * 8, "{:.2f}")
    charts.bars(axes[1], ["Ours", "SegResNet", "Attention U-Net", "UNETR"], [10.8, 18.9, 66.7, 384.6], "Model file (MB)", [TEAL] + [GRAY] * 3, "{:.0f}")
    save(fig, "models")

    fig, axes = plt.subplots(1, 2, figsize=(10, 3.9))
    axes[0].plot([0, 270], [0, 270], color=MUTED, lw=1, ls="--")
    axes[0].scatter(ours.WT_true_cm3, ours.WT_found_cm3, s=42, color=TEAL, edgecolor="white")
    axes[0].set_title("Whole tumor volume, 43 test scans"), axes[0].set_xlabel("Expert (cm³)"), axes[0].set_ylabel("Our model (cm³)")
    some = ours.ET_true_cm3 > 0
    axes[1].scatter(ours.ET_true_cm3[some], ours.ET_dice[some], s=42, color=TEAL, edgecolor="white")
    axes[1].set_xscale("log"), axes[1].xaxis.set_major_formatter("{x:g}"), axes[1].axvline(1, color=MUTED, lw=1, ls="--")
    axes[1].set_title("Enhancing tumor: small ones are missed"), axes[1].set_xlabel("True size (cm³, log scale)"), axes[1].set_ylabel("Dice")
    save(fig, "volumes")

    p = next(q for q in json.loads((OUT / "measured.json").read_text())["profiles"] if q["case"] == "BRATS_112")
    flair, x = np.array(p["flair"]), np.arange(100, 151)
    fig, axes = plt.subplots(1, 2, figsize=(10, 3.2))
    axes[0].plot(x - p["last"], flair[x], color=INK, lw=2)
    axes[1].plot(x - p["last"], np.abs(flair[x + 1] - flair[x - 1]) / 2, color=TEAL, lw=2)
    for ax, title in zip(axes, ("FLAIR brightness (z)", "Change of brightness per mm")):
        ax.axvline(0, color=ORANGE, lw=1.5, ls="--"), ax.set_title(title), ax.set_xlabel("Distance from the expert's border (mm); tumor on the left")
    save(fig, "boundary")

    scans = pd.read_csv("results/scans.csv")
    fig, ax = plt.subplots(figsize=(7, 2.9))
    ax.hist(scans.WT_cm3, bins=range(0, 340, 20), color=TEAL, edgecolor="white")
    ax.set_title("Tumor size in the 484 scans"), ax.set_xlabel("Whole tumor volume (cm³)"), ax.set_ylabel("Scans")
    save(fig, "sizes")


if __name__ == "__main__":
    main()
