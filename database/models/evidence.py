from __future__ import annotations
from typing import Any
from pydantic import BaseModel


class EvidenceMetadataModel(BaseModel):
    id: str
    inspectionId: str
    fileName: str
    fileType: str = "image/jpeg"
    fileSize: int = 0
    description: str = ""
    category: str = "PHOTO"
    syncStatus: str = "SYNCED"
    mongoFileId: str | None = None
    mongoImageUrl: str | None = None
    mongoSyncStatus: str | None = None
    mongoSyncedAt: str | None = None
    userId: str | None = None
    location: Any = None
    createdAt: str
    updatedAt: str
    syncedAt: str | None = None
