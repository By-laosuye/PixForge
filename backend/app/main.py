"""应用启动入口。"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import init_db
from .routers import config, generate, history, models, prompt, system
from .services import comfyui, task_queue
from .services.config_store import is_api_configured, is_mock_mode

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("pixforge")


def _mode_name() -> str:
    if is_api_configured():
        return "OpenAI 兼容接口"
    if is_mock_mode():
        return "Mock"
    return "ComfyUI"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    await task_queue.start()
    logger.info("PixForge 后端已启动 · 模式: %s", _mode_name())
    yield
    await task_queue.stop()
    await comfyui.close()


app = FastAPI(
    title="PixForge API",
    description="本地 AI 文生图工作台后端",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(system.router)
app.include_router(system.ws_router)
app.include_router(config.router)
app.include_router(models.router)
app.include_router(generate.router)
app.include_router(history.router)
app.include_router(prompt.router)


@app.get("/api/health")
async def health() -> dict:
    return {"status": "ok", "service": "PixForge"}
