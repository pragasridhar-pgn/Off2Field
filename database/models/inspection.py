from __future__ import annotations
from typing import Any
from pydantic import BaseModel, Field


class InspectionModel(BaseModel):
    id: str
    machine: str | None = None
    site: str | None = None
    status: str = "DRAFT"
    checklist: Any = Field(default_factory=list)
    notes: str = ""
    resolved: bool = False
    submittedAt: str | None = None
    syncStatus: str = "SYNCED"
    serverSyncStatus: str = "SYNCED"
    userId: str | None = None
    officerId: str | None = None
    deviceId: str | None = None
    backedUpAt: str | None = None
    syncedAt: str | None = None
    createdAt: str
    updatedAt: str
