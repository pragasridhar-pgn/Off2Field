from __future__ import annotations
from pydantic import BaseModel, Field


class AuditLogRequest(BaseModel):
    action: str = Field(min_length=1, max_length=120)
    user: str = Field(min_length=1, max_length=160)
    assetId: str | None = None
    inspectionId: str | None = None
    details: str | None = ""
    isOffline: bool = False
