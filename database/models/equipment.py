from __future__ import annotations
from pydantic import BaseModel


class EquipmentModel(BaseModel):
    id: str
    assetCode: str
    name: str
    category: str
    equipmentTypeId: str
    facilityId: str
    manufacturer: str | None = None
    serialNumber: str | None = None
    locationName: str | None = None
    healthStatus: str | None = None
    qrCode: str | None = None
    createdAt: str | None = None
    updatedAt: str | None = None
