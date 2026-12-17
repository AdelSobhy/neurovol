"""Chart style and drawing functions for the notebooks, to keep the notebook cells short."""

import matplotlib.pyplot as plt
import numpy as np
from matplotlib.colors import LinearSegmentedColormap, ListedColormap
from matplotlib.patches import Patch

INK, MUTED, GRID, AXIS = "#191919", "#666666", "#e7e7e7", "#c2c2c2"
BLUE, ORANGE, AQUA, GRAY = "#257de0", "#f47230", "#00b894", "#b4b4b4"
TISSUE = {"Edema (swelling)": AQUA, "Non-enhancing core": BLUE, "Enhancing tumor": ORANGE}  # labels 1, 2, 3
DIVERGING = LinearSegmentedColormap.from_list("blue_gray_red", ["#257de0", "#efefef", "#dc3c3d"])

plt.rcParams.update({
    "figure.dpi": 110, "figure.facecolor": "white", "font.size": 10,
    "text.color": INK, "axes.labelcolor": MUTED, "xtick.color": MUTED, "ytick.color": MUTED,
    "axes.edgecolor": AXIS, "axes.spines.top": False, "axes.spines.right": False,
    "axes.titlelocation": "left", "axes.titlesize": 12, "axes.titleweight": "bold", "axes.titlepad": 12,
    "axes.grid": True, "grid.color": GRID, "grid.linewidth": 0.8, "axes.axisbelow": True,
    "legend.frameon": False,
})


def bars(ax, names, values, title, colors=BLUE, fmt="{:.1f}", missing="failed", unit=""):
    """Horizontal bars with the value written at the end of each bar."""
    plain = [0 if v is None or np.isnan(v) else v for v in values]
    y = np.arange(len(names))[::-1]
    ax.barh(y, plain, height=0.62, color=colors)
    for yi, value, shown in zip(y, values, plain):
        text = missing if value is None or np.isnan(value) else fmt.format(value) + unit
        ax.text(shown + max(plain) * 0.015, yi, text, va="center", color=INK, fontsize=9)
    ax.set_yticks(y, names, color=INK)
    ax.set_xlim(0, max(plain) * 1.18)
    ax.set_xticks([])
    ax.grid(False)
    ax.spines["bottom"].set_visible(False)
    ax.tick_params(length=0)
    ax.set_title(title)


def grouped_bars(ax, names, series, title, ylabel, missing="crashed"):
    """Side-by-side columns. series = {legend name: (values, color)}"""
    width = 0.36
    for i, (label, (values, color)) in enumerate(series.items()):
        x = np.arange(len(names)) + (i - (len(series) - 1) / 2) * (width + 0.03)
        ax.bar(x, [v or 0 for v in values], width, color=color, label=label)
        for xi, v in zip(x, values):
            ax.text(xi, (v or 0) + 0.2, missing if v is None else f"{v:.1f}", ha="center", fontsize=9, color=INK)
    ax.set_xticks(range(len(names)), names, color=INK)
    ax.tick_params(axis="x", length=0)
    ax.grid(axis="x", visible=False)
    ax.set_ylabel(ylabel)
    ax.set_title(title)
    ax.legend(loc="upper left")


def legend_of(ax, colors, **kwargs):
    ax.legend(handles=[Patch(color=c, label=n) for n, c in colors.items()], **kwargs)


def show_patient(scans, label, names, title):
    """The slice with the most tumor, in every scan type, plus the expert's drawing."""
    z = int((label > 0).sum(axis=(0, 1)).argmax())
    brain = (scans != 0).any(axis=0)
    xs, ys = np.where(brain.any(axis=2))
    window = (slice(xs.min(), xs.max() + 1), slice(ys.min(), ys.max() + 1), z)
    fig, axes = plt.subplots(1, len(names) + 1, figsize=(13, 4))
    for ax, scan, name in zip(axes, scans, names):
        ax.imshow(scan[window].T, cmap="gray", origin="lower", vmax=np.percentile(scan[brain], 99.5))
        ax.set_title(name)
    flair, drawn = scans[0][window].T, label[window].T
    axes[-1].imshow(flair, cmap="gray", origin="lower", vmax=np.percentile(scans[0][brain], 99.5))
    axes[-1].imshow(np.ma.masked_equal(drawn, 0), cmap=ListedColormap(list(TISSUE.values())), vmin=1, vmax=3,
                    origin="lower", interpolation="nearest", alpha=0.85)
    axes[-1].set_title("Expert's drawing")
    for ax in axes:
        ax.axis("off")
    fig.suptitle(title, x=0.01, ha="left", color=MUTED)
    fig.legend(handles=[Patch(color=c, label=n) for n, c in TISSUE.items()], loc="lower center", ncol=3)
    fig.tight_layout(rect=(0, 0.07, 1, 0.97))


