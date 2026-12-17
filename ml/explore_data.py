"""Measures every labeled scan once, so the notebook can load the numbers quickly.

Writes results/scans.csv (one row per scan), results/split.json and results/duplicates.json.
The dataset has several scans of the same patient under different names, so this script
also finds them and keeps every patient inside ONE part of the split.
Usage:  .venv/Scripts/python explore_data.py
"""

import hashlib
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import nibabel as nib
import numpy as np
import pandas as pd
from scipy import ndimage
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

HERE = Path(__file__).resolve().parent
DATA = HERE / "data" / "msd" / "Task01_BrainTumour"
RESULTS = HERE / "results"
SCANS = ["FLAIR", "T1", "T1c", "T2"]  # order of the 4 channels, from dataset.json
REGIONS = {"WT": (1, 2, 3), "TC": (2, 3), "ET": (3,)}  # whole tumor, tumor core, enhancing tumor
FLAIR_THRESHOLDS = [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0]


def load(case: str):
    """Returns the scans (4, X, Y, Z) and the label map (X, Y, Z)."""
    image = nib.load(DATA / "imagesTr" / f"{case}.nii.gz")
    label = np.asarray(nib.load(DATA / "labelsTr" / f"{case}.nii.gz").dataobj).astype(np.uint8)
    return np.moveaxis(np.asarray(image.dataobj, dtype=np.float32), -1, 0), label, image.header.get_zooms()[:3]


def normalize(scans: np.ndarray, brain: np.ndarray) -> np.ndarray:
    """Z-score per scan, using brain voxels only: 0 = average brain, 1 = one std brighter."""
    out = np.zeros_like(scans)
    for i, scan in enumerate(scans):
        values = scan[brain]
        out[i][brain] = (values - values.mean()) / (values.std() + 1e-6)
    return out


def dice(a: np.ndarray, b: np.ndarray) -> float:
    total = a.sum() + b.sum()
    return 1.0 if total == 0 else float(2 * np.logical_and(a, b).sum() / total)


def largest_piece(mask: np.ndarray) -> np.ndarray:
    pieces, count = ndimage.label(mask)
    if count == 0:
        return mask
    sizes = np.bincount(pieces.ravel())
    sizes[0] = 0
    return pieces == sizes.argmax()


