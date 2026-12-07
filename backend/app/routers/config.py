"""配置读写接口：数据保存在 backend/data/config.json。"""
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel

from ..services import comfyui
from ..services.config_store import get_config, save_config

router = APIRouter(prefix="/api", tags=["config"])


class ConfigPatch(BaseModel):
    api: dict[str, Any] | None = None
    model: dict[str, Any] | None = None
    text_api: dict[str, Any] | None = None
    text_model: dict[str, Any] | None = None
    comfyui: dict[str, Any] | None = None  # 内部保留，前端不传


@router.get("/config")
async def read_config() -> dict[str, Any]:
    return get_config()


@router.put("/config")
async def write_config(patch: ConfigPatch) -> dict[str, Any]:
    previous = get_config()
    updated = save_config(patch.model_dump(exclude_none=True))

    # Mock / 真实模式切换时，同步启动或停止 ComfyUI 的 WebSocket 监听
    was_mock = bool(previous["comfyui"].get("mock_mode", True))
    now_mock = bool(updated["comfyui"].get("mock_mode", True))
    if was_mock != now_mock:
        if now_mock:
            await comfyui.stop_ws()
        else:
            await comfyui.start_ws()

    return updated
