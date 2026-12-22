from __future__ import annotations
from typing import Literal
from pydantic import BaseModel


class FindingModel(BaseModel):
    id: str
    inspectionId: str
    assetId: str
    title: str
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] = "MEDIUM"
    location: str | None = None
    evidenceId: str | None = None
    remark: str = ""
    status: Literal["OPEN", "IN_PROGRESS", "RESOLVED"] = "OPEN"
    userId: str | None = None
    createdAt: str
    updatedAt: str | None = None
    syncedAt: str | None = None
