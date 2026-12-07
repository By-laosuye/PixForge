"""生成任务队列：调度任务、更新数据库进度、向前端广播事件。"""
import asyncio
import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from ..config import settings
from ..database import get_db, row_to_record
from ..models import GenerationParams
from .comfyui_client import ComfyUIClient
from .config_store import is_api_configured, is_mock_mode
from .mock_generator import generate_mock_image
from .openai_client import openai_compatible, save_image_result
from .ws_manager import manager

# 独立 handler，确保任务日志一定能打印到后端终端（uvicorn 可能覆盖 basicConfig）
logger = logging.getLogger("pixforge.task_queue")
logger.setLevel(logging.INFO)
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(asctime)s [%(levelname)s] %(message)s"))
    logger.addHandler(_handler)
logger.propagate = False


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _mode_name() -> str:
    if is_api_configured():
        return "OpenAI 兼容接口"
    if is_mock_mode():
        return "Mock"
    return "ComfyUI"


class TaskQueue:
    def __init__(self, comfyui: ComfyUIClient) -> None:
        self.comfyui = comfyui
        self.queue: asyncio.Queue[str] = asyncio.Queue()
        self.workers: list[asyncio.Task] = []
        self.running: set[str] = set()
        self._cancelled: set[str] = set()

    async def start(self) -> None:
        for _ in range(settings.MAX_CONCURRENT_TASKS):
            self.workers.append(asyncio.create_task(self._worker()))
        if not is_api_configured():
            await self.comfyui.start_ws()
        logger.info("任务队列已启动 · 工作线程 %d · 当前模式 %s",
                    settings.MAX_CONCURRENT_TASKS, _mode_name())

    async def stop(self) -> None:
        for worker in self.workers:
            worker.cancel()
        self.workers.clear()
        await self.comfyui.stop_ws()

    @property
    def queue_size(self) -> int:
        return self.queue.qsize()

    # ---------- 提交任务 ----------
    async def submit(self, params: GenerationParams) -> dict:
        task_id = str(uuid.uuid4())
        seed = params.seed if params.seed >= 0 else uuid.uuid4().int % (2**31)
        record = {
            "id": task_id,
            "prompt": params.prompt,
            "negative_prompt": params.negative_prompt,
            "model": params.model,
            "lora": params.lora,
            "lora_weight": params.lora_weight,
            "width": params.width,
            "height": params.height,
            "steps": params.steps,
            "cfg": params.cfg,
            "seed": seed,
            "sampler": params.sampler,
            "scheduler": params.scheduler,
            "status": "queued",
            "progress": 0,
            "node_id": None,
            "image_path": None,
            "error": None,
            "created_at": _now(),
            "finished_at": None,
        }
        with get_db() as db:
            db.execute(
                """INSERT INTO generations
                   (id, prompt, negative_prompt, model, lora, lora_weight, width, height,
                    steps, cfg, seed, sampler, scheduler, status, progress, node_id,
                    image_path, error, created_at, finished_at)
                   VALUES (:id, :prompt, :negative_prompt, :model, :lora, :lora_weight,
                    :width, :height, :steps, :cfg, :seed, :sampler, :scheduler, :status,
                    :progress, :node_id, :image_path, :error, :created_at, :finished_at)""",
                record,
            )
        await self.queue.put(task_id)
        # 注意：这里不广播 record，避免与 HTTP 响应各自插入一条造成重复卡片。
        # HTTP 响应已带完整 record，前端据此插入；WS 事件只做状态更新。
        await manager.broadcast({
            "type": "queued",
            "task_id": task_id,
            "status": "queued",
            "progress": 0,
        })
        logger.info("[%s] 收到生成请求 · 模式=%s · 模型=%s · 尺寸=%dx%d · seed=%d · 提示词=%s",
                    task_id[:8], _mode_name(), params.model or "(未指定)",
                    params.width, params.height, seed, params.prompt[:60])
        return row_to_record(self._get_row(task_id))

    def _get_row(self, task_id: str):
        with get_db() as db:
            return db.execute("SELECT * FROM generations WHERE id = ?", (task_id,)).fetchone()

    def _update(self, task_id: str, **fields: Any) -> None:
        if not fields:
            return
        clause = ", ".join(f"{k} = ?" for k in fields)
        with get_db() as db:
            db.execute(
                f"UPDATE generations SET {clause} WHERE id = ?",
                (*fields.values(), task_id),
            )

    async def cancel(self, task_id: str) -> bool:
        row = self._get_row(task_id)
        if not row or row["status"] in ("completed", "failed"):
            return False
        self._cancelled.add(task_id)
        if not is_api_configured() and not is_mock_mode():
            try:
                await self.comfyui.interrupt()
            except Exception:
                pass
        logger.info("[%s] 收到取消请求", task_id[:8])
        return True

    # ---------- Worker ----------
    async def _worker(self) -> None:
        while True:
            task_id = await self.queue.get()
            try:
                if task_id in self._cancelled:
                    self._update(task_id, status="failed", error="已取消", finished_at=_now())
                    continue
                self.running.add(task_id)
                self._update(task_id, status="running", progress=0)
                await manager.broadcast({
                    "type": "started", "task_id": task_id, "status": "running", "progress": 0
                })
                logger.info("[%s] 开始执行 · %s", task_id[:8], _mode_name())

                if is_api_configured():
                    await self._run_openai(task_id)
                elif is_mock_mode():
                    await self._run_mock(task_id)
                else:
                    await self._run_comfyui(task_id)
            except Exception as exc:  # noqa: BLE001
                import httpx
                if isinstance(exc, httpx.HTTPError):
                    detail = f"无法连接生成接口（{type(exc).__name__}），请检查接口地址是否正确、网络是否可达"
                else:
                    detail = str(exc) or type(exc).__name__
                logger.exception("[%s] 生成失败: %s", task_id[:8], detail)
                self._update(task_id, status="failed", error=detail, finished_at=_now())
                await manager.broadcast({
                    "type": "failed", "task_id": task_id,
                    "status": "failed", "progress": 0, "message": detail,
                    "record": row_to_record(self._get_row(task_id)),
                })
            finally:
                self.running.discard(task_id)
                self._cancelled.discard(task_id)
                self.queue.task_done()

    async def _run_openai(self, task_id: str) -> None:
        """调用用户配置的 OpenAI 兼容接口生成图片。"""
        row = dict(self._get_row(task_id))

        # 让前端看到请求已发出、正在等待接口返回
        for value in (8, 32, 68, 90):
            if task_id in self._cancelled:
                raise RuntimeError("已取消")
            self._update(task_id, progress=value)
            await manager.broadcast({
                "type": "progress", "task_id": task_id,
                "status": "running", "progress": value, "message": "正在生成图片…",
            })
            await asyncio.sleep(0.25)

        size = f"{row['width']}x{row['height']}"
        logger.info("[%s] 调用接口 POST %s/images/generations · model=%s · size=%s",
                    task_id[:8], api_base_url_safe(), row["model"] or "(默认)", size)

        results = await openai_compatible.generate(
            prompt=row["prompt"],
            model=row["model"] or None,
            n=1,
            size=size,
        )
        if not results:
            raise ValueError("接口未返回图片数据")
        logger.info("[%s] 接口返回 %d 张图片，开始保存", task_id[:8], len(results))

        filename = f"{task_id}.png"
        out_path = settings.OUTPUT_DIR / filename
        await save_image_result(results[0], out_path)

        self._update(
            task_id,
            status="completed", progress=100, image_path=filename, finished_at=_now(),
            node_id="openai-compatible",
        )
        final = row_to_record(self._get_row(task_id))
        await manager.broadcast({
            "type": "completed", "task_id": task_id,
            "status": "completed", "progress": 100, "record": final,
        })
        logger.info("[%s] 生成完成，图片已保存: %s", task_id[:8], filename)

    async def _run_mock(self, task_id: str) -> None:
        row = self._get_row(task_id)
        record = dict(row)
        total = max(1, min(record["steps"], 20))
        for step in range(1, total + 1):
            if task_id in self._cancelled:
                raise RuntimeError("已取消")
            progress = round(step / total * 100, 1)
            self._update(task_id, progress=progress)
            await manager.broadcast({
                "type": "progress", "task_id": task_id,
                "status": "running", "progress": progress,
                "message": f"生成中 {step}/{total}",
            })
            await asyncio.sleep(0.09)

        filename = f"{task_id}.png"
        out_path = settings.OUTPUT_DIR / filename
        await asyncio.to_thread(
            generate_mock_image,
            record["seed"], record["prompt"], record["width"], record["height"], out_path,
        )
        self._update(
            task_id,
            status="completed", progress=100, image_path=filename, finished_at=_now(),
        )
        final = row_to_record(self._get_row(task_id))
        await manager.broadcast({
            "type": "completed", "task_id": task_id,
            "status": "completed", "progress": 100, "record": final,
        })
        logger.info("[%s] Mock 图片生成完成: %s", task_id[:8], filename)

    async def _run_comfyui(self, task_id: str) -> None:
        """真实 ComfyUI 推理路径。"""
        row = dict(self._get_row(task_id))
        workflow = self.comfyui.build_workflow(row)
        prompt_id = await self.comfyui.submit_prompt(workflow)
        self._update(task_id, node_id=prompt_id)
        logger.info("[%s] 已提交 ComfyUI · prompt_id=%s", task_id[:8], prompt_id)

        # 轮询 history，进度由 ComfyUI WebSocket 回调补充
        for _ in range(settings.COMFYUI_TIMEOUT * 4):
            if task_id in self._cancelled:
                raise RuntimeError("已取消")
            history = await self.comfyui.get_history(prompt_id)
            if prompt_id in history:
                outputs = history[prompt_id].get("outputs", {})
                for node in outputs.values():
                    for image in node.get("images", []):
                        data = await self.comfyui.get_image_bytes(
                            image["filename"], image.get("subfolder", ""), image.get("type", "output")
                        )
                        filename = f"{task_id}.png"
                        (settings.OUTPUT_DIR / filename).write_bytes(data)
                        self._update(
                            task_id, status="completed", progress=100,
                            image_path=filename, finished_at=_now(),
                        )
                        await manager.broadcast({
                            "type": "completed", "task_id": task_id,
                            "status": "completed", "progress": 100,
                            "record": row_to_record(self._get_row(task_id)),
                        })
                        logger.info("[%s] ComfyUI 生成完成: %s", task_id[:8], filename)
                        return
            # 从 WebSocket 收集到的采样进度
            vals = [v for v in self.comfyui._progress.values() if v.get("max")]
            if vals:
                latest = vals[-1]
                progress = round(latest["value"] / latest["max"] * 100, 1)
                self._update(task_id, progress=progress)
                await manager.broadcast({
                    "type": "progress", "task_id": task_id,
                    "status": "running", "progress": progress, "message": "ComfyUI 采样中",
                })
            await asyncio.sleep(0.5)
        raise TimeoutError("等待 ComfyUI 结果超时")


def api_base_url_safe() -> str:
    """仅用于日志：接口地址，避免把 api_key 打出来。"""
    from .config_store import api_base_url
    return api_base_url() or "(未配置)"
