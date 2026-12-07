"""提示词优化接口：调用独立的文本模型，把简单描述改写成正向 / 反向提示词。"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..services.chat_client import chat_client
from ..services.config_store import is_text_api_configured

router = APIRouter(prefix="/api", tags=["prompt"])


class OptimizeRequest(BaseModel):
    prompt: str = Field(..., description="用户原始提示词")
    negative_prompt: str = Field("", description="当前负面提示词（可选）")


class OptimizeResponse(BaseModel):
    positive_prompt: str
    negative_prompt: str


@router.post("/prompt/optimize", response_model=OptimizeResponse)
async def optimize_prompt(req: OptimizeRequest) -> OptimizeResponse:
    if not is_text_api_configured():
        raise HTTPException(
            status_code=400,
            detail="请先在设置 → 提示词优化中配置接口地址、API Key 和文本模型",
        )
    try:
        result = await chat_client.optimize(req.prompt, req.negative_prompt)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"文本模型调用失败（{type(exc).__name__}），请检查接口地址与模型配置",
        ) from exc
    return OptimizeResponse(**result)
