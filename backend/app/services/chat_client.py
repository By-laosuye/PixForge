"""OpenAI 兼容 chat completions 客户端，用于提示词优化。

与生图接口使用完全独立的一套配置（text_api / text_model），
因为生图中转站不一定提供文本模型。
"""
import asyncio
import json as _json
import logging
import subprocess
from typing import Any

import httpx

from .config_store import text_api_base_url, text_api_key, text_model_name

_logger = logging.getLogger("pixforge.chat")

SYSTEM_PROMPT = """你是一位专业的 AI 绘画提示词优化助手。用户会给你一句简单的画面描述，请把它改写成结构化的提示词。

要求：
1. 只输出一个 JSON 对象，不要输出任何解释、注释或 Markdown 代码块。
2. JSON 必须包含且只包含两个字段：positive_prompt 和 negative_prompt，均为字符串。
3. positive_prompt：保留用户原意和主体，补充画面细节、光影、材质、构图、画质等关键词，语言精炼。
4. negative_prompt：列出与用户意图冲突的低质量元素，如模糊、畸形、水印、文字、噪点等。
5. 输出语言与用户输入语言保持一致。
"""

_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


async def _post_via_curl(
    url: str, headers: dict[str, str], payload: dict[str, Any], timeout: int
) -> dict[str, Any]:
    """Windows 自带 curl 使用 Schannel，作为 httpx 被 reset 时的兜底。"""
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


def _extract_json(text: str) -> dict[str, Any]:
    """从模型返回文本中稳健地提取 JSON 对象。"""
    raw = text.strip()
    if raw.startswith("```"):
        parts = raw.split("```", 2)
        if len(parts) > 1:
            raw = parts[1].strip()
            if raw.lower().startswith("json"):
                raw = raw[4:].strip()
    try:
        data = _json.loads(raw)
        if isinstance(data, dict):
            return data
    except _json.JSONDecodeError:
        pass
    start, end = raw.find("{"), raw.rfind("}")
    if start >= 0 and end > start:
        try:
            data = _json.loads(raw[start : end + 1])
            if isinstance(data, dict):
                return data
        except _json.JSONDecodeError:
            pass
    raise ValueError("模型返回内容不是合法的 JSON 对象")


class ChatClient:
    async def optimize(self, prompt: str, negative_prompt: str = "") -> dict[str, str]:
        """调用文本模型，返回正向 / 反向提示词。"""
        base = text_api_base_url()
        if not base:
            raise ValueError("尚未配置提示词优化接口地址")
        model = text_model_name()
        if not model:
            raise ValueError("尚未配置文本模型名称")

        url = f"{base}/chat/completions"
        headers = {
            "Authorization": f"Bearer {text_api_key()}",
            "Content-Type": "application/json",
            "User-Agent": _USER_AGENT,
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        }
        user_content = f"画面描述：{prompt}"
        if negative_prompt:
            user_content += f"\n用户当前填写的负面提示词（供参考，可忽略）：{negative_prompt}"
        payload: dict[str, Any] = {
            "model": model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_content},
            ],
            "temperature": 0.7,
        }

        _logger.info("提示词优化 · 调用文本模型接口")
        try:
            async with httpx.AsyncClient(timeout=120, trust_env=False) as client:
                resp = await client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
        except httpx.HTTPError as exc:
            _logger.warning("httpx 请求失败(%s)，改用 curl 重试", type(exc).__name__)
            data = await _post_via_curl(url, headers, payload, 120)

        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as exc:
            raise ValueError("接口返回内容格式异常（缺少 choices）") from exc
        if not isinstance(content, str):
            raise ValueError("接口返回内容格式异常（content 不是文本）")

        result = _extract_json(content)
        positive = str(result.get("positive_prompt") or "").strip()
        negative = str(result.get("negative_prompt") or "").strip()
        if not positive:
            raise ValueError("模型未返回正向提示词")
        _logger.info(
            "提示词优化完成 · 正向 %d 字 · 反向 %d 字", len(positive), len(negative)
        )
        return {"positive_prompt": positive, "negative_prompt": negative}


chat_client = ChatClient()
