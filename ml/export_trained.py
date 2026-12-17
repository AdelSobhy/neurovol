"""Saves the trained models as ONNX files for the browser, plus 5 test brains to check them there.

Usage:  .venv/Scripts/python export_trained.py      then open http://localhost:5180/trained.html
"""

import json

import numpy as np
import onnx
import onnxruntime as ort
import pandas as pd
import torch
from torch import nn

from explore_data import RESULTS
from train import HERE, build_model, read_case

OUT = HERE / "spike" / "trained"


class PreciseNorm(nn.Module):
    """Same result as InstanceNorm3d or GroupNorm, but it averages in stages.

    The browser adds up millions of 32-bit numbers in one go, and the rounding errors moved up to
    0.08 Dice. Averaging along z, then y, then x keeps every sum short, so the errors disappear.
    """

    def __init__(self, norm: nn.Module):
        super().__init__()
        self.groups = norm.num_groups if isinstance(norm, nn.GroupNorm) else norm.num_features
        self.eps, self.weight, self.bias = norm.eps, norm.weight, norm.bias

    @staticmethod
    def average(x):
        for axis in (5, 4, 3, 2):
            x = x.mean(axis, keepdim=True)
        return x

    def forward(self, x):
        n, channels, *size = x.shape
        y = x.reshape(n, self.groups, channels // self.groups, *size)
        y = y - self.average(y)
        y = (y / torch.sqrt(self.average(y * y) + self.eps)).reshape(n, channels, *size)
        return y * self.weight.view(1, -1, 1, 1, 1) + self.bias.view(1, -1, 1, 1, 1)


def use_precise_norm(module: nn.Module) -> None:
    for name, child in module.named_children():
        if isinstance(child, (nn.InstanceNorm3d, nn.GroupNorm)):
            setattr(module, name, PreciseNorm(child))
        else:
            use_precise_norm(child)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    # 5 test scans from the smallest to the largest tumor
    scores = pd.read_csv(RESULTS / "scores_ours_test.csv").drop_duplicates("patient").sort_values("WT_true_cm3")
    cases = scores.case.iloc[np.linspace(0, len(scores) - 1, 5).round().astype(int)].tolist()
    inputs = {}
    for case in cases:
        image, label = read_case(case)
        inputs[case] = np.array(image, dtype=np.float32)
        inputs[case].tofile(OUT / f"{case}_image.bin")
        np.asarray(label).tofile(OUT / f"{case}_label.bin")
    for name in ("ours", "segresnet"):
        net = build_model(name).eval()
        net.load_state_dict(torch.load(HERE / "runs" / name / "best.pt", weights_only=True, map_location="cpu"))
        net.cuda()
        answers = {}
        for case, x in inputs.items():
            with torch.no_grad():
                answers[case] = net(torch.from_numpy(x)[None].cuda()).cpu().numpy()[0] > 0
        net.cpu()
        use_precise_norm(net)
        path = OUT / f"{name}.onnx"
        example = torch.from_numpy(inputs[cases[0]])[None]
        torch.onnx.export(net, (example,), str(path), input_names=["image"], output_names=["logits"],
                          opset_version=17, dynamo=False)
        onnx.checker.check_model(str(path))
        session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
        for case, x in inputs.items():
            found = answers[case]
            # one byte per voxel: 1 = WT, 2 = TC, 4 = ET
            (found[0] * 1 + found[1] * 2 + found[2] * 4).astype(np.uint8).tofile(OUT / f"{case}_{name}.bin")
            different = (session.run(None, {"image": x[None]})[0][0] > 0) != found
            print(f"{name} {case}: {int(different.sum())} answers differ between PyTorch and ONNX")
        print(f"{name}: {path.stat().st_size / 1e6:.1f} MB")
    (OUT / "cases.json").write_text(json.dumps(cases))


if __name__ == "__main__":
    main()
