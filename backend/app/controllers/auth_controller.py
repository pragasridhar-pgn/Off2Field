from ..core.exceptions import AppError
from ..services.auth_service import (
    get_user_by_id,
    list_users,
    login_user,
    register_user,
    update_user_role,
)


def register_controller(data: dict) -> dict:
    return register_user(data)


def login_controller(data: dict) -> dict:
    return login_user(data)


def me_controller(current_user: dict) -> dict:
    user = get_user_by_id(current_user["sub"])
    if not user:
        raise AppError(404, "USER_NOT_FOUND", "User record not found.")
    return {"user": user}


def list_users_controller() -> dict:
    users = list_users()
    return {"total": len(users), "data": users}


def update_role_controller(uid: str, role: str) -> dict:
    return {"success": True, "user": update_user_role(uid, role)}
