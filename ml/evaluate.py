"""Final exam: runs a trained model on scans it has never seen and saves one row per scan.

Usage:
  .venv/Scripts/python evaluate.py --model ours --part test
Rules fixed before looking at the test scans: the best.pt checkpoint (chosen on validation),
a 50% cutoff, the whole brain in one pass, no clean-up afterwards, 32-bit numbers as in the browser.
Writes results/scores_<model>_<part>.csv
"""

import argparse
import json

import numpy as np
import pandas as pd
import torch

from explore_data import RESULTS
from prepare_data import regions
from train import HERE, REGION_NAMES, build_model, read_case


@torch.no_grad()
def score(net, case: str, voxel_cm3: float) -> dict:
    image, label = read_case(case)
    found = net(torch.from_numpy(np.array(image, dtype=np.float32))[None].cuda())[0] > 0
    truth = torch.from_numpy(regions(np.asarray(label))).cuda()
    row = {"case": case}
    for name, f, t in zip(REGION_NAMES, found, truth):
        both, f_sum, t_sum = int((f & t).sum()), int(f.sum()), int(t.sum())
        row[f"{name}_dice"] = 1.0 if f_sum + t_sum == 0 else 2 * both / (f_sum + t_sum)
        row[f"{name}_true_cm3"], row[f"{name}_found_cm3"] = t_sum * voxel_cm3, f_sum * voxel_cm3
    return row


def patient_table(scores: pd.DataFrame) -> pd.DataFrame:
    """Average per patient first, so patients with several scans don't count more."""
    return scores.drop(columns="case").groupby("patient").mean()


def confidence(values: np.ndarray, repeats: int = 10000) -> tuple[float, float]:
    """95% range of the mean (bootstrap): how much could it change with other patients?"""
    rng = np.random.default_rng(0)
    means = values[rng.integers(len(values), size=(repeats, len(values)))].mean(1)
    return tuple(np.percentile(means, [2.5, 97.5]))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", choices=["ours", "segresnet"], required=True)
    parser.add_argument("--part", choices=["val", "test"], required=True)
    args = parser.parse_args()

    scans = pd.read_csv(RESULTS / "scans.csv").set_index("case")
    cases = json.loads((RESULTS / "split.json").read_text())[args.part]
    net = build_model(args.model).cuda().eval()
    net.load_state_dict(torch.load(HERE / "runs" / args.model / "best.pt", weights_only=True))
    rows = []
    for case in cases:
        voxel_cm3 = np.prod([float(s) for s in scans.spacing[case].split("x")]) / 1000
        rows.append({"patient": scans.patient[case], **score(net, case, voxel_cm3)})
    scores = pd.DataFrame(rows)
    scores["baseline_WT_dice"] = scans.loc[cases, "baseline_dice_1.0"].to_numpy()  # the rule without AI
    scores.to_csv(RESULTS / f"scores_{args.model}_{args.part}.csv", index=False, float_format="%.4f")

    patients = patient_table(scores)
    print(f"{args.model} on {args.part}: {len(scores)} scans, {len(patients)} patients")
    for column in [f"{n}_dice" for n in REGION_NAMES] + ["baseline_WT_dice"]:
        low, high = confidence(patients[column].to_numpy())
        print(f"  {column:17} mean {patients[column].mean():.3f}  (95% range {low:.3f} to {high:.3f}), "
              f"median {patients[column].median():.3f}, scans below 0.5: {(scores[column] < 0.5).sum()}")


if __name__ == "__main__":
    main()
