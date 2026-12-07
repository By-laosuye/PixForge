"""诊断：接口是否真的按 size 参数输出对应尺寸。

用法：在 backend 目录执行  python diagnose_size.py
会分别用 1024x1024 和 1536x1024 各生成一张，打印接口实际返回的图片像素尺寸。
两次结果如果一样 → 接口无视 size（UI 上的尺寸档位对它无效）。
两次结果如果不同且对应 → size 正常生效。
"""
import base64
import json
import subprocess
import tempfile
from pathlib import Path

CONFIG = Path(__file__).parent / "data" / "config.json"

cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
base = cfg["api"]["base_url"].strip().rstrip("/")
key = cfg["api"]["api_key"]
model = cfg["model"]["name"]
url = f"{base}/images/generations"


def png_size(path: Path) -> str:
    """读 PNG 头拿宽高；非 PNG 返回文件前缀提示。"""
    with path.open("rb") as f:
        head = f.read(24)
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        import struct
        w, h = struct.unpack(">II", head[16:24])
        return f"{w}x{h}"
    return "非 PNG（请用图片查看器看属性）"


def request(size: str) -> str:
    payload = json.dumps(
        {"model": model, "prompt": "a simple red apple on white background", "n": 1, "size": size},
        ensure_ascii=False,
    )
    cmd = [
        "curl", "-sS", "-X", "POST", url, "--max-time", "120",
        "-H", f"Authorization: Bearer {key}",
        "-H", "Content-Type: application/json",
        "--data-raw", payload,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    data = json.loads(proc.stdout)

    item = data.get("data", [{}])[0]
    if item.get("b64_json"):
        raw = base64.b64decode(item["b64_json"])
        out = Path(tempfile.gettempdir()) / f"pixforge_size_{size.replace('x', '_')}.png"
        out.write_bytes(raw)
        return f"返回 b64_json → 实际尺寸 {png_size(out)}"
    if item.get("url"):
        img_url = item["url"]
        out = Path(tempfile.gettempdir()) / f"pixforge_size_{size.replace('x', '_')}.img"
        subprocess.run(["curl", "-sS", "-L", img_url, "-o", str(out)], check=True)
        return f"返回 url → 实际尺寸 {png_size(out)}"
    return f"响应里没有图片数据：{json.dumps(data, ensure_ascii=False)[:200]}"


print(f"接口：{base}")
print(f"模型：{model}")
print(f"key：{key[:6]}…{key[-4:]}\n")

for size in ("1024x1024", "1536x1024"):
    print(f"传 size={size} → {request(size)}")

print("\n判断：两次尺寸相同 = 接口无视 size；不同且对应 = size 生效。")
