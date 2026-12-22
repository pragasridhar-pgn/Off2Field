from __future__ import annotations
from pydantic import BaseModel


class AuditEventModel(BaseModel):
    id: str
    timestamp: str
    action: str
    user: str
    assetId: str | None = None
    inspectionId: str | None = None
    details: str = ""
    isOffline: bool = False
    ip: str | None = None
