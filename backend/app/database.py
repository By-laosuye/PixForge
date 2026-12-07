"""SQLite 持久化层。

保存生成历史、参数、提示词与任务状态。
"""
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from .config import settings


@contextmanager
def get_db() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(settings.DATABASE_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def row_to_record(row: sqlite3.Row) -> dict:
    """把数据库行转换为前端可用的 dict（补全 image_url 与默认值）。"""
    data = dict(row)
    data.setdefault("lora", None)
    data.setdefault("lora_weight", 0.8)
    data.setdefault("scheduler", None)
    data.setdefault("node_id", None)
    data.setdefault("image_path", None)
    data.setdefault("error", None)
    data.setdefault("finished_at", None)
    if data.get("image_path"):
        data["image_url"] = f"/api/images/{data['image_path']}"
    else:
        data["image_url"] = None
    return data


def init_db() -> None:
    """建表（幂等）。"""
    with get_db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS generations (
                id           TEXT PRIMARY KEY,
                prompt       TEXT NOT NULL,
                negative_prompt TEXT NOT NULL DEFAULT '',
                model        TEXT NOT NULL,
                lora         TEXT,
                lora_weight  REAL NOT NULL DEFAULT 0.8,
                width        INTEGER NOT NULL,
                height       INTEGER NOT NULL,
                steps        INTEGER NOT NULL,
                cfg          REAL NOT NULL,
                seed         INTEGER NOT NULL,
                sampler      TEXT NOT NULL,
                scheduler    TEXT,
                status       TEXT NOT NULL,
                progress     REAL NOT NULL DEFAULT 0,
                node_id      TEXT,
                image_path   TEXT,
                error        TEXT,
                created_at   TEXT NOT NULL,
                finished_at  TEXT
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_generations_created ON generations(created_at DESC)"
        )