def heatmap(ax, table, title, limit):
    ax.imshow(table.to_numpy(), cmap=DIVERGING, vmin=-limit, vmax=limit, aspect="auto")
    for (row, col), value in np.ndenumerate(table.to_numpy()):
        ax.text(col, row, f"{value:+.1f}" if abs(value) >= 0.05 else "0", ha="center", va="center", color="white" if abs(value) > limit * 0.6 else INK)
    ax.set_xticks(range(table.shape[1]), table.columns, color=INK)
    ax.set_yticks(range(table.shape[0]), table.index, color=INK)
    ax.grid(False)
    ax.tick_params(length=0)
    for spine in ax.spines.values():
        spine.set_visible(False)
    ax.set_title(title)


def learning_curves(axes, logs, regions):
    """One panel per region. logs = {model name: (list of checkpoints, color)}"""
    for ax, (key, name) in zip(axes, regions.items()):
        for label, (log, color) in logs.items():
            ax.plot([r["step"] / 1000 for r in log], [r[key] for r in log], color=color, lw=2, label=label)
        ax.set_title(name)
        ax.set_xlabel("Training steps (thousands)")
        ax.set_ylim(0.5, 1)
    axes[0].set_ylabel("Dice on validation patients")
    axes[0].legend(loc="lower right")


def range_dots(ax, groups, series, title):
    """A dot for the average and a line for its 95% range. series = {name: ([(mean, low, high) or None], color)}"""
    gap = 0.22
    for i, (label, (values, color)) in enumerate(series.items()):
        for j, value in enumerate(values):
            if value is None:
                continue
            mean, low, high = value
            y = -j - (i - (len(series) - 1) / 2) * gap
            ax.plot([low, high], [y, y], color=color, lw=2, solid_capstyle="round")
            ax.plot(mean, y, "o", color=color, ms=9, mec="white", mew=1.5, label=label if j == 0 else None)
            ax.text(high + 0.012, y, f"{mean:.2f}", va="center", fontsize=9, color=INK)
    ax.set_yticks([-j for j in range(len(groups))], groups, color=INK)
    ax.tick_params(axis="y", length=0)
    ax.grid(axis="y", visible=False)
    ax.set_xlim(0.4, 1)
    ax.set_xlabel("Dice (1 = perfect match with the expert)")
    ax.set_title(title)
    ax.legend(loc="upper left", bbox_to_anchor=(1.01, 1))


def show_predictions(rows, columns):
    """rows = [(title, FLAIR volume, [label map per column])]. Shows the slice with the most tumor."""
    fig, axes = plt.subplots(len(rows), len(columns) + 1, figsize=(13, 4.1 * len(rows)), squeeze=False)
    for line, (title, flair, maps) in zip(axes, rows):
        z = int((maps[0] > 0).sum(axis=(0, 1)).argmax())
        flair = np.where(flair == 0, flair.min(), flair)  # black outside the brain
        for ax, drawn, name in zip(line, [None, *maps], ["FLAIR scan", *columns]):
            ax.imshow(flair[:, :, z].T, cmap="gray", origin="lower", vmin=flair.min(), vmax=np.percentile(flair, 99.7))
            if drawn is not None:
                ax.imshow(np.ma.masked_equal(drawn[:, :, z].T, 0), cmap=ListedColormap(list(TISSUE.values())),
                          vmin=1, vmax=3, origin="lower", interpolation="nearest", alpha=0.8)
            ax.set_title("\n\n" + name, fontsize=10)  # empty lines leave room for the row title
            ax.axis("off")
        line[0].annotate(title, (0, 1), (0, 34), xycoords="axes fraction", textcoords="offset points", fontsize=12,
                         fontweight="bold", color=INK, in_layout=False)
    fig.legend(handles=[Patch(color=c, label=n) for n, c in TISSUE.items()], loc="lower center", ncol=3)
    fig.tight_layout(rect=(0, 0.03, 1, 1), h_pad=2.5)
