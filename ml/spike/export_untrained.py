"""Exports UNTRAINED models plus a reference input/output, to test speed and
correctness of 3D inference in the browser. The predictions are meaningless.

Usage (from the ml folder):  .venv/Scripts/python spike/export_untrained.py
"""

import json
import sys
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import torch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from model import TumorUNet, count_parameters  # noqa: E402

VARIANTS = {
    "small": (16, 32, 64, 128),
    "medium": (24, 48, 96, 192),
    "large": (32, 64, 128, 256),
}
SIZE = 128  # patch edge, in voxels
CHECK_SIZE = 64  # smaller patch, used to compare the numbers against Python


def main() -> None:
    info = {"size": SIZE, "checkSize": CHECK_SIZE, "models": []}
    rng = np.random.default_rng(0)
    sample = rng.standard_normal((1, 2, CHECK_SIZE, CHECK_SIZE, CHECK_SIZE), dtype=np.float32)
    sample.tofile(HERE / "check_input.bin")

    for name, widths in VARIANTS.items():
        torch.manual_seed(0)
        net = TumorUNet(widths=widths).eval()
        path = HERE / f"{name}.onnx"
        torch.onnx.export(
            net,
            (torch.from_numpy(sample),),
            str(path),
            input_names=["image"],
            output_names=["logits"],
            dynamic_axes={k: {2: "d", 3: "h", 4: "w"} for k in ("image", "logits")},
            opset_version=17,
            dynamo=False,
        )
        onnx.checker.check_model(str(path))
        out = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"]).run(None, {"image": sample})[0]
        with torch.no_grad():
            diff = float(np.abs(out - net(torch.from_numpy(sample)).numpy()).max())
        out.astype(np.float32).tofile(HERE / f"{name}_check_output.bin")
        ops = sorted({n.op_type for n in onnx.load(str(path)).graph.node})
        info["models"].append({"name": name, "widths": widths, "parameters": count_parameters(net)})
        print(f"{name}: {count_parameters(net):,} params, {path.stat().st_size / 1e6:.1f} MB, "
              f"max diff PyTorch vs ONNX {diff:.1e}, ops {ops}")

    (HERE / "info.json").write_text(json.dumps(info, indent=2))


if __name__ == "__main__":
    main()
