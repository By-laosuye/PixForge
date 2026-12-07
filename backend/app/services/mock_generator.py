"""Mock 图片生成器。

在没有连接 ComfyUI 的情况下，用纯标准库生成一张确定性的渐变光晕占位图，
让前端界面（画廊、下载、复现）可以完整跑通，无需任何第三方图像库。
"""
import hashlib
import math
import random
import struct
import zlib
from pathlib import Path


def _png_chunk(tag: bytes, data: bytes) -> bytes:
    return (
        struct.pack(">I", len(data))
        + tag
        + data
        + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    )


def _save_png(path: Path, width: int, height: int, rgb_rows: list[bytes]) -> None:
    raw = bytearray()
    for row in rgb_rows:
        raw.append(0)  # filter: None
        raw.extend(row)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", zlib.compress(bytes(raw), 6))
        + _png_chunk(b"IEND", b"")
    )
    path.write_bytes(png)


# 沉稳的深色系调色板；用 alpha 混合而非直接相加，避免多次叠加后过曝泛白
_PALETTE = [
    (34, 150, 180),   # teal
    (48, 120, 210),   # blue
    (86, 90, 210),    # indigo
    (128, 84, 200),   # violet
    (160, 80, 180),   # purple
    (190, 80, 150),   # magenta
]


def generate_mock_image(
    seed: int,
    prompt: str,
    width: int,
    height: int,
    output_path: Path,
) -> Path:
    """生成一张由 seed 决定的抽象渐变图并保存为 PNG。"""
    rng = random.Random(seed if seed >= 0 else int.from_bytes(
        hashlib.md5((prompt + str(seed)).encode()).digest()[:4], "big"
    ))

    # 低分辨率计算光场，再双线性插值放大，保证速度
    long_side = max(width, height)
    scale = max(1, long_side // 256)
    sw, sh = max(2, width // scale), max(2, height // scale)

    orbs = []
    for _ in range(rng.randint(2, 3)):
        orbs.append({
            "cx": rng.uniform(0.18, 0.82),
            "cy": rng.uniform(0.18, 0.82),
            "r": rng.uniform(0.38, 0.72),
            "strength": rng.uniform(0.55, 0.9),
            "color": _PALETTE[rng.randrange(len(_PALETTE))],
        })

    base = (10, 10, 22)
    field: list[list[tuple[float, float, float]]] = []
    for iy in range(sh):
        y = iy / (sh - 1)
        row: list[tuple[float, float, float]] = []
        for ix in range(sw):
            x = ix / (sw - 1)
            r, g, b = float(base[0]), float(base[1]), float(base[2])
            # 用 alpha 混合：每个光球把当前颜色向其颜色插值，结果不会超过调色板亮度
            for orb in orbs:
                dx = (x - orb["cx"]) / orb["r"]
                dy = (y - orb["cy"]) / orb["r"] * (height / width)
                glow = math.exp(-2.2 * (dx * dx + dy * dy)) * orb["strength"]
                a = min(1.0, glow)
                cr, cg, cb = orb["color"]
                r = r * (1 - a) + cr * a
                g = g * (1 - a) + cg * a
                b = b * (1 - a) + cb * a
            # 暗角：四周压暗，画面更沉稳不刺眼
            vx, vy = (x - 0.5) * 2, (y - 0.5) * 2
            vignette = max(0.55, 1.0 - 0.35 * (vx * vx + vy * vy))
            r *= vignette
            g *= vignette
            b *= vignette
            # 极轻微的斜向流光
            diag = (x + y) * 0.5
            row.append((
                min(255, r + diag * 4),
                min(255, g + diag * 3),
                min(255, b + diag * 10),
            ))
        field.append(row)

    # 预计算插值权重
    x_index = [min(sw - 2, int(ix * sw / width)) for ix in range(width)]
    x_weight = [(ix * sw / width) - x_index[ix] for ix in range(width)]
    y_index = [min(sh - 2, int(iy * sh / height)) for iy in range(height)]
    y_weight = [(iy * sh / height) - y_index[iy] for iy in range(height)]

    grain_rng = random.Random(seed + 12345)
    rows: list[bytes] = []
    for oy in range(height):
        y0, y1, wy = y_index[oy], y_index[oy] + 1, y_weight[oy]
        out = bytearray()
        for ox in range(width):
            x0, x1, wx = x_index[ox], x_index[ox] + 1, x_weight[ox]
            p00, p10 = field[y0][x0], field[y0][x1]
            p01, p11 = field[y1][x0], field[y1][x1]
            top = (p00[0] * (1 - wx) + p10[0] * wx,
                   p00[1] * (1 - wx) + p10[1] * wx,
                   p00[2] * (1 - wx) + p10[2] * wx)
            bot = (p01[0] * (1 - wx) + p11[0] * wx,
                   p01[1] * (1 - wx) + p11[1] * wx,
                   p01[2] * (1 - wx) + p11[2] * wx)
            noise = grain_rng.uniform(-3, 3)
            out.append(max(0, min(255, int(top[0] * (1 - wy) + bot[0] * wy + noise))))
            out.append(max(0, min(255, int(top[1] * (1 - wy) + bot[1] * wy + noise))))
            out.append(max(0, min(255, int(top[2] * (1 - wy) + bot[2] * wy + noise))))
        rows.append(bytes(out))

    output_path.parent.mkdir(parents=True, exist_ok=True)
    _save_png(output_path, width, height, rows)
    return output_path
