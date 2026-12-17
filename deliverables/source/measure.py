"""Numbers for the slides and the report that the notebooks do not have yet. Run with ml/.venv, from the ml folder."""
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import ndimage

from explore_data import load, normalize

OUT = Path(__file__).resolve().parent / "figures"


def edges(case):
    """Gradient strength in FLAIR: at the tumor border, inside the tumor, and in healthy brain."""
    scans, label, _ = load(case)
    brain = (scans != 0).any(0)
    flair = ndimage.gaussian_filter(normalize(scans, brain)[0], 1.0)
    g = np.sqrt(sum(d**2 for d in np.gradient(flair)))
    deep = ndimage.binary_erosion(brain, iterations=8)  # away from the outer edge of the brain
    tumor = label > 0
    border = (ndimage.binary_dilation(tumor, iterations=1) & ~ndimage.binary_erosion(tumor, iterations=1)) & deep
    healthy = deep & ~ndimage.binary_dilation(tumor, iterations=3)
    inside = ndimage.binary_erosion(tumor, iterations=3) & deep
    return {"case": case, "border": g[border].mean() if border.any() else np.nan, "healthy": g[healthy].mean(),
            "inside": g[inside].mean() if inside.any() else np.nan,
            "z_tumor": flair[tumor].mean(), "z_healthy": flair[brain & ~tumor].mean()}


def profile(case):
    """FLAIR brightness along a straight line from healthy tissue into the tumor."""
    scans, label, _ = load(case)
    flair = ndimage.gaussian_filter(normalize(scans, (scans != 0).any(0))[0], 1.0)
    z = int((label > 0).sum((0, 1)).argmax())
    ys = (label[:, :, z] > 0).sum(0)
    y = int(ys.argmax())
    xs = np.where(label[:, y, z] > 0)[0]
    return {"case": case, "y": y, "z": z, "first": int(xs.min()), "last": int(xs.max()),
            "flair": [round(float(v), 3) for v in flair[:, y, z]], "label": label[:, y, z].tolist()}


if __name__ == "__main__":
    test = json.loads(Path("results/split.json").read_text())["test"]
    owner = pd.read_csv("results/scans.csv").set_index("case").patient
    with ProcessPoolExecutor(8) as pool:
        table = pd.DataFrame(pool.map(edges, test))
    table["patient"] = owner[table.case].to_numpy()
    p = table.drop(columns="case").groupby("patient").mean()
    out = {"patients": len(p), "border": p.border.mean(), "healthy": p.healthy.mean(), "inside": p.inside.mean(),
           "ratio_mean": (p.border / p.healthy).mean(), "ratio_min": (p.border / p.healthy).min(), "stronger_in": int((p.border > p.healthy).sum()),
           "z_tumor": p.z_tumor.mean(), "z_healthy": p.z_healthy.mean(),
           "profiles": [profile(c) for c in ("BRATS_371", "BRATS_112")]}
    (OUT / "measured.json").write_text(json.dumps(out, default=float))
    print({k: v for k, v in out.items() if k != "profiles"})
    for q in out["profiles"]:
        print(q["case"], q["y"], q["z"], q["first"], q["last"]); print(q["flair"][30:210:4])
