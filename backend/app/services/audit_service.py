from __future__ import annotations

import random
import time
from datetime import datetime, timezone
from typing import Any

from database.collections.repositories import audit_events_collection
from database.connection.config import get_mongo_config
from database.seed.equipment_seed import get_seed_equipment_assets, get_seed_facilities

_memory_logs: list[dict[str, Any]] = [
    {
        "id": "AUD-SRV-001",
        "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "action": "SYSTEM_START",
        "user": "OFF2FIELD FastAPI Server",
        "details": "Python FastAPI Backend Engine initialized.",
        "isOffline": False,
    },
    {
        "id": "AUD-SRV-002",
        "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "action": "CATALOG_LOADED",
        "user": "System Admin",
        "details": f"Loaded {len(get_seed_equipment_assets())} equipment assets and {len(get_seed_facilities())} facilities.",
        "isOffline": False,
    },
]


def record_audit_event(
    action: str,
    user: str,
    *,
    asset_id: str | None = None,
    inspection_id: str | None = None,
    details: str = "",
    is_offline: bool = False,
) -> dict[str, Any]:
    entry = {
        "id": f"AUD-{int(time.time() * 1000)}-{random.randint(100, 999)}",
        "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "action": action,
        "user": user,
        "assetId": asset_id,
        "inspectionId": inspection_id,
        "details": details,
        "isOffline": is_offline,
    }
    _memory_logs.insert(0, entry)
    if len(_memory_logs) > 500:
        del _memory_logs[500:]

    if get_mongo_config().configured:
        try:
            audit_events_collection().insert_one({**entry})
        except Exception:
            pass
    return entry


def list_audit_events(limit: int = 50) -> dict[str, Any]:
    safe_limit = min(max(limit, 1), 200)
    if get_mongo_config().configured:
        try:
            col = audit_events_collection()
            total = col.count_documents({})
            if total > 0:
                docs = list(col.find({}, {"_id": 0}).sort("timestamp", -1).limit(safe_limit))
                return {"total": total, "data": docs}
        except Exception:
            pass
    return {"total": len(_memory_logs), "data": _memory_logs[:safe_limit]}


def count_audit_events() -> int:
    return len(_memory_logs)
