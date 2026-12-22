from __future__ import annotations

from typing import Callable
from fastapi import Depends, Header

from ..core.exceptions import AppError
from ..core.rbac import has_any_role
from ..core.security import verify_access_token


def get_current_user(authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise AppError(401, "UNAUTHORIZED", "Authorization Bearer token is required.")
    token = authorization[7:].strip()
    payload = verify_access_token(token)
    if not payload:
        raise AppError(401, "INVALID_TOKEN", "Access token is invalid or expired.")
    return payload


def require_roles(*allowed_roles: str) -> Callable:
    def dependency(user: dict = Depends(get_current_user)) -> dict:
        if not has_any_role(user.get("role"), allowed_roles):
            raise AppError(
                403,
                "FORBIDDEN",
                f"Role '{user.get('role')}' does not have permission for this operation.",
            )
        return user

    return dependency
