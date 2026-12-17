"""Small residual 3D U-Net for brain tumor segmentation.

Input:  (N, 2, D, H, W)  channels = T1 with contrast, FLAIR
Output: (N, 3, D, H, W)  logits   = whole tumor, tumor core, enhancing tumor

The model has to run in the browser, so it avoids operations that ONNX Runtime
Web does not support in 3D on the GPU: downsampling uses strided convolutions and
upsampling uses nearest-neighbour resize + convolution (no ConvTranspose3d).
D, H and W must be multiples of 2 ** (len(widths) - 1).
"""

import torch
from torch import nn


class ResBlock(nn.Module):
    def __init__(self, c_in: int, c_out: int, stride: int = 1):
        super().__init__()
        self.conv1 = nn.Conv3d(c_in, c_out, 3, stride=stride, padding=1, bias=False)
        self.norm1 = nn.InstanceNorm3d(c_out, affine=True)
        self.conv2 = nn.Conv3d(c_out, c_out, 3, padding=1, bias=False)
        self.norm2 = nn.InstanceNorm3d(c_out, affine=True)
        self.act = nn.ReLU(inplace=True)
        same = c_in == c_out and stride == 1
        self.skip = nn.Identity() if same else nn.Conv3d(c_in, c_out, 1, stride=stride, bias=False)

    def forward(self, x):
        y = self.act(self.norm1(self.conv1(x)))
        y = self.norm2(self.conv2(y))
        return self.act(y + self.skip(x))


class UpBlock(nn.Module):
    def __init__(self, c_in: int, c_out: int):
        super().__init__()
        self.up = nn.Upsample(scale_factor=2, mode="nearest")
        self.reduce = nn.Conv3d(c_in, c_out, 1, bias=False)
        self.block = ResBlock(c_out, c_out)

    def forward(self, x, skip):
        # Adding the skip (instead of concatenating) halves the peak memory here.
        return self.block(self.up(self.reduce(x)) + skip)


class TumorUNet(nn.Module):
    def __init__(self, in_channels: int = 2, out_channels: int = 3, widths=(16, 32, 64, 128)):
        super().__init__()
        self.stem = ResBlock(in_channels, widths[0])
        self.down = nn.ModuleList(ResBlock(a, b, stride=2) for a, b in zip(widths, widths[1:]))
        self.up = nn.ModuleList(UpBlock(b, a) for a, b in reversed(list(zip(widths, widths[1:]))))
        self.head = nn.Conv3d(widths[0], out_channels, 1)

    def forward(self, x):
        skips = [self.stem(x)]
        for block in self.down:
            skips.append(block(skips[-1]))
        x = skips.pop()
        for block in self.up:
            x = block(x, skips.pop())
        return self.head(x)


def count_parameters(model: nn.Module) -> int:
    return sum(p.numel() for p in model.parameters())


if __name__ == "__main__":
    net = TumorUNet()
    out = net(torch.zeros(1, 2, 32, 32, 32))
    assert out.shape == (1, 3, 32, 32, 32), out.shape
    print(f"ok, {count_parameters(net):,} parameters")
