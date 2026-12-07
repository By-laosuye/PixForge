"""生成任务接口：提交、取消。"""
from fastapi import APIRouter, HTTPException

from ..models import GenerationParams, GenerationRecord
from ..services import task_queue

router = APIRouter(prefix="/api/generate", tags=["generate"])


@router.post("", response_model=GenerationRecord)
async def generate(params: GenerationParams) -> GenerationRecord:
    if not params.prompt.strip():
        raise HTTPException(status_code=400, detail="提示词不能为空")
    record = await task_queue.submit(params)
    return GenerationRecord(**record)


@router.post("/{task_id}/cancel")
async def cancel(task_id: str) -> dict:
    ok = await task_queue.cancel(task_id)
    if not ok:
        raise HTTPException(status_code=404, detail="任务不存在或已结束")
    return {"success": True, "task_id": task_id}
