from fastapi import APIRouter, Depends, status

from ..controllers.auth_controller import (
    list_users_controller,
    login_controller,
    me_controller,
    register_controller,
    update_role_controller,
)
from ..middleware.auth import get_current_user, require_roles
from ..schemas.auth import LoginRequest, RegisterRequest, UpdateRoleRequest

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest):
    return register_controller(body.model_dump())


@router.post("/login")
def login(body: LoginRequest):
    return login_controller(body.model_dump())


@router.get("/me")
def me(user: dict = Depends(get_current_user)):
    return me_controller(user)


@router.get("/users")
def list_users(_user: dict = Depends(require_roles("ADMIN", "SUPERVISOR"))):
    return list_users_controller()


@router.patch("/users/{uid}/role")
def update_role(uid: str, body: UpdateRoleRequest, _user: dict = Depends(require_roles("ADMIN"))):
    return update_role_controller(uid, body.role)
