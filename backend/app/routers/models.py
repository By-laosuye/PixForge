"""模型与采样器列表。

按实际需求简化：只使用配置中的一个模型，不再有 checkpoint / LoRA 多选。
"""
from fastapi import APIRouter

from ..models import ModelInfo, ModelListResponse
from ..services.config_store import configured_model

router = APIRouter(prefix="/api", tags=["models"])

SAMPLERS = ["euler", "euler_ancestral", "heun", "dpmpp_2m", "dpmpp_2m_sde", "ddim", "unipc"]
SCHEDULERS = ["normal", "karras", "exponential", "sgm_uniform", "simple", "beta"]


@router.get("/models", response_model=ModelListResponse)
async def get_models() -> ModelListResponse:
    return ModelListResponse(
        checkpoints=[ModelInfo(name=configured_model(), type="checkpoint")],
        loras=[],
        samplers=SAMPLERS,
        schedulers=SCHEDULERS,
    )
