"""系统状态与实时进度 WebSocket。"""
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..models import StatusResponse
from ..services import comfyui, task_queue
from ..services.config_store import is_api_configured, is_mock_mode
from ..services.ws_manager import manager

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/status", response_model=StatusResponse)
async def get_status() -> StatusResponse:
    # 用户配置了 OpenAI 兼容接口：真实生成模式
    if is_api_configured():
        return StatusResponse(
            comfyui_online=True,
            mode="api",
            queue_size=task_queue.queue_size,
            message="生成接口已配置，可以开始生成",
        )
    if is_mock_mode():
        return StatusResponse(
            comfyui_online=False,
            mode="mock",
            queue_size=task_queue.queue_size,
            message="服务已就绪（未配置生成接口，当前为本地预览图）",
        )
    online = await comfyui.is_online()
    gpu = None
    if online:
        try:
            stats = await comfyui.system_stats()
            devices = stats.get("devices", [])
            if devices:
                gpu = devices[0].get("name")
        except Exception:
            pass
    return StatusResponse(
        comfyui_online=online,
        mode="comfyui",
        queue_size=task_queue.queue_size,
        gpu=gpu,
        message=("已连接 ComfyUI" if online else "ComfyUI 离线，请检查服务地址"),
    )


ws_router = APIRouter(tags=["websocket"])


@ws_router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
