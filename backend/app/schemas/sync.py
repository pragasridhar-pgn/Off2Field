from __future__ import annotations
from typing import Any, Literal
from pydantic import BaseModel


class SyncPushRequest(BaseModel):
    items: list[dict[str, Any]]
    userId: str | None = None
    deviceId: str | None = None
    strategy: Literal["LOCAL_WINS", "CLOUD_WINS", "LAST_WRITE_WINS"] = "LAST_WRITE_WINS"
