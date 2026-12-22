from fastapi import APIRouter

from .audit import router as audit_router
from .auth import router as auth_router
from .equipment import equipment_router, facilities_router, templates_router
from .evidence import evidence_router, images_router
from .health import router as health_router
from .inspections import router as inspections_router
from .reports import router as reports_router
from .sync import router as sync_router

api_router = APIRouter(prefix="/api")
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(equipment_router)
api_router.include_router(facilities_router)
api_router.include_router(templates_router)
api_router.include_router(inspections_router)
api_router.include_router(images_router)
api_router.include_router(evidence_router)
api_router.include_router(sync_router)
api_router.include_router(reports_router)
api_router.include_router(audit_router)
