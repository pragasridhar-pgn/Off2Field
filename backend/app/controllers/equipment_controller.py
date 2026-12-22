from ..core.exceptions import AppError
from ..services.equipment_service import (
    delete_equipment,
    get_equipment_by_code,
    get_template_for_type,
    list_equipment,
    list_facilities,
    list_templates,
    upsert_equipment,
)


def list_equipment_controller(category: str | None, facility_id: str | None, search: str | None) -> dict:
    data = list_equipment(category=category, facility_id=facility_id, search=search)
    return {"total": len(data), "data": data}


def get_equipment_controller(code: str) -> dict:
    asset = get_equipment_by_code(code)
    if not asset:
        raise AppError(404, "NOT_FOUND", f"Equipment asset '{code}' not found.")
    return {"data": asset}


def upsert_equipment_controller(data: dict) -> dict:
    return {"success": True, "data": upsert_equipment(data)}


def delete_equipment_controller(code: str) -> dict:
    if not delete_equipment(code):
        raise AppError(404, "NOT_FOUND", f"Equipment asset '{code}' not found.")
    return {"success": True}


def list_facilities_controller() -> dict:
    data = list_facilities()
    return {"total": len(data), "data": data}


def list_templates_controller() -> dict:
    data = list_templates()
    return {"total": len(data), "data": data}


def get_template_controller(equipment_type_id: str) -> dict:
    return {"data": get_template_for_type(equipment_type_id)}
