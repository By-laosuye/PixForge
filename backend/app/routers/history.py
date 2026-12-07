"""历史记录与图片接口。"""
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from ..config import settings
from ..database import get_db, row_to_record
from ..models import GenerationRecord, GenerationParams
from ..services import task_queue

router = APIRouter(prefix="/api", tags=["history"])


@router.get("/history", response_model=list[GenerationRecord])
async def list_history(limit: int = 60) -> list[GenerationRecord]:
    with get_db() as db:
        rows = db.execute(
            "SELECT * FROM generations ORDER BY created_at DESC LIMIT ?", (limit,)
        ).fetchall()
    return [GenerationRecord(**row_to_record(r)) for r in rows]


@router.get("/history/{task_id}", response_model=GenerationRecord)
async def get_record(task_id: str) -> GenerationRecord:
    with get_db() as db:
        row = db.execute("SELECT * FROM generations WHERE id = ?", (task_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="记录不存在")
    return GenerationRecord(**row_to_record(row))


@router.delete("/history/{task_id}")
async def delete_record(task_id: str) -> dict:
    with get_db() as db:
        row = db.execute("SELECT * FROM generations WHERE id = ?", (task_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="记录不存在")
        db.execute("DELETE FROM generations WHERE id = ?", (task_id,))
    if row["image_path"]:
        path = settings.OUTPUT_DIR / row["image_path"]
        if path.exists():
            path.unlink()
    return {"success": True}


@router.post("/history/{task_id}/regenerate", response_model=GenerationRecord)
async def regenerate(task_id: str) -> GenerationRecord:
    with get_db() as db:
        row = db.execute("SELECT * FROM generations WHERE id = ?", (task_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="记录不存在")
    r = dict(row)
    params = GenerationParams(
        prompt=r["prompt"],
        negative_prompt=r["negative_prompt"],
        model=r["model"],
        lora=r.get("lora"),
        lora_weight=r.get("lora_weight") or 0.8,
        width=r["width"],
        height=r["height"],
        steps=r["steps"],
        cfg=r["cfg"],
        seed=r["seed"],
        sampler=r["sampler"],
        scheduler=r.get("scheduler") or "normal",
    )
    record = await task_queue.submit(params)
    return GenerationRecord(**record)


@router.get("/images/{filename}")
async def get_image(filename: str) -> FileResponse:
    path = settings.OUTPUT_DIR / filename
    if not path.exists() or not path.is_file():
        raise HTTPException(status_code=404, detail="图片不存在")
    return FileResponse(path, media_type="image/png")
