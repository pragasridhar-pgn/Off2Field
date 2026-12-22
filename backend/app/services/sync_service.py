from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from .audit_service import record_audit_event
from .conflict_service import ConflictStrategy, resolve_conflict
from .evidence_service import count_evidence_records, save_evidence_metadata
from .inspection_service import count_inspections, get_inspection, upsert_inspection


def get_sync_status() -> dict[str, Any]:
    return {
        "status": "ONLINE",
        "readyForSync": True,
        "activeQueueSize": 0,
        "totalSyncedInspections": count_inspections(),
        "totalEvidenceStored": count_evidence_records(),
        "lastSyncTimestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    }


def process_sync_push(
    items: list[dict[str, Any]],
    *,
    user_id: str | None = None,
    device_id: str | None = None,
    strategy: ConflictStrategy = "LAST_WRITE_WINS",
) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    results: list[dict[str, Any]] = []

    for item in items:
        try:
            entity_type = str(item.get("entityType", "")).upper()
            op_type = str(item.get("operationType", "")).upper()
            payload = item.get("payload") or {}

            if (entity_type == "INSPECTION" or "INSPECTION" in op_type) and payload.get("id"):
                existing = get_inspection(str(payload["id"]))
                to_save = payload
                winner = None
                if existing:
                    decision = resolve_conflict(payload, existing, strategy)
                    to_save = decision["resolved"]
                    if decision["conflictDetected"]:
                        winner = decision["winner"]
                upsert_inspection({**to_save, "id": str(payload["id"]), "userId": user_id, "deviceId": device_id})
                entry: dict[str, Any] = {"id": str(item.get("id", payload["id"])), "status": "SYNCED"}
                if winner:
                    entry["conflictResolved"] = winner
                results.append(entry)
                continue

            if (entity_type == "EVIDENCE" or "EVIDENCE" in op_type) and payload.get("id"):
                save_evidence_metadata(
                    {
                        "id": str(payload["id"]),
                        "inspectionId": str(payload.get("inspectionId", "UNASSIGNED")),
                        "fileName": str(payload.get("fileName", f"evidence_{payload['id']}.jpg")),
                        "fileType": str(payload.get("fileType", "image/jpeg")),
                        "fileSize": int(payload.get("fileSize", 0)),
                        "description": str(payload.get("description", "")),
                        "syncStatus": "SYNCED",
                        "createdAt": str(payload.get("createdAt", now)),
                        "updatedAt": now,
                        "syncedAt": now,
                    }
                )
            results.append({"id": str(item.get("id", "unknown")), "status": "SYNCED"})
        except Exception as exc:
            results.append({"id": str(item.get("id", "unknown")), "status": "FAILED", "error": str(exc)})

    record_audit_event(
        "SYNC_PUSH",
        user_id or "Officer",
        details=f"Processed batch of {len(items)} sync queue operations from {device_id or 'Device'}.",
    )
    return {
        "success": True,
        "processed": len(items),
        "results": results,
        "serverTime": now,
    }
