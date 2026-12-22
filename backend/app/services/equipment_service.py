from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from database.collections.repositories import equipment_collection
from database.connection.config import get_mongo_config
from database.seed.equipment_seed import (
    get_seed_equipment_assets,
    get_seed_facilities,
    get_seed_templates,
)

_memory_equipment: dict[str, dict[str, Any]] = {
    a["id"]: dict(a) for a in get_seed_equipment_assets()
}


def list_equipment(
    *,
    category: str | None = None,
    facility_id: str | None = None,
    search: str | None = None,
) -> list[dict[str, Any]]:
    items = list(_memory_equipment.values())
    if get_mongo_config().configured:
        try:
            col = equipment_collection()
            if col.count_documents({}) > 0:
                items = list(col.find({}, {"_id": 0}).limit(500))
        except Exception:
            pass

    if facility_id:
        items = [a for a in items if a.get("facilityId") == facility_id]
    if category and category != "All":
        cat_lower = category.lower()
        items = [a for a in items if str(a.get("category", "")).lower() == cat_lower]
    if search:
        q = search.lower().strip()
        items = [
            a
            for a in items
            if q in str(a.get("assetCode", "")).lower()
            or q in str(a.get("name", "")).lower()
            or q in str(a.get("serialNumber", "")).lower()
            or q in str(a.get("manufacturer", "")).lower()
            or q in str(a.get("locationName", "")).lower()
        ]
    return items


def get_equipment_by_code(code_or_id: str) -> dict[str, Any] | None:
    target = code_or_id.upper()
    for asset in list_equipment():
        if str(asset.get("assetCode", "")).upper() == target or str(asset.get("id", "")).upper() == target:
            facility = next((f for f in get_seed_facilities() if f["id"] == asset.get("facilityId")), None)
            templates = get_seed_templates()
            template = next(
                (t for t in templates if t.get("equipmentTypeId") == asset.get("equipmentTypeId")),
                templates[0] if templates else None,
            )
            return {**asset, "facility": facility, "template": template}
    return None


def upsert_equipment(payload: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    eq_id = payload.get("id") or f"EQP-{payload['assetCode'].upper()}"
    doc = {
        **_memory_equipment.get(eq_id, {}),
        **payload,
        "id": eq_id,
        "createdAt": payload.get("createdAt") or now,
        "updatedAt": now,
    }
    _memory_equipment[eq_id] = doc
    if get_mongo_config().configured:
        equipment_collection().update_one({"id": eq_id}, {"$set": doc}, upsert=True)
    return doc


def delete_equipment(code_or_id: str) -> bool:
    target = code_or_id.upper()
    deleted = False
    for key in list(_memory_equipment.keys()):
        val = _memory_equipment[key]
        if key.upper() == target or str(val.get("assetCode", "")).upper() == target:
            del _memory_equipment[key]
            deleted = True
    if get_mongo_config().configured:
        res = equipment_collection().delete_one(
            {"$or": [{"id": code_or_id}, {"assetCode": target}]}
        )
        deleted = deleted or res.deleted_count > 0
    return deleted


def list_facilities() -> list[dict[str, Any]]:
    return get_seed_facilities()


def list_templates() -> list[dict[str, Any]]:
    return get_seed_templates()


def get_template_for_type(equipment_type_id: str) -> dict[str, Any] | None:
    templates = get_seed_templates()
    return next(
        (t for t in templates if t.get("equipmentTypeId") == equipment_type_id),
        templates[0] if templates else None,
    )
