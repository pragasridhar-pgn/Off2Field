from __future__ import annotations
from pydantic import BaseModel, Field


class EquipmentUpsertRequest(BaseModel):
    id: str | None = None
    assetCode: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=200)
    category: str = Field(min_length=1, max_length=100)
    equipmentTypeId: str = Field(min_length=1, max_length=100)
    facilityId: str = Field(min_length=1, max_length=100)
    manufacturer: str | None = None
    serialNumber: str | None = None
    locationName: str | None = None
    healthStatus: str | None = None
    qrCode: str | None = None
