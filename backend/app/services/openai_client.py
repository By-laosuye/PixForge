"""OpenAI 兼容图像生成接口。

对接格式：
    POST {base_url}/images/generations
    Authorization: Bearer {api_key}
    {"model": "模型名", "prompt": "提示词", "n": 1}

generate() 返回图片 URL 或 data URI 列表，供生成流程写入任务结果。
"""
from pathlib import Path
from typing import Any

import httpx

from .config_store import api_base_url, api_key, configured_model

import asyncio
import json as _json
import logging
import subprocess

_logger = logging.getLogger("pixforge.openai")


async def _post_via_curl(url: str, headers: dict[str, str], payload: dict[str, Any], timeout: int) -> dict[str, Any]:
    """Windows 自带 curl 使用 Schannel（与浏览器同款 TLS 栈），作为 httpx 被 reset 时的兜底。"""
    cmd = ["curl", "-sS", "-X", "POST", url, "--max-time", str(timeout)]
    for key, value in headers.items():
        cmd.extend(["-H", f"{key}: {value}"])
    cmd.extend(["--data-raw", _json.dumps(payload, ensure_ascii=False)])

    def _run() -> dict[str, Any]:
        proc = subprocess.run(
            cmd, capture_output=True, text=True,
            encoding="utf-8", errors="replace", timeout=timeout + 10,
        )
        body = proc.stdout.strip()
        if not body:
            raise RuntimeError(f"curl 无响应: {proc.stderr.strip()}")
        try:
            return _json.loads(body)
        except _json.JSONDecodeError:
            raise RuntimeError(f"接口返回非 JSON: {body[:200]}")

    return await asyncio.to_thread(_run)


class OpenAICompatibleClient:
    async def generate(
        self,
        prompt: str,
        model: str | None = None,
        n: int = 1,
        size: str | None = None,
    ) -> list[str]:
        """调用兼容接口，返回图片地址列表（URL 或 data URI）。"""
        base = api_base_url()
        if not base:
            raise ValueError("尚未配置接口地址")

        url = f"{base}/images/generations"
        # 带浏览器 UA 与常见请求头：部分中转站会对 python-httpx 这类客户端 UA
        # 直接 reset 连接，而浏览器 UA 可以正常通过。
        headers = {
            "Authorization": f"Bearer {api_key()}",
            "Content-Type": "application/json",
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            ),
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        }
        payload: dict[str, Any] = {
            "model": model or configured_model(),
            "prompt": prompt,
            "n": n,
        }
        if size:
            payload["size"] = size

        # httpx 直连（不读系统代理）。若 TLS 握手被 reset，改用 Windows 自带 curl 兜底
        # —— curl 用 Schannel，与浏览器同款 TLS 指纹，能绕过针对 python-httpx 的拦截。
        try:
            async with httpx.AsyncClient(timeout=120, trust_env=False) as client:
                resp = await client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
        except httpx.HTTPError as exc:
            _logger.warning("httpx 请求失败(%s)，改用 curl 重试", type(exc).__name__)
            data = await _post_via_curl(url, headers, payload, 120)

        results: list[str] = []
        for item in data.get("data", []):
            if item.get("b64_json"):
                results.append(f"data:image/png;base64,{item['b64_json']}")
            elif item.get("url"):
                results.append(item["url"])
        return results


async def save_image_result(value: str, output_path: Path) -> None:
    """把接口返回的一项图片（data URI 或远程 URL）保存为本地文件。"""
    import base64

    output_path.parent.mkdir(parents=True, exist_ok=True)
    if value.startswith("data:"):
        payload = value.partition(",")[2]
        output_path.write_bytes(base64.b64decode(payload))
        return
    async with httpx.AsyncClient(timeout=60, trust_env=False, follow_redirects=True) as client:
        resp = await client.get(value)
        resp.raise_for_status()
        output_path.write_bytes(resp.content)


openai_compatible = OpenAICompatibleClient()
