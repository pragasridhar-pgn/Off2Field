from ..services.audit_service import list_audit_events, record_audit_event


def list_audit_controller(limit: int = 50) -> dict:
    return list_audit_events(limit)


def create_audit_controller(data: dict) -> dict:
    entry = record_audit_event(
        data["action"],
        data["user"],
        asset_id=data.get("assetId"),
        inspection_id=data.get("inspectionId"),
        details=data.get("details") or "",
        is_offline=data.get("isOffline", False),
    )
    return {"success": True, "logId": entry["id"]}
