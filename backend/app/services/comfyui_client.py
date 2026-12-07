"""ComfyUI HTTP API 客户端封装。

对接 ComfyUI 的 /prompt、/history、/view、/object_info 与 WebSocket。
当前项目默认运行在 MOCK_MODE，本模块保留完整的真实接口实现，
后续把 config.MOCK_MODE 设为 false 即可切换到真实推理。
"""
import asyncio
import json
import uuid
from typing import Any, Awaitable, Callable, Optional

import httpx

from ..config import settings
from .config_store import comfyui_base_url, comfyui_ws_url, is_mock_mode

ProgressCallback = Callable[[dict], Awaitable[None]]


class ComfyUIClient:
    def __init__(self) -> None:
        self.client_id = str(uuid.uuid4())
        self._ws_task: Optional[asyncio.Task] = None
        self._progress: dict[str, dict] = {}
        self._callbacks: list[ProgressCallback] = []
        # 不固定 base_url，这样用户在设置里改地址/端口后可立即生效
        self._http = httpx.AsyncClient(timeout=settings.COMFYUI_TIMEOUT)

    # ---------- 连接状态 ----------
    async def is_online(self) -> bool:
        if is_mock_mode():
            return False
        try:
            resp = await self._http.get(f"{comfyui_base_url()}/system_stats")
            return resp.status_code == 200
        except Exception:
            return False

    async def system_stats(self) -> dict:
        resp = await self._http.get(f"{comfyui_base_url()}/system_stats")
        resp.raise_for_status()
        return resp.json()

    # ---------- 模型列表 ----------
    async def get_object_info(self) -> dict:
        resp = await self._http.get(f"{comfyui_base_url()}/object_info")
        resp.raise_for_status()
        return resp.json()

    async def get_models(self) -> tuple[list[str], list[str]]:
        """返回 (checkpoints, loras)。"""
        info = await self.get_object_info()
        ckpt = (
            info.get("CheckpointLoaderSimple", {})
            .get("input", {})
            .get("ckpt_name", [{}])[0]
            .get("options", [])
        )
        loras = (
            info.get("LoraLoader", {})
            .get("input", {})
            .get("lora_name", [{}])[0]
            .get("options", [])
        )
        return list(ckpt), list(loras)

    # ---------- 构建工作流 ----------
    @staticmethod
    def build_workflow(params: dict) -> dict:
        """构建一个最简文生图 workflow（SDXL / SD1.5 通用节点）。"""
        seed = params["seed"]
        if seed < 0:
            seed = uuid.uuid4().int % (2**31)
        return {
            "1": {
                "class_type": "CheckpointLoaderSimple",
                "inputs": {"ckpt_name": params["model"]},
            },
            "2": {
                "class_type": "CLIPTextEncode",
                "inputs": {"text": params["prompt"], "clip": ["1", 1]},
            },
            "3": {
                "class_type": "CLIPTextEncode",
                "inputs": {"text": params.get("negative_prompt", ""), "clip": ["1", 1]},
            },
            "4": {
                "class_type": "EmptyLatentImage",
                "inputs": {
                    "width": params["width"],
                    "height": params["height"],
                    "batch_size": 1,
                },
            },
            "5": {
                "class_type": "KSampler",
                "inputs": {
                    "seed": seed,
                    "steps": params["steps"],
                    "cfg": params["cfg"],
                    "sampler_name": params["sampler"],
                    "scheduler": params.get("scheduler") or "normal",
                    "positive": ["2", 0],
                    "negative": ["3", 0],
                    "latent_image": ["4", 0],
                    "denoise": 1.0,
                },
            },
            "6": {
                "class_type": "VAEDecode",
                "inputs": {"samples": ["5", 0], "vae": ["1", 2]},
            },
            "7": {
                "class_type": "SaveImage",
                "inputs": {"images": ["6", 0], "filename_prefix": "PixForge"},
            },
        }

    # ---------- 提交 / 查询 ----------
    async def submit_prompt(self, workflow: dict) -> str:
        resp = await self._http.post(
            f"{comfyui_base_url()}/prompt",
            json={"prompt": workflow, "client_id": self.client_id},
        )
        resp.raise_for_status()
        data = resp.json()
        return data["prompt_id"]

    async def get_history(self, prompt_id: str) -> dict:
        resp = await self._http.get(f"{comfyui_base_url()}/history/{prompt_id}")
        resp.raise_for_status()
        return resp.json()

    async def get_image_bytes(self, filename: str, subfolder: str = "", folder_type: str = "output") -> bytes:
        resp = await self._http.get(
            f"{comfyui_base_url()}/view",
            params={"filename": filename, "subfolder": subfolder, "type": folder_type},
        )
        resp.raise_for_status()
        return resp.content

    async def interrupt(self) -> None:
        await self._http.post(f"{comfyui_base_url()}/interrupt")

    # ---------- WebSocket 实时进度 ----------
    def on_progress(self, callback: ProgressCallback) -> None:
        self._callbacks.append(callback)

    async def start_ws(self) -> None:
        """启动 WebSocket 监听循环（真实模式使用）。"""
        if is_mock_mode() or self._ws_task:
            return
        self._ws_task = asyncio.create_task(self._ws_loop())

    async def stop_ws(self) -> None:
        if self._ws_task:
            self._ws_task.cancel()
            self._ws_task = None

    async def _ws_loop(self) -> None:
        import websockets

        while True:
            try:
                async with websockets.connect(
                    f"{comfyui_ws_url()}?clientId={self.client_id}"
                ) as ws:
                    async for raw in ws:
                        try:
                            msg = json.loads(raw)
                        except Exception:
                            continue
                        await self._dispatch(msg)
            except Exception:
                await asyncio.sleep(2)

    async def _dispatch(self, msg: dict) -> None:
        if msg.get("type") == "progress":
            data = msg.get("data", {})
            node = data.get("node")
            self._progress[node] = {
                "value": data.get("value"),
                "max": data.get("max"),
            }
        for cb in self._callbacks:
            try:
                await cb(msg)
            except Exception:
                pass

    async def close(self) -> None:
        await self.stop_ws()
        await self._http.aclose()
