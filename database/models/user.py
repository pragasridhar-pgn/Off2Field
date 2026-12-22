from __future__ import annotations
from typing import Any
from pydantic import BaseModel, Field


class UserModel(BaseModel):
    uid: str
    phone: str
    email: str | None = None
    name: str
    displayName: str | None = None
    role: str = "Field Inspector"
    passwordHash: str
    employeeId: str | None = None
    department: str | None = None
    organizationName: str = "OFF2FIELD Operations"
    siteName: str | None = None
    status: str = "Active"
    createdAt: str
    lastLoginAt: str
    updatedAt: str


def to_public_user(doc: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in doc.items() if k not in ("passwordHash", "_id")}
