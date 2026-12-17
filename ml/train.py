"""Trains one model. Every model gets the same patients, the same recipe and the same number of steps.

Usage:
  .venv/Scripts/python train.py --model ours              full training
  .venv/Scripts/python train.py --model segresnet
  .venv/Scripts/python train.py --model ours --overfit    quick check: can it learn 4 scans by heart?
Stopping is safe: start the same command again and it continues from the last checkpoint.
The test scans are never used here.
"""

import argparse
import csv
import json
import math
import time
from pathlib import Path

import numpy as np
import torch
from torch.utils.data import DataLoader, Dataset

from model import TumorUNet, count_parameters
from prepare_data import OUT as PREPARED
from prepare_data import regions

HERE = Path(__file__).resolve().parent
REGION_NAMES = ("WT", "TC", "ET")
# 16-bit numbers make training faster and smaller. SegResNet's inner values grow too large for
# float16 (our first run turned into NaN after about 1,400 steps), so it uses bfloat16, which has a larger range.
PRECISION = {"ours": torch.float16, "segresnet": torch.bfloat16}


def build_model(name: str) -> torch.nn.Module:
    if name == "ours":
        return TumorUNet(2, 3, (24, 48, 96, 192))
    if not hasattr(torch.jit, "interface"):  # MONAI 1.6.2 needs this with torch 2.16
        torch.jit.interface = lambda c: c
    from monai.networks.nets import SegResNet

    return SegResNet(3, init_filters=16, in_channels=2, out_channels=3)


def read_case(case: str):
    return (np.load(PREPARED / f"{case}_image.npy", mmap_mode="r"),
            np.load(PREPARED / f"{case}_label.npy", mmap_mode="r"))


def shift(volume: np.ndarray, offset) -> np.ndarray:
    """Moves the last three axes by a few voxels, filling with 0."""
    out = np.zeros_like(volume)
    source = tuple(slice(max(-o, 0), min(n - o, n)) for o, n in zip(offset, volume.shape[-3:]))
    target = tuple(slice(max(o, 0), min(n + o, n)) for o, n in zip(offset, volume.shape[-3:]))
    out[(..., *target)] = volume[(..., *source)]
    return out


class WholeBrains(Dataset):
    """Random training examples with random changes.

    Always the whole brain, not small blocks: the normalization layers use averages over the
    input, so a model trained on blocks marked up to twice too much tumor on a whole brain.
    Picks a patient first and then one of their scans, so patients with 10 scans don't dominate.
    """

    def __init__(self, cases, owner, length, seed):
        patients = {}
        for case in cases:
            patients.setdefault(owner[case], []).append(case)
        self.patients, self.length, self.seed = list(patients.values()), length, seed

    def __len__(self):
        return self.length

    def __getitem__(self, index):
        rng = np.random.default_rng((self.seed, index))
        scans = self.patients[rng.integers(len(self.patients))]
        image, label = read_case(scans[rng.integers(len(scans))])
        offset = rng.integers(-8, 9, 3)
        x, label = shift(np.array(image, dtype=np.float32), offset), shift(np.asarray(label), offset)
        for axis in range(3):
            if rng.random() < 0.5:
                x, label = np.flip(x, axis + 1), np.flip(label, axis)
        x, brain = x.copy(), (x != 0).any(0)
        for i in range(len(x)):  # other scanners give other brightness, contrast and noise
            if rng.random() < 0.5:
                x[i] = np.where(brain, x[i] * np.float32(rng.uniform(0.8, 1.25)) + np.float32(rng.uniform(-0.2, 0.2)), 0)
            if rng.random() < 0.2:
                x[i] += rng.standard_normal(brain.shape, dtype=np.float32) * np.float32(rng.uniform(0, 0.15)) * brain
        return torch.from_numpy(x), torch.from_numpy(label.copy())


def to_regions(label: torch.Tensor) -> torch.Tensor:
    """Same as prepare_data.regions, on the GPU: labels (N,X,Y,Z) -> WT, TC, ET maps."""
    return torch.stack([label > 0, label > 1, label > 2], dim=1).float()


def loss_function(logits, target):
    """Dice loss (overlap) + cross-entropy (every voxel counts)."""
    logits = logits.float()
    p = logits.sigmoid()
    axes = (0, 2, 3, 4)
    overlap = (2 * (p * target).sum(axes) + 1) / (p.sum(axes) + target.sum(axes) + 1)
    return (1 - overlap).mean() + torch.nn.functional.binary_cross_entropy_with_logits(logits, target)


@torch.no_grad()
def evaluate(net, cases, precision) -> np.ndarray:
    """Dice per scan and region on the whole brain in one pass, exactly like in the browser."""
    net.eval()
    scores = []
    for case in cases:
        image, label = read_case(case)
        x = torch.from_numpy(np.array(image, dtype=np.float32))[None].cuda()
        truth = torch.from_numpy(regions(np.asarray(label))).cuda()
        with torch.autocast("cuda", precision):
            found = net(x)[0] > 0
        total = found.sum((1, 2, 3)) + truth.sum((1, 2, 3))
        both = (found & truth).sum((1, 2, 3))
        scores.append(torch.where(total == 0, 1.0, 2 * both / total.clamp(min=1)).cpu().numpy())
    net.train()
    return np.array(scores)


