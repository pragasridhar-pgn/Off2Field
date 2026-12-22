from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any

from database.collections.repositories import findings_collection, inspections_collection
from database.connection.config import get_mongo_config
from database.seed.equipment_seed import get_seed_equipment_assets, get_seed_templates

_memory_inspections: dict[str, dict[str, Any]] = {}
_memory_findings: dict[str, dict[str, Any]] = {}


def list_inspections() -> list[dict[str, Any]]:
    if get_mongo_config().configured:
        try:
            docs = list(inspections_collection().find({}, {"_id": 0}).sort("updatedAt", -1).limit(500))
            if docs:
                return docs
        except Exception:
            pass
    return list(_memory_inspections.values())


def get_inspection(inspection_id: str) -> dict[str, Any] | None:
    if get_mongo_config().configured:
        try:
            doc = inspections_collection().find_one({"id": inspection_id}, {"_id": 0})
            if doc:
                return doc
        except Exception:
            pass
    return _memory_inspections.get(inspection_id)


def upsert_inspection(data: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    insp_id = str(data.get("id") or f"INS-{int(time.time() * 1000)}")
    existing = _memory_inspections.get(insp_id, {})
    doc = {
        **existing,
        **data,
        "id": insp_id,
        "status": data.get("status") or existing.get("status") or "DRAFT",
        "checklist": data.get("checklist") if data.get("checklist") is not None else existing.get("checklist", []),
        "notes": data.get("notes") if data.get("notes") is not None else existing.get("notes", ""),
        "resolved": data.get("resolved", existing.get("resolved", False)),
        "syncStatus": "SYNCED",
        "serverSyncStatus": "SYNCED",
        "createdAt": data.get("createdAt") or existing.get("createdAt") or now,
        "updatedAt": data.get("updatedAt") or now,
        "syncedAt": now,
    }
    _memory_inspections[insp_id] = doc
    if get_mongo_config().configured:
        try:
            inspections_collection().update_one({"id": insp_id}, {"$set": doc}, upsert=True)
        except Exception:
            pass
    return doc


def delete_inspection(inspection_id: str) -> bool:
    deleted = _memory_inspections.pop(inspection_id, None) is not None
    if get_mongo_config().configured:
        res = inspections_collection().delete_one({"id": inspection_id})
        deleted = deleted or res.deleted_count > 0
    return deleted


def backup_inspections(
    inspections: list[dict[str, Any]],
    officer_id: str | None = None,
    device_id: str | None = None,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    saved = 0
    for insp in inspections:
        if insp and insp.get("id"):
            upsert_inspection(
                {
                    **insp,
                    "backedUpAt": now,
                    "officerId": officer_id or "UNKNOWN",
                    "deviceId": device_id or "UNKNOWN",
                }
            )
            saved += 1
    return {
        "backedUpCount": saved,
        "totalServerStored": len(_memory_inspections),
        "timestamp": now,
    }


def validate_readings(asset_code: str, readings: dict[str, Any]) -> dict[str, Any] | None:
    asset = next(
        (a for a in get_seed_equipment_assets() if a["assetCode"].upper() == asset_code.upper()),
        None,
    )
    if not asset:
        return None
    templates = get_seed_templates()
    template = next(
        (t for t in templates if t.get("equipmentTypeId") == asset.get("equipmentTypeId")),
        templates[0] if templates else {"sections": []},
    )
    warnings: list[str] = []
    failures: list[str] = []
    total_checks = 0
    for sec in template.get("sections", []):
        for item in sec.get("items", []):
            total_checks += 1
            val = readings.get(item["id"])
            if item.get("required") and (val is None or val == ""):
                failures.append(f"Required item '{item['label']}' is missing.")
    return {
        "valid": len(failures) == 0,
        "warnings": warnings,
        "failures": failures,
        "summary": {
            "totalChecks": total_checks,
            "status": "FAIL" if failures else ("WARNING" if warnings else "PASS"),
        },
    }


def list_findings(inspection_id: str | None = None) -> list[dict[str, Any]]:
    if get_mongo_config().configured:
        try:
            filt = {"inspectionId": inspection_id} if inspection_id else {}
            docs = list(findings_collection().find(filt, {"_id": 0}).sort("createdAt", -1).limit(500))
            if docs:
                return docs
        except Exception:
            pass
    vals = list(_memory_findings.values())
    return [f for f in vals if f.get("inspectionId") == inspection_id] if inspection_id else vals


def upsert_finding(data: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    f_id = str(data.get("id") or f"FND-{int(time.time() * 1000)}")
    doc = {
        **data,
        "id": f_id,
        "createdAt": data.get("createdAt") or now,
        "updatedAt": now,
        "syncedAt": now,
    }
    _memory_findings[f_id] = doc
    if get_mongo_config().configured:
        try:
            findings_collection().update_one({"id": f_id}, {"$set": doc}, upsert=True)
        except Exception:
            pass
    return doc


def count_inspections() -> int:
    return len(_memory_inspections)
