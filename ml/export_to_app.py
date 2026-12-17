"""Puts the trained model and 3 demo patients into NeuroVol.

The patients come from the test scans, so the model has never seen them.
Usage:  .venv/Scripts/python export_to_app.py      (after export_trained.py)
"""

import shutil

import nibabel as nib
import numpy as np

from explore_data import DATA, SCANS
from train import HERE

DEMOS = HERE.parent / "packages" / "niivue" / "demos"
PATIENTS = {"a": "BRATS_371", "b": "BRATS_112", "c": "BRATS_232"}  # the middle, best and worst test patient


def main() -> None:
    (DEMOS / "models").mkdir(exist_ok=True)
    shutil.copy(HERE / "spike" / "trained" / "ours.onnx", DEMOS / "models" / "tumor.onnx")
    folder = DEMOS / "images" / "tumor"
    folder.mkdir(exist_ok=True)
    for letter, case in PATIENTS.items():
        image = nib.load(DATA / "imagesTr" / f"{case}.nii.gz")
        for scan in ("FLAIR", "T1c"):
            values = np.asarray(image.dataobj[..., SCANS.index(scan)])
            small = np.round(values).astype(np.int16)
            assert np.array_equal(small, values), f"{case} {scan} does not fit in 16-bit whole numbers"
            out = nib.Nifti1Image(small, image.affine)
            out.header.set_xyzt_units("mm")
            path = folder / f"patient_{letter}_{scan.lower()}.nii.gz"
            nib.save(out, path)
            print(f"{path.name}: {path.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
