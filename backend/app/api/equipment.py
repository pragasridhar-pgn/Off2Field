from fastapi import APIRouter, Depends, Query, status

from ..controllers.equipment_controller import (
    delete_equipment_controller,
    get_equipment_controller,
    get_template_controller,
    list_equipment_controller,
    list_facilities_controller,
    list_templates_controller,
    upsert_equipment_controller,
)
from ..middleware.auth import require_roles
from ..schemas.equipment import EquipmentUpsertRequest

equipment_router = APIRouter(prefix="/equipment", tags=["Equipment"])
facilities_router = APIRouter(prefix="/facilities", tags=["Facilities"])
templates_router = APIRouter(prefix="/templates", tags=["Templates"])


@equipment_router.get("")
def list_equipment(
    category: str | None = Query(default=None),
    facilityId: str | None = Query(default=None),
    search: str | None = Query(default=None),
):
    return list_equipment_controller(category, facilityId, search)


@equipment_router.get("/{code}")
def get_equipment(code: str):
    return get_equipment_controller(code)


@equipment_router.post("", status_code=status.HTTP_201_CREATED)
def upsert_equipment(
    body: EquipmentUpsertRequest,
    _user: dict = Depends(require_roles("ADMIN", "SUPERVISOR")),
):
    return upsert_equipment_controller(body.model_dump())


@equipment_router.delete("/{code}")
def delete_equipment(code: str, _user: dict = Depends(require_roles("ADMIN"))):
    return delete_equipment_controller(code)


@facilities_router.get("")
def list_facilities():
    return list_facilities_controller()


@templates_router.get("")
def list_templates():
    return list_templates_controller()


@templates_router.get("/{equipment_type_id}")
def get_template(equipment_type_id: str):
    return get_template_controller(equipment_type_id)
