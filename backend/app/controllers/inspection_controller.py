from ..core.exceptions import AppError
from ..services.audit_service import record_audit_event
from ..services.inspection_service import (
    backup_inspections,
    delete_inspection,
    get_inspection,
    list_findings,
    list_inspections,
    upsert_finding,
    upsert_inspection,
    validate_readings,
)


def list_inspections_controller() -> dict:
    data = list_inspections()
    return {"total": len(data), "data": data}


def get_inspection_controller(inspection_id: str) -> dict:
    rec = get_inspection(inspection_id)
    if not rec:
        raise AppError(404, "INSPECTION_NOT_FOUND", f"Inspection '{inspection_id}' not found.")
    return {"data": rec}


def create_inspection_controller(data: dict) -> dict:
    saved = upsert_inspection(data)
    record_audit_event("INSPECTION_CREATED", saved.get("officerId") or "Officer", inspection_id=saved["id"])
    return {"success": True, "data": saved}


def update_inspection_controller(inspection_id: str, data: dict) -> dict:
    return {"success": True, "data": upsert_inspection({**data, "id": inspection_id})}


def delete_inspection_controller(inspection_id: str) -> dict:
    if not delete_inspection(inspection_id):
        raise AppError(404, "INSPECTION_NOT_FOUND", f"Inspection '{inspection_id}' not found.")
    return {"success": True, "id": inspection_id}


def backup_inspections_controller(inspections: list, officer_id: str | None, device_id: str | None) -> dict:
    res = backup_inspections(inspections, officer_id, device_id)
    record_audit_event("INSPECTION_BACKUP", officer_id or "Officer", details=f"Backed up {res['backedUpCount']} records.")
    return {"success": True, **res}


def validate_inspection_controller(asset_code: str, readings: dict) -> dict:
    res = validate_readings(asset_code, readings)
    if res is None:
        raise AppError(404, "ASSET_NOT_FOUND", f"Equipment '{asset_code}' not found.")
    return res


def list_findings_controller(inspection_id: str) -> dict:
    data = list_findings(inspection_id)
    return {"total": len(data), "data": data}


def create_finding_controller(inspection_id: str, data: dict) -> dict:
    return {"success": True, "data": upsert_finding({**data, "inspectionId": inspection_id})}
