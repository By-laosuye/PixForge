"""应用配置持久化到本地 JSON 文件。

设计取舍：配置（连接信息、模型路径等）是少量、需要人工可读可编辑的数据，
用 JSON 文件即可；大量需要查询排序的生成历史才用 SQLite。
"""
import json
import threading
from copy import deepcopy
from typing import Any

from ..config import settings

CONFIG_PATH = settings.BASE_DIR / "data" / "config.json"

# 用户可见配置（OpenAI 兼容格式）；comfyui 为内部保留字段，当前模拟出图依赖它
DEFAULT_CONFIG: dict[str, Any] = {
    "api": {
        "base_url": "",
        "api_key": "",
    },
    "model": {
        "name": "",
    },
    "text_api": {
        "base_url": "",
        "api_key": "",
    },
    "text_model": {
        "name": "",
    },
    "comfyui": {
        "host": settings.COMFYUI_HOST,
        "port": settings.COMFYUI_PORT,
        "mock_mode": settings.MOCK_MODE,
    },
}

_lock = threading.Lock()
_cache: dict[str, Any] | None = None


def _read_file() -> dict[str, Any]:
    if not CONFIG_PATH.exists():
        # 首次运行时落盘默认配置，用户可直接编辑这个文件
        CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
        CONFIG_PATH.write_text(
            json.dumps(DEFAULT_CONFIG, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        return deepcopy(DEFAULT_CONFIG)
    try:
        data = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    except Exception:
        return deepcopy(DEFAULT_CONFIG)
    merged = deepcopy(DEFAULT_CONFIG)
    for key, value in data.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key].update(value)
        else:
            merged[key] = value
    # 兼容旧版本配置：model.path -> model.name
    model_cfg = merged.get("model", {})
    if isinstance(model_cfg, dict) and "name" not in model_cfg and "path" in model_cfg:
        model_cfg["name"] = model_cfg.pop("path")
    return merged


def get_config() -> dict[str, Any]:
    """返回当前配置的副本（避免调用方改到缓存）。"""
    global _cache
    with _lock:
        if _cache is None:
            _cache = _read_file()
        return deepcopy(_cache)


def save_config(patch: dict[str, Any]) -> dict[str, Any]:
    """局部更新配置并写回 JSON 文件。"""
    global _cache
    with _lock:
        current = deepcopy(_cache) if _cache is not None else _read_file()
        for key, value in patch.items():
            if isinstance(value, dict) and isinstance(current.get(key), dict):
                current[key].update(value)
            else:
                current[key] = value
        CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
        CONFIG_PATH.write_text(
            json.dumps(current, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        _cache = current
        return deepcopy(current)


# ---- 运行时读取辅助（修改配置后立即生效，无需重启） ----

def is_mock_mode() -> bool:
    return bool(get_config()["comfyui"].get("mock_mode", True))


def is_api_configured() -> bool:
    """是否已配置 OpenAI 兼容接口地址。

    只要用户填了接口地址，就走真实请求（模型名可留空，由接口方用默认模型）。
    未配置时才回退到 Mock / ComfyUI。
    """
    return bool(api_base_url())


def comfyui_base_url() -> str:
    c = get_config()["comfyui"]
    return f"http://{c['host']}:{c['port']}"


def comfyui_ws_url() -> str:
    c = get_config()["comfyui"]
    return f"ws://{c['host']}:{c['port']}/ws"


def api_base_url() -> str:
    """OpenAI 兼容接口根地址，例如 https://example.com/v1"""
    return str(get_config()["api"].get("base_url", "")).strip().rstrip("/")


def api_key() -> str:
    return str(get_config()["api"].get("api_key", ""))


def configured_model() -> str:
    return str(get_config()["model"].get("name", ""))


# ---- 提示词优化：独立的一套配置，与生图接口互不影响 ----

def text_api_base_url() -> str:
    return str(get_config()["text_api"].get("base_url", "")).strip().rstrip("/")


def text_api_key() -> str:
    return str(get_config()["text_api"].get("api_key", ""))


def text_model_name() -> str:
    return str(get_config()["text_model"].get("name", ""))


def is_text_api_configured() -> bool:
    return bool(text_api_base_url() and text_model_name())
