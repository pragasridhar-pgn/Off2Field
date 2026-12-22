from __future__ import annotations

import json
from pathlib import Path

_ROLES_JSON = Path(__file__).resolve().parents[3] / "shared" / "constants" / "roles.json"


def load_roles() -> dict:
    with _ROLES_JSON.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def normalize_role(role: str | None) -> str:
    r = (role or "").strip().lower()
    if r == "admin":
        return "ADMIN"
    if r == "supervisor":
        return "SUPERVISOR"
    if r == "maintenance":
        return "MAINTENANCE"
    if r == "viewer":
        return "VIEWER"
    return "INSPECTOR"


def has_any_role(user_role: str | None, allowed: list[str] | tuple[str, ...]) -> bool:
    canonical = normalize_role(user_role)
    if canonical == "ADMIN":
        return True
    return canonical in {a.upper() for a in allowed}
