from __future__ import annotations
from typing import Any
from pydantic import BaseModel


class EvidenceJsonUploadRequest(BaseModel):
    evidenceId: str | None = None
    inspectionId: str | None = None
    fileName: str | None = None
    fileType: str | None = "image/jpeg"
    dataUrl: str
    description: str | None = ""
    category: str | None = "PHOTO"
    userId: str | None = None
    location: Any = None
