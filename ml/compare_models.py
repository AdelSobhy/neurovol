"""Measures the cost of our model and of well-known models on this PC.

All models get the same job: 2 input scans, 3 output regions, one 128x128x128 block.
Weights are untrained, so this compares size, speed and memory, NOT accuracy.
Writes results/model_costs.json and one .onnx file per model for the browser test.

Usage:  .venv/Scripts/python compare_models.py
"""

import gc
import json
import time
import warnings
from pathlib import Path

import torch

if not hasattr(torch.jit, "interface"):  # MONAI 1.6.2 needs this with torch 2.16
    torch.jit.interface = lambda c: c

from monai.losses import DiceCELoss
from monai.networks.nets import UNETR, AttentionUnet, DynUNet, SegResNet, SwinUNETR
from torch.utils.flop_counter import FlopCounterMode

from model import TumorUNet, count_parameters

warnings.filterwarnings("ignore")
HERE = Path(__file__).resolve().parent
ONNX_DIR = HERE / "spike" / "compare"
SIZE = 128
IN, OUT = 2, 3


def nnunet_like():
    # The layout nnU-Net picks for BraTS-sized blocks: 6 levels, up to 320 channels.
    kernels, strides = [3] * 6, [1, 2, 2, 2, 2, 2]
    return DynUNet(3, IN, OUT, kernels, strides, strides[1:], filters=[32, 64, 128, 256, 320, 320])


MODELS = {
    "Ours (small)": ("CNN", lambda: TumorUNet(IN, OUT, (16, 32, 64, 128))),
    "Ours (medium)": ("CNN", lambda: TumorUNet(IN, OUT, (24, 48, 96, 192))),
    "SegResNet": ("CNN", lambda: SegResNet(3, init_filters=16, in_channels=IN, out_channels=OUT)),
    "Attention U-Net": ("CNN", lambda: AttentionUnet(3, IN, OUT, (32, 64, 128, 256, 320), (2, 2, 2, 2))),
    "nnU-Net (layout)": ("CNN", nnunet_like),
    "UNETR": ("Transformer", lambda: UNETR(IN, OUT, (SIZE,) * 3)),
    "Swin UNETR": ("Transformer", lambda: SwinUNETR(in_channels=IN, out_channels=OUT, feature_size=48)),
}


def gpu_seconds(net, x) -> float:
    times = []
    with torch.no_grad(), torch.autocast("cuda", torch.float16):
        for _ in range(6):
            torch.cuda.synchronize()
            start = time.perf_counter()
            net(x)
            torch.cuda.synchronize()
            times.append(time.perf_counter() - start)
    return sorted(times[1:])[2]  # median, without the warm-up run


def training_memory_gb(net, x, y) -> float:
    net.train()
    torch.cuda.empty_cache()
    torch.cuda.reset_peak_memory_stats()
    with torch.autocast("cuda", torch.float16):
        loss = DiceCELoss(sigmoid=True)(net(x).float(), y)
    loss.backward()
    return torch.cuda.max_memory_allocated() / 2**30


def main() -> None:
    (HERE / "results").mkdir(exist_ok=True)
    ONNX_DIR.mkdir(parents=True, exist_ok=True)
    vram = torch.cuda.get_device_properties(0).total_memory / 2**30
    x = torch.randn(1, IN, SIZE, SIZE, SIZE)
    y = (torch.rand(1, OUT, SIZE, SIZE, SIZE) > 0.9).float()
    rows = []
    for name, (kind, build) in MODELS.items():
        torch.manual_seed(0)
        net = build().eval()
        row = {"model": name, "type": kind, "params_m": count_parameters(net) / 1e6}

        slug = "".join(c if c.isalnum() else "_" for c in name.lower()).strip("_")
        path = ONNX_DIR / f"{slug}.onnx"
        try:
            torch.onnx.export(net, (x,), str(path), input_names=["image"], output_names=["logits"],
                              opset_version=17, dynamo=False)
            row["onnx"], row["onnx_mb"] = slug, path.stat().st_size / 1e6
        except Exception as error:
            row["onnx_error"] = f"{type(error).__name__}: {str(error)[:200]}"

        net = net.cuda()
        for key, measure in {
            "gflops": lambda: measure_gflops(net, x.cuda()),
            "gpu_s": lambda: gpu_seconds(net, x.cuda()),
            "train_gb": lambda: training_memory_gb(net, x.cuda(), y.cuda()),
        }.items():
            try:
                row[key] = measure()
            except torch.cuda.OutOfMemoryError:
                row[key] = None
        # Windows lets PyTorch spill into normal RAM instead of failing, which is very slow.
        row["fits_gpu"] = bool(row["train_gb"] and row["train_gb"] < vram)
        rows.append(row)
        print({k: round(v, 3) if isinstance(v, float) else v for k, v in row.items()}, flush=True)
        del net
        gc.collect()
        torch.cuda.empty_cache()

    result = {"gpu": torch.cuda.get_device_name(0), "vram_gb": vram, "size": SIZE, "rows": rows}
    (HERE / "results" / "model_costs.json").write_text(json.dumps(result, indent=2))


def measure_gflops(net, x) -> float:
    with torch.no_grad(), FlopCounterMode(display=False) as counter:
        net(x)
    return counter.get_total_flops() / 2 / 1e9  # multiply-adds, as papers usually report


if __name__ == "__main__":
    main()