def patient_mean(scores, cases, owner) -> np.ndarray:
    """Average over patients, so patients with several scans don't count more."""
    ids = np.array([owner[c] for c in cases])
    return np.mean([scores[ids == p].mean(0) for p in np.unique(ids)], axis=0)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", choices=["ours", "segresnet"], required=True)
    parser.add_argument("--steps", type=int, default=20000)
    parser.add_argument("--batch", type=int, default=1)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--validate-every", type=int, default=1000)
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--overfit", action="store_true")
    args = parser.parse_args()

    torch.manual_seed(0)
    torch.backends.cudnn.benchmark = True
    split = json.loads((HERE / "results" / "split.json").read_text())
    with open(HERE / "results" / "scans.csv") as file:
        owner = {row["case"]: row["patient"] for row in csv.DictReader(file)}
    train, val = split["train"], split["val"]
    if args.overfit:
        train = val = train[::100][:4]
    folder = HERE / "runs" / (args.model + ("_overfit" if args.overfit else ""))
    folder.mkdir(parents=True, exist_ok=True)

    net = build_model(args.model).cuda()
    optimizer = torch.optim.AdamW(net.parameters(), lr=args.lr, weight_decay=1e-4)
    warmup = min(500, args.steps // 10)
    schedule = torch.optim.lr_scheduler.LambdaLR(
        optimizer, lambda s: min((s + 1) / warmup, 0.5 * (1 + math.cos(math.pi * min(s / args.steps, 1)))))
    precision = PRECISION[args.model]
    scaler = torch.amp.GradScaler(enabled=precision == torch.float16)
    step, best, log = 0, 0.0, []
    last = folder / "last.pt"
    if last.exists():
        state = torch.load(last, weights_only=True)
        if state["steps"] != args.steps:
            raise SystemExit(f"{last} belongs to a run of {state['steps']} steps. Use that number or delete the folder.")
        net.load_state_dict(state["net"])
        optimizer.load_state_dict(state["optimizer"])
        schedule.load_state_dict(state["schedule"])
        scaler.load_state_dict(state["scaler"])
        step, best, log = state["step"], state["best"], state["log"]
        print(f"continuing from step {step}")
    print(f"{args.model}: {count_parameters(net):,} parameters, {len(train)} training scans, {len(val)} validation scans")

    data = WholeBrains(train, owner, (args.steps - step) * args.batch, seed=step)
    loader = DataLoader(data, args.batch, num_workers=args.workers, pin_memory=True, persistent_workers=False)
    total, began, waiting, mark = 0.0, time.time(), 0.0, time.time()
    for x, y in loader:
        waiting += time.time() - mark
        x, y = x.cuda(non_blocking=True), to_regions(y.cuda(non_blocking=True))
        optimizer.zero_grad(set_to_none=True)
        with torch.autocast("cuda", precision):
            logits = net(x)
        loss = loss_function(logits, y)
        scaler.scale(loss).backward()
        scaler.unscale_(optimizer)
        torch.nn.utils.clip_grad_norm_(net.parameters(), 5.0)
        scaler.step(optimizer)
        scaler.update()
        schedule.step()
        step += 1
        total += loss.item()

        if step % args.validate_every == 0 or step == args.steps:
            seconds = time.time() - began
            count = (step - 1) % args.validate_every + 1
            if not math.isfinite(total):
                raise SystemExit(f"step {step}: the loss is not a number, training is broken. Stopped; last.pt is the last good state.")
            dice = patient_mean(evaluate(net, val, precision), val, owner)
            log.append({"step": step, "loss": total / count, **{n: float(d) for n, d in zip(REGION_NAMES, dice)}})
            improved = dice.mean() > best
            if improved:
                best = float(dice.mean())
                torch.save(net.state_dict(), folder / "best.pt")
            torch.save({"net": net.state_dict(), "optimizer": optimizer.state_dict(), "schedule": schedule.state_dict(),
                        "scaler": scaler.state_dict(), "step": step, "steps": args.steps, "best": best, "log": log}, last)
            (folder / "log.json").write_text(json.dumps(log, indent=1))
            print(f"step {step}: loss {total / count:.3f}, validation Dice " +
                  ", ".join(f"{n} {d:.3f}" for n, d in zip(REGION_NAMES, dice)) +
                  f"{'  <- best' if improved else ''}  ({seconds / count:.2f} s/step, {100 * waiting / seconds:.0f}% waiting for data, "
                  f"{torch.cuda.max_memory_allocated() / 2**30:.1f} GB)", flush=True)
            total, began, waiting = 0.0, time.time(), 0.0
        mark = time.time()


if __name__ == "__main__":
    main()
