from fastapi import APIRouter, Depends, status

from ..controllers.inspection_controller import (
    backup_inspections_controller,
    create_finding_controller,
    create_inspection_controller,
    delete_inspection_controller,
    get_inspection_controller,
    list_findings_controller,
    list_inspections_controller,
    update_inspection_controller,
    validate_inspection_controller,
)
from ..middleware.auth import require_roles
from ..schemas.inspection import (
    FindingCreateRequest,
    InspectionBackupRequest,
    InspectionUpsertRequest,
    InspectionValidateRequest,
)

router = APIRouter(prefix="/inspections", tags=["Inspections"])


@router.get("")
def list_inspections():
    return list_inspections_controller()


@router.post("/backup")
def backup_inspections(body: InspectionBackupRequest):
    return backup_inspections_controller(body.inspections, body.officerId, body.deviceId)


@router.post("/validate")
def validate_inspection(body: InspectionValidateRequest):
    return validate_inspection_controller(body.assetCode, body.readings)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_inspection(body: InspectionUpsertRequest):
    return create_inspection_controller(body.model_dump())


@router.get("/{inspection_id}")
def get_inspection(inspection_id: str):
    return get_inspection_controller(inspection_id)


@router.put("/{inspection_id}")
def update_inspection(inspection_id: str, body: InspectionUpsertRequest):
    return update_inspection_controller(inspection_id, body.model_dump(exclude_unset=True))


@router.delete("/{inspection_id}")
def delete_inspection(inspection_id: str, _user: dict = Depends(require_roles("ADMIN", "SUPERVISOR"))):
    return delete_inspection_controller(inspection_id)


@router.get("/{inspection_id}/findings")
def list_findings(inspection_id: str):
    return list_findings_controller(inspection_id)


@router.post("/{inspection_id}/findings", status_code=status.HTTP_201_CREATED)
def create_finding(inspection_id: str, body: FindingCreateRequest):
    return create_finding_controller(inspection_id, body.model_dump())
