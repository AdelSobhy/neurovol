"""Turns the raw scans into small ready-to-train files in data/prepared.

For every scan: keep FLAIR and T1c, normalize brightness, cut out the brain (160x192x160).
The browser must do exactly the same steps before it runs the model.
Usage:  .venv/Scripts/python prepare_data.py
"""

import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from explore_data import DATA, REGIONS, RESULTS, load, normalize

OUT = Path(__file__).resolve().parent / "data" / "prepared"
CHANNELS = (2, 0)  # T1c, FLAIR: the channel order the model expects
BOX = (160, 192, 160)


def brain_corner(brain: np.ndarray) -> list[int]:
    """Start of a BOX centered on the brain. May be negative; the missing part is filled with 0."""
    corner = []
    for axis, size in enumerate(BOX):
        used = np.where(brain.any(axis=tuple(a for a in range(3) if a != axis)))[0]
        corner.append(int((used[0] + used[-1] + 1) // 2 - size // 2))
    return corner


def cut(volume: np.ndarray, corner: list[int]) -> np.ndarray:
    """Cuts BOX out of the last three axes, filling with 0 outside the image."""
    out = np.zeros(volume.shape[:-3] + BOX, volume.dtype)
    source, target = [], []
    for start, size, length in zip(corner, BOX, volume.shape[-3:]):
        a, b = max(start, 0), min(start + size, length)
        source.append(slice(a, b))
        target.append(slice(a - start, b - start))
    out[(..., *target)] = volume[(..., *source)]
    return out


def prepare(case: str) -> int:
    scans, label, _ = load(case)
    scans = scans[list(CHANNELS)]
    brain = (scans != 0).any(axis=0)
    corner = brain_corner(brain)
    np.save(OUT / f"{case}_image.npy", cut(normalize(scans, brain), corner).astype(np.float16))
    small = cut(label, corner)
    np.save(OUT / f"{case}_label.npy", small)
    return int((label > 0).sum() - (small > 0).sum())  # tumor voxels lost by cutting


def regions(label: np.ndarray) -> np.ndarray:
    """Label map -> 3 yes/no maps in the order WT, TC, ET."""
    return np.stack([np.isin(label, values) for values in REGIONS.values()])


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    split = json.loads((RESULTS / "split.json").read_text())
    cases = [c for part in split.values() for c in part]
    with ProcessPoolExecutor(8) as pool:
        lost = list(pool.map(prepare, cases))
    print(f"{len(cases)} scans prepared, {sum(lost)} tumor voxels lost in total")


if __name__ == "__main__":
    main()
