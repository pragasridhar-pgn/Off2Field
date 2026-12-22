from __future__ import annotations

import secrets
from datetime import datetime, timezone
from typing import Any

from database.collections.repositories import users_collection
from database.connection.config import get_mongo_config
from database.models.user import to_public_user

from ..core.exceptions import AppError
from ..core.security import create_access_token, hash_password, verify_password
from ..utils.phone import normalize_indian_phone
from .audit_service import record_audit_event


def _require_mongo() -> None:
    if not get_mongo_config().configured:
        raise AppError(
            503,
            "MONGODB_NOT_CONFIGURED",
            "MONGODB_URI is not configured in backend/.env.",
        )


def register_user(data: dict[str, Any], users_col: Any = None) -> dict[str, Any]:
    if users_col is None:
        _require_mongo()
        users_col = users_collection()

    phone = normalize_indian_phone(data.get("phone", ""))
    if len("".join(c for c in phone if c.isdigit())) < 10:
        raise AppError(400, "INVALID_PHONE", "Valid 10-digit mobile number is required.")

    password = data.get("password", "")
    if len(password.strip()) < 6:
        raise AppError(400, "WEAK_PASSWORD", "Password must be at least 6 characters long.")

    if users_col.find_one({"phone": phone}):
        raise AppError(409, "USER_EXISTS", "A user with this mobile number already exists.")

    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    uid = f"usr_{secrets.token_hex(8)}"
    doc = {
        "uid": uid,
        "phone": phone,
        "email": data["email"].strip().lower() if data.get("email") else None,
        "name": data["name"].strip(),
        "displayName": data["name"].strip(),
        "role": data.get("role") or "Field Inspector",
        "passwordHash": hash_password(password),
        "employeeId": data.get("employeeId") or f"INS-{now[:4]}-{phone[-4:]}",
        "department": data.get("department") or "Electrical Inspectorate Division",
        "organizationName": "OFF2FIELD Operations",
        "siteName": data.get("siteName") or "Substation A",
        "status": "Active",
        "createdAt": now,
        "lastLoginAt": now,
        "updatedAt": now,
    }
    users_col.insert_one({**doc})
    public_user = to_public_user(doc)
    token, exp = create_access_token(
        {
            "sub": public_user["uid"],
            "phone": public_user["phone"],
            "email": public_user.get("email"),
            "role": public_user["role"],
            "name": public_user["name"],
        }
    )
    record_audit_event("USER_REGISTERED", public_user["name"], details=f"Registered {uid} ({public_user['role']}).")
    return {
        "token": token,
        "expiresAt": datetime.fromtimestamp(exp, tz=timezone.utc).isoformat().replace("+00:00", "Z"),
        "user": public_user,
    }


def login_user(data: dict[str, Any], users_col: Any = None) -> dict[str, Any]:
    if users_col is None:
        _require_mongo()
        users_col = users_collection()

    doc = None
    if data.get("phone"):
        doc = users_col.find_one({"phone": normalize_indian_phone(data["phone"])})
    elif data.get("email"):
        doc = users_col.find_one({"email": data["email"].strip().lower()})

    if not doc or not verify_password(data.get("password", ""), doc.get("passwordHash", "")):
        raise AppError(401, "INVALID_CREDENTIALS", "Mobile number/email or password is incorrect.")

    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    users_col.update_one({"uid": doc["uid"]}, {"$set": {"lastLoginAt": now, "updatedAt": now}})
    doc["lastLoginAt"] = now
    doc["updatedAt"] = now
    public_user = to_public_user(doc)
    token, exp = create_access_token(
        {
            "sub": public_user["uid"],
            "phone": public_user["phone"],
            "email": public_user.get("email"),
            "role": public_user["role"],
            "name": public_user["name"],
        }
    )
    record_audit_event("USER_LOGIN", public_user["name"], details=f"Authenticated {public_user['uid']}.")
    return {
        "token": token,
        "expiresAt": datetime.fromtimestamp(exp, tz=timezone.utc).isoformat().replace("+00:00", "Z"),
        "user": public_user,
    }


def get_user_by_id(uid: str, users_col: Any = None) -> dict[str, Any] | None:
    if users_col is None:
        _require_mongo()
        users_col = users_collection()
    doc = users_col.find_one({"uid": uid})
    return to_public_user(doc) if doc else None


def list_users(users_col: Any = None) -> list[dict[str, Any]]:
    if users_col is None:
        _require_mongo()
        users_col = users_collection()
    return [to_public_user(d) for d in users_col.find({}).limit(500)]


def update_user_role(uid: str, role: str, users_col: Any = None) -> dict[str, Any]:
    if users_col is None:
        _require_mongo()
        users_col = users_collection()
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    res = users_col.update_one({"uid": uid}, {"$set": {"role": role, "updatedAt": now}})
    if not res.matched_count:
        raise AppError(404, "USER_NOT_FOUND", f"User '{uid}' not found.")
    doc = users_col.find_one({"uid": uid})
    record_audit_event("USER_ROLE_UPDATED", uid, details=f"Updated role to {role}.")
    return to_public_user(doc)
