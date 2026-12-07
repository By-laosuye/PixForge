"""Pydantic 数据模型 / API Schemas。"""
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class GenerationParams(BaseModel):
    """文生图请求参数。"""

    prompt: str = Field(..., description="正向提示词")
    negative_prompt: str = Field("", description="负面提示词")
    model: str = Field(..., description="checkpoint 模型文件名")
    lora: Optional[str] = Field(None, description="LoRA 模型文件名")
    lora_weight: float = Field(0.8, ge=0, le=2, description="LoRA 权重")
    width: int = Field(1024, ge=64, le=4096, description="图像宽度")
    height: int = Field(1024, ge=64, le=4096, description="图像高度")
    steps: int = Field(20, ge=1, le=150, description="采样步数")
    cfg: float = Field(7.0, ge=0, le=30, description="CFG 引导系数")
    seed: int = Field(-1, description="随机种子，-1 表示随机")
    sampler: str = Field("euler", description="采样器")
    scheduler: str = Field("normal", description="调度器")


class GenerationRecord(BaseModel):
    """生成历史记录。"""

    id: str
    prompt: str
    negative_prompt: str = ""
    model: str
    lora: Optional[str] = None
    lora_weight: float = 0.8
    width: int
    height: int
    steps: int
    cfg: float
    seed: int
    sampler: str
    scheduler: Optional[str] = None
    status: str  # queued | running | completed | failed
    progress: float = 0
    node_id: Optional[str] = None
    image_path: Optional[str] = None
    image_url: Optional[str] = None
    error: Optional[str] = None
    created_at: str
    finished_at: Optional[str] = None


class ModelInfo(BaseModel):
    """可用模型信息。"""

    name: str
    type: str  # checkpoint | lora
    size_mb: Optional[float] = None


class ModelListResponse(BaseModel):
    checkpoints: list[ModelInfo]
    loras: list[ModelInfo]
    samplers: list[str]
    schedulers: list[str]


class StatusResponse(BaseModel):
    comfyui_online: bool
    mode: str  # mock | comfyui
    queue_size: int
    gpu: Optional[str] = None
    message: str = ""


class ProgressEvent(BaseModel):
    """WebSocket 推送的任务进度事件。"""

    type: str  # progress | queued | started | completed | failed | history_update
    task_id: str
    status: str
    progress: float = 0
    message: str = ""
    record: Optional[GenerationRecord] = None
