from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from gridfs import GridFSBucket
from pymongo.database import Database

from ..collections.repositories import evidence_metadata_collection
from ..connection.config import get_mongo_config
from .bucket import get_gridfs_bucket

MAX_IMAGE_SIZE_BYTES = 20 * 1024 * 1024  # 20 MB


def sanitize_filename(raw: str) -> str:
    trimmed = (raw or "inspection_image.jpg").strip()
    cleaned = re.sub(r"[/\\]", "_", trimmed)
    cleaned = re.sub(r"[^\w.\-]", "_", cleaned)
    return cleaned[:180] or "inspection_image.jpg"


def serialize_gridfs_file(grid_file: Any, bucket_name: str) -> dict[str, Any]:
    meta = dict(getattr(grid_file, "metadata", None) or {})
    file_id = str(grid_file._id)
    evidence_id = meta.get("evidenceId") or None
    inspection_id = meta.get("inspectionId") or None
    upload_dt = getattr(grid_file, "upload_date", None)
    uploaded_at = meta.get("uploadedAt") or (
        upload_dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        if isinstance(upload_dt, datetime)
        else datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    )
    return {
        "fileId": file_id,
        "evidenceId": evidence_id,
        "inspectionId": inspection_id,
        "fileName": meta.get("originalFileName") or grid_file.filename,
        "contentType": meta.get("contentType") or "application/octet-stream",
        "size": getattr(grid_file, "length", meta.get("fileSize", 0)),
        "bucket": bucket_name,
        "url": f"/api/images/{file_id}",
        "evidenceUrl": f"/api/images/evidence/{evidence_id}" if evidence_id else None,
        "uploadedAt": uploaded_at,
        "metadata": meta,
    }


def upload_inspection_image(
    data: bytes,
    filename: str,
    content_type: str = "image/jpeg",
    *,
    evidence_id: str | None = None,
    inspection_id: str | None = None,
    user_id: str | None = None,
    description: str = "",
    category: str = "PHOTO",
    location: Any = None,
    db: Database | None = None,
    bucket: GridFSBucket | None = None,
) -> dict[str, Any]:
    """Stores image bytes in GridFS ('inspectionImages') and mirrors metadata."""
    if not data:
        raise ValueError("Image data is empty.")
    if len(data) > MAX_IMAGE_SIZE_BYTES:
        raise ValueError("Image exceeds maximum allowed size of 20 MB.")

    cfg = get_mongo_config()
    target_bucket = bucket if bucket is not None else get_gridfs_bucket(db, cfg.bucket_name)
    safe_name = sanitize_filename(filename)
    clean_mime = (content_type or "image/jpeg").lower().split(";")[0].strip()
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    metadata: dict[str, Any] = {
        "evidenceId": evidence_id.strip() if evidence_id else None,
        "inspectionId": inspection_id.strip() if inspection_id else None,
        "userId": user_id.strip() if user_id else None,
        "originalFileName": safe_name,
        "contentType": clean_mime,
        "fileSize": len(data),
        "description": description.strip(),
        "category": category.strip() or "PHOTO",
        "location": location,
        "uploadedAt": now,
    }

    previous_ids: list[ObjectId] = []
    if metadata["evidenceId"]:
        for old in target_bucket.find({"metadata.evidenceId": metadata["evidenceId"]}):
            previous_ids.append(old._id)

    file_id = target_bucket.upload_from_stream(safe_name, data, metadata=metadata)

    for old_id in previous_ids:
        if old_id != file_id:
            try:
                target_bucket.delete(old_id)
            except Exception:
                pass

    file_id_str = str(file_id)
    result = {
        "fileId": file_id_str,
        "evidenceId": metadata["evidenceId"],
        "inspectionId": metadata["inspectionId"],
        "fileName": safe_name,
        "contentType": clean_mime,
        "size": len(data),
        "bucket": cfg.bucket_name,
        "url": f"/api/images/{file_id_str}",
        "evidenceUrl": f"/api/images/evidence/{metadata['evidenceId']}" if metadata["evidenceId"] else None,
        "uploadedAt": now,
        "metadata": metadata,
    }

    if metadata["evidenceId"] and db is not None:
        evidence_metadata_collection(db).update_one(
            {"id": metadata["evidenceId"]},
            {
                "$set": {
                    "id": metadata["evidenceId"],
                    "inspectionId": metadata["inspectionId"] or "UNASSIGNED",
                    "fileName": safe_name,
                    "fileType": clean_mime,
                    "fileSize": len(data),
                    "description": metadata["description"],
                    "category": metadata["category"],
                    "syncStatus": "SYNCED",
                    "mongoFileId": file_id_str,
                    "mongoImageUrl": result["url"],
                    "mongoSyncStatus": "SYNCED",
                    "mongoSyncedAt": now,
                    "userId": metadata["userId"],
                    "location": metadata["location"],
                    "createdAt": now,
                    "updatedAt": now,
                    "syncedAt": now,
                }
            },
            upsert=True,
        )

    return result


def download_image_by_id(file_id: str, bucket: GridFSBucket | None = None) -> tuple[bytes, dict[str, Any]]:
    if not ObjectId.is_valid(file_id):
        raise ValueError("Invalid MongoDB ObjectId.")
    target_bucket = bucket if bucket is not None else get_gridfs_bucket()
    grid_out = target_bucket.open_download_stream(ObjectId(file_id))
    data = grid_out.read()
    meta = dict(getattr(grid_out, "metadata", None) or {})
    meta.setdefault("originalFileName", grid_out.filename)
    return data, meta


def download_image_by_evidence_id(evidence_id: str, bucket: GridFSBucket | None = None) -> tuple[bytes, dict[str, Any]] | None:
    target_bucket = bucket if bucket is not None else get_gridfs_bucket()
    cursor = target_bucket.find({"metadata.evidenceId": evidence_id}).sort("uploadDate", -1).limit(1)
    files = list(cursor)
    if not files:
        return None
    grid_out = target_bucket.open_download_stream(files[0]._id)
    meta = dict(getattr(grid_out, "metadata", None) or {})
    meta.setdefault("originalFileName", grid_out.filename)
    return grid_out.read(), meta


def list_images(
    *,
    inspection_id: str | None = None,
    evidence_id: str | None = None,
    limit: int = 50,
    bucket: GridFSBucket | None = None,
) -> list[dict[str, Any]]:
    cfg = get_mongo_config()
    target_bucket = bucket if bucket is not None else get_gridfs_bucket()
    filt: dict[str, Any] = {}
    if inspection_id:
        filt["metadata.inspectionId"] = inspection_id
    if evidence_id:
        filt["metadata.evidenceId"] = evidence_id
    safe_limit = min(max(limit, 1), 200)
    files = list(target_bucket.find(filt).sort("uploadDate", -1).limit(safe_limit))
    return [serialize_gridfs_file(f, cfg.bucket_name) for f in files]


def delete_image_by_id(file_id: str, bucket: GridFSBucket | None = None) -> None:
    if not ObjectId.is_valid(file_id):
        raise ValueError("Invalid MongoDB ObjectId.")
    target_bucket = bucket if bucket is not None else get_gridfs_bucket()
    target_bucket.delete(ObjectId(file_id))


def delete_images_by_evidence_id(evidence_id: str, bucket: GridFSBucket | None = None) -> int:
    target_bucket = bucket if bucket is not None else get_gridfs_bucket()
    files = list(target_bucket.find({"metadata.evidenceId": evidence_id}))
    for f in files:
        target_bucket.delete(f._id)
    return len(files)