def shrink(volume: np.ndarray) -> np.ndarray:
    """4x smaller copy, enough to recognise the same brain."""
    x, y, z = (n // 4 for n in volume.shape)
    return volume[: x * 4, : y * 4, : z * 4].reshape(x, 4, y, 4, z, 4).mean((1, 3, 5)).astype(np.float32)


def measure(case: str):
    scans, label, spacing = load(case)
    brain = (scans != 0).any(axis=0)
    z = normalize(scans, brain)
    ml = float(np.prod(spacing)) / 1000  # one voxel in cm3
    box = [int(np.ptp(np.where(brain.any(axis=tuple(a for a in range(3) if a != axis)))[0])) + 1 for axis in range(3)]
    row = {
        "case": case,
        "shape": "x".join(map(str, label.shape)),
        "spacing": "x".join(f"{s:.2f}" for s in spacing),
        "labels": "".join(str(v) for v in np.unique(label)),
        "brain_x": box[0], "brain_y": box[1], "brain_z": box[2],
        "brain_cm3": brain.sum() * ml,
        "bad_values": int((~np.isfinite(scans)).sum()),
        "tumor_outside_brain": int(((label > 0) & ~brain).sum()),
    }
    for name, values in REGIONS.items():
        row[f"{name}_cm3"] = np.isin(label, values).sum() * ml
    # How bright is each tissue, in each scan type?
    for tissue, mask in {"healthy": brain & (label == 0), "edema": label == 1, "core": label == 2, "enhancing": label == 3}.items():
        for i, scan in enumerate(SCANS):
            row[f"z_{tissue}_{scan}"] = float(z[i][mask].mean()) if mask.any() else np.nan
    # A no-AI baseline: call everything bright in FLAIR a tumor and keep the largest piece.
    flair, tumor = ndimage.gaussian_filter(z[0], 1.0), label > 0
    for t in FLAIR_THRESHOLDS:
        row[f"baseline_dice_{t}"] = dice(largest_piece((flair > t) & brain), tumor)
    fingerprint = {"outline": hashlib.md5(np.packbits(brain).tobytes()).hexdigest(),
                   "T1": shrink(z[1]), "T2": shrink(z[3]), "brain": shrink(brain.astype(np.float32))}
    return row, fingerprint


def find_patients(prints: list) -> tuple[np.ndarray, np.ndarray]:
    """Same patient = exactly the same brain outline, or nearly the same image (correlation > 0.8) in T1 and T2."""
    n = len(prints)
    inside = np.min([p["brain"] for p in prints], axis=0) > 0.99  # voxels that are brain in every scan
    alike = np.ones((n, n), bool)
    for scan in ("T1", "T2"):
        alike &= np.corrcoef(np.stack([p[scan][inside] for p in prints])) > 0.8
    outline = np.array([p["outline"] for p in prints])
    same = alike | (outline[:, None] == outline[None])
    count, patient = connected_components(csr_matrix(same), directed=False)
    return patient, same


def random_split_leak(patient: np.ndarray, repeats: int = 1000) -> float:
    """If we split scans at random, how many test scans have the same patient in training?"""
    rng, n, leaks = np.random.default_rng(0), len(patient), []
    for _ in range(repeats):
        order = rng.permutation(n)
        test, train = order[: n // 10], order[n // 5 :]
        leaks.append(np.isin(patient[test], patient[train]).mean())
    return float(np.mean(leaks))


def make_split(table: pd.DataFrame) -> dict:
    """About 80/10/10, by patient. Patients are sorted by tumor size first, so every part gets
    small and large tumors. Patients with more than 3 scans go to training."""
    rng = np.random.default_rng(42)
    patients = table.groupby("patient").agg(size=("WT_cm3", "mean"), scans=("case", "count"))
    part = pd.Series("train", index=patients.index)
    ids = patients[patients.scans <= 3].sort_values("size").index.to_numpy()
    for start in range(0, len(ids), 9):
        group = rng.permutation(ids[start : start + 9])
        part[group[:1]] = "val"
        part[group[1:2]] = "test"
    where = table["patient"].map(part)
    return {name: table.loc[where == name, "case"].tolist() for name in ("train", "val", "test")}


def main() -> None:
    RESULTS.mkdir(exist_ok=True)
    cases = sorted(p.name[:-7] for p in (DATA / "labelsTr").glob("BRATS_*.nii.gz"))
    rows, prints = [], []
    with ProcessPoolExecutor(8) as pool:
        for i, (row, fingerprint) in enumerate(pool.map(measure, cases), 1):
            rows.append(row)
            prints.append(fingerprint)
            if i % 100 == 0 or i == len(cases):
                print(f"{i}/{len(cases)}", flush=True)
    table = pd.DataFrame(rows)
    patient, same = find_patients(prints)
    table.insert(1, "patient", patient)
    table.to_csv(RESULTS / "scans.csv", index=False, float_format="%.4f")

    split = make_split(table)
    (RESULTS / "split.json").write_text(json.dumps(split, indent=1))
    owner = dict(zip(table["case"], table["patient"]))
    groups = {k: {owner[c] for c in v} for k, v in split.items()}
    assert not (groups["train"] & groups["val"] or groups["train"] & groups["test"] or groups["val"] & groups["test"])
    sizes = np.bincount(patient)
    info = {
        "scans": len(cases),
        "patients": len(sizes),
        "patients_with_several_scans": int((sizes > 1).sum()),
        "most_scans_of_one_patient": int(sizes.max()),
        "leak_with_random_split": random_split_leak(patient),
        "split_scans": {k: len(v) for k, v in split.items()},
        "split_patients": {k: len(v) for k, v in groups.items()},
    }
    (RESULTS / "duplicates.json").write_text(json.dumps(info, indent=2))
    print(json.dumps(info, indent=2))


if __name__ == "__main__":
    main()
