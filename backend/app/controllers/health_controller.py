from __future__ import annotations

import time
from datetime import datetime, timezone
from fastapi.responses import JSONResponse

from database.connection.client import get_mongo_status, ping_mongodb
from database.seed.equipment_seed import (
    get_seed_equipment_assets,
    get_seed_facilities,
    get_seed_templates,
)
from ..core.config import get_app_settings
from ..services.audit_service import count_audit_events
from ..services.evidence_service import count_evidence_records
from ..services.inspection_service import count_inspections

_START_TIME = time.time()


def health_response() -> dict:
    cfg = get_app_settings()
    status = get_mongo_status()
    mongo_state = (
        "connected" if status["connected"] else ("configured" if status["configured"] else "not_configured")
    )
    return {
        "status": "ok",
        "application": cfg["applicationLabel"],
        "version": cfg["version"],
        "uptimeSeconds": int(time.time() - _START_TIME),
        "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "environment": cfg["env"],
        "services": {
            "apiServer": "healthy",
            "syncGateway": "healthy",
            "equipmentCatalog": "loaded",
            "auditLogger": "active",
            "mongodb": mongo_state,
        },
        "stats": {
            "equipmentAssetsCount": len(get_seed_equipment_assets()),
            "facilitiesCount": len(get_seed_facilities()),
            "templatesCount": len(get_seed_templates()),
            "backedUpInspectionsCount": count_inspections(),
            "evidenceRecordsCount": count_evidence_records(),
            "auditLogsCount": count_audit_events(),
            "mongodbConfigured": 1 if status["configured"] else 0,
        },
        "mongodb": {
            "configured": status["configured"],
            "connected": status["connected"],
            "dbName": status["dbName"],
            "bucketName": status["bucketName"],
        },
    }


def config_response() -> dict:
    cfg = get_app_settings()
    return {
        "appName": cfg["appName"],
        "appTitle": cfg["appTitle"],
        "version": cfg["version"],
        "countryCode": cfg["countryCode"],
        "supportedRegions": cfg["supportedRegions"],
        "departments": cfg["departments"],
        "features": cfg["features"],
    }


def mongodb_status_response() -> JSONResponse:
    status = get_mongo_status()
    if not status["configured"]:
        return JSONResponse(status_code=503, content={"ok": False, **status})
    ping = ping_mongodb()
    return JSONResponse(status_code=200 if ping["ok"] else 503, content={**status, **ping})
