"""PixForge 后端配置。

所有配置均可通过环境变量覆盖，方便后续接入真实 ComfyUI。
"""
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # 项目根目录（backend/）
    BASE_DIR: Path = Path(__file__).resolve().parent.parent

    # ComfyUI 服务地址（真实推理引擎）
    COMFYUI_HOST: str = "127.0.0.1"
    COMFYUI_PORT: int = 8188
    COMFYUI_TIMEOUT: int = 30

    # 是否使用 Mock 模式（true = 不连接 ComfyUI，生成占位图）
    MOCK_MODE: bool = True

    # SQLite 数据库
    DATABASE_PATH: Path = BASE_DIR / "data" / "pixforge.db"

    # 生成图片输出目录
    OUTPUT_DIR: Path = BASE_DIR / "data" / "outputs"

    # 任务队列最大并发数
    MAX_CONCURRENT_TASKS: int = 2

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def comfyui_base_url(self) -> str:
        return f"http://{self.COMFYUI_HOST}:{self.COMFYUI_PORT}"

    @property
    def comfyui_ws_url(self) -> str:
        return f"ws://{self.COMFYUI_HOST}:{self.COMFYUI_PORT}/ws"


settings = Settings()

# 确保数据目录存在
settings.DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
settings.OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
