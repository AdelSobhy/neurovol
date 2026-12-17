"""Pictures made from the scans and the model. Run from the ml folder with PYTHONPATH=. and ml/.venv."""
import json
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import torch
from matplotlib.colors import ListedColormap
from matplotlib.patches import Patch
from PIL import Image

from charts import TISSUE
from explore_data import load
from train import build_model, read_case

OUT = Path(__file__).resolve().parent / "figures"
THEMES = {"dark": ("#0B0E13", "#E6EDF3", "#8B98A8"), "light": ("white", "#191919", "#555555")}
COLORS = ListedColormap(list(TISSUE.values()))


def gray(ax, scan, drawn=None, high=None):
    ax.imshow(scan.T, cmap="gray", origin="lower", vmin=min(0, scan.min()), vmax=high)
    if drawn is not None:
        ax.imshow(np.ma.masked_equal(drawn.T, 0), cmap=COLORS, vmin=1, vmax=3, origin="lower", interpolation="nearest", alpha=0.85)
    ax.axis("off")


def save(fig, name):
    fig.savefig(OUT / f"{name}.png", dpi=220, facecolor=fig.get_facecolor(), bbox_inches="tight", pad_inches=0.04)
    plt.close(fig)


def window(volume):
    brain = (volume != 0).any(0)
    x, y = np.where(brain.any(2))
    return slice(max(x.min() - 4, 0), x.max() + 5), slice(max(y.min() - 4, 0), y.max() + 5)


def main():
    plt.rcParams["font.family"] = "Calibri"
    # flat slices of one patient, as they come out of the scanner
    scans, label, _ = load("BRATS_112")
    wx, wy = window(scans)
    high = np.percentile(scans[0][scans[0] > 0], 99.5)
    levels = [35, 50, 65, 80, 95, 110]
    fig, axes = plt.subplots(2, 3, figsize=(7.2, 6.1), facecolor="black")
    for ax, z in zip(axes.flat, levels):
        gray(ax, scans[0][wx, wy, z], high=high)
        ax.text(0.03, 0.95, f"slice {z}", transform=ax.transAxes, color="#37E0C8", fontsize=13, va="top")
    fig.subplots_adjust(0, 0, 1, 1, 0.02, 0.02)
    save(fig, "slices")
    for i, z in enumerate(range(25, 125, 12)):  # transparent slices for the 3D stack
        s = np.clip(scans[0][wx, wy, z] / high, 0, 1)
        rgba = np.dstack([s, s, s, (scans[:, wx, wy, z] != 0).any(0)])
        Image.fromarray((np.transpose(rgba, (1, 0, 2))[::-1] * 255).astype(np.uint8)).save(OUT / f"layer_{i}.png")

    # model answers for the best, middle and worst test patient
    net = build_model("ours").cuda().eval()
    net.load_state_dict(torch.load("runs/ours/best.pt", weights_only=True))
    found = {}
    for case in ("BRATS_112", "BRATS_371", "BRATS_232"):
        with torch.no_grad():
            f = (net(torch.from_numpy(np.array(read_case(case)[0], np.float32))[None].cuda())[0] > 0).cpu().numpy()
        found[case] = np.select([f[2], f[1], f[0]], [3, 2, 1], 0)

    for theme, (back, ink, muted) in THEMES.items():
        # the four MRI types and the expert's drawing
        fig, axes = plt.subplots(2, 5, figsize=(13, 6.3), facecolor=back)
        for row, (case, name) in zip(axes, (("BRATS_371", "Patient A"), ("BRATS_112", "Patient B"))):
            scans, label, _ = load(case)
            wx, wy = window(scans)
            z = int((label > 0).sum((0, 1)).argmax())
            for ax, i, title in zip(row, (0, 1, 2, 3), ("FLAIR", "T1", "T1c (with contrast)", "T2")):
                gray(ax, scans[i][wx, wy, z], high=np.percentile(scans[i][scans[i] > 0], 99.5))
                if case == "BRATS_371":
                    ax.set_title(title, color=ink, fontsize=15)
            gray(row[4], scans[0][wx, wy, z], label[wx, wy, z], np.percentile(scans[0][scans[0] > 0], 99.5))
            if case == "BRATS_371":
                row[4].set_title("Expert's drawing", color=ink, fontsize=15)
            row[0].text(-0.04, 0.5, name, transform=row[0].transAxes, rotation=90, va="center", ha="right", color=muted, fontsize=14)
        fig.subplots_adjust(0.03, 0, 1, 0.94, 0.03, 0.03)
        save(fig, f"examples_{theme}")

        fig, axes = plt.subplots(2, 3, figsize=(9.6, 7.6), facecolor=back)
        for column, (case, name) in enumerate((("BRATS_112", "Best"), ("BRATS_371", "Middle"), ("BRATS_232", "Worst"))):
            image, label = read_case(case)
            image, label = np.array(image[1], np.float32), np.array(label)
            image = np.where(image == 0, image.min(), image)
            z = int((label > 0).sum((0, 1)).argmax())
            for row, drawn in enumerate((label, found[case])):
                ax = axes[row, column]
                part = (slice(6, 154), slice(8, 184), z)
                ax.imshow(image[part].T, cmap="gray", origin="lower", vmin=image.min(), vmax=np.percentile(image, 99.7))
                ax.imshow(np.ma.masked_equal(drawn[part].T, 0), cmap=COLORS, vmin=1, vmax=3, origin="lower", interpolation="nearest", alpha=0.85)
                ax.axis("off")
                if column == 0:
                    ax.text(-0.04, 0.5, ("Expert", "Our model")[row], transform=ax.transAxes, rotation=90, va="center", ha="right", color=ink, fontsize=15)
            axes[0, column].set_title(name, color=ink, fontsize=16)
        fig.subplots_adjust(0.04, 0, 1, 0.94, 0.03, 0.03)
        save(fig, f"predictions_{theme}")

    # crops of the app pictures
    for path in OUT.glob("[AB]_*.png"):
        if any(word in path.name for word in ("app", "multi", "crop")):
            continue
        Image.open(path).convert("RGB").crop((640, 390, 1640, 1230)).save(OUT / f"crop_{path.name}")


if __name__ == "__main__":
    main()
