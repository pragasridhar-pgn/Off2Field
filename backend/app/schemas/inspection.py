from __future__ import annotations
from typing import Any
from pydantic import BaseModel, Field


class InspectionUpsertRequest(BaseModel):
    id: str | None = None
    machine: str | None = None
    site: str | None = None
    status: str = "DRAFT"
    checklist: Any = Field(default_factory=list)
    notes: str | None = ""
    resolved: bool = False
    submittedAt: str | None = None
    createdAt: str | None = None
    updatedAt: str | None = None
    officerId: str | None = None
    deviceId: str | None = None


class InspectionBackupRequest(BaseModel):
    inspections: list[dict[str, Any]]
    officerId: str | None = None
    deviceId: str | None = None


class InspectionValidateRequest(BaseModel):
    assetCode: str
    readings: dict[str, Any]


class FindingCreateRequest(BaseModel):
    id: str | None = None
    inspectionId: str | None = None
    assetId: str
    title: str
    severity: str = "MEDIUM"
    location: str | None = None
    evidenceId: str | None = None
    remark: str = ""
    status: str = "OPEN"
