from __future__ import annotations
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    phone: str = Field(min_length=10)
    password: str = Field(min_length=6)
    name: str = Field(min_length=1, max_length=120)
    email: str | None = None
    role: str = "Field Inspector"
    employeeId: str | None = None
    department: str | None = None
    siteName: str | None = None


class LoginRequest(BaseModel):
    phone: str | None = None
    email: str | None = None
    password: str = Field(min_length=1)


class UpdateRoleRequest(BaseModel):
    role: str = Field(min_length=1)
