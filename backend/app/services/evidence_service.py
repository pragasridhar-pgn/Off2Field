from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from database.collections.repositories import evidence_metadata_collection
from database.connection.config import get_mongo_config
from database.gridfs.storage import (
    delete_image_by_id,
    delete_images_by_evidence_id,
    download_image_by_evidence_id,
    download_image_by_id,
    list_images,
    upload_inspection_image,
)

_memory_evidence: dict[str, dict[str, Any]] = {}


def save_evidence_metadata(record: dict[str, Any]) -> None:
    _memory_evidence[record["id"]] = record
    if get_mongo_config().configured:
        try:
            evidence_metadata_collection().update_one({"id": record["id"]}, {"$set": record}, upsert=True)
        except Exception:
            pass


def get_evidence_metadata(evidence_id: str) -> dict[str, Any] | None:
    if get_mongo_config().configured:
        try:
            doc = evidence_metadata_collection().find_one({"id": evidence_id}, {"_id": 0})
            if doc:
                return doc
        except Exception:
            pass
    return _memory_evidence.get(evidence_id)


def count_evidence_records() -> int:
    return len(_memory_evidence)


def store_image_bytes(
    data: bytes,
    filename: str,
    content_type: str,
    *,
    evidence_id: str | None = None,
    inspection_id: str | None = None,
    user_id: str | None = None,
    description: str = "",
    category: str = "PHOTO",
    location: Any = None,
) -> dict[str, Any]:
    saved = upload_inspection_image(
        data,
        filename,
        content_type,
        evidence_id=evidence_id,
        inspection_id=inspection_id,
        user_id=user_id,
        description=description,
        category=category,
        location=location,
    )
    if evidence_id:
        now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        save_evidence_metadata(
            {
                "id": evidence_id,
                "inspectionId": inspection_id or "UNASSIGNED",
                "fileName": saved["fileName"],
                "fileType": saved["contentType"],
                "fileSize": saved["size"],
                "description": description,
                "category": category,
                "syncStatus": "SYNCED",
                "mongoFileId": saved["fileId"],
                "mongoImageUrl": saved["url"],
                "mongoSyncStatus": "SYNCED",
                "mongoSyncedAt": now,
                "createdAt": now,
                "updatedAt": now,
                "syncedAt": now,
            }
        )
    return saved


__all__ = [
    "count_evidence_records",
    "delete_image_by_id",
    "delete_images_by_evidence_id",
    "download_image_by_evidence_id",
    "download_image_by_id",
    "get_evidence_metadata",
    "list_images",
    "save_evidence_metadata",
    "store_image_bytes",
]
