from fastapi import APIRouter, Query

from ..controllers.audit_controller import create_audit_controller, list_audit_controller
from ..schemas.audit import AuditLogRequest

router = APIRouter(prefix="/audit", tags=["Audit"])


@router.get("/logs")
def list_logs(limit: int = Query(default=50, ge=1, le=200)):
    return list_audit_controller(limit)


@router.post("/log")
def create_log(body: AuditLogRequest):
    return create_audit_controller(body.model_dump())
