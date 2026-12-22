from __future__ import annotations

from datetime import datetime, timezone
from fastapi.responses import Response

from database.connection.config import get_mongo_config
from database.gridfs.storage import sanitize_filename
from ..core.exceptions import AppError
from ..services.audit_service import record_audit_event
from ..services.evidence_service import (
    delete_image_by_id,
    delete_images_by_evidence_id,
    download_image_by_evidence_id,
    download_image_by_id,
    get_evidence_metadata,
    list_images,
    save_evidence_metadata,
    store_image_bytes,
)
from ..utils.files import is_allowed_image_mime, parse_data_url


def upload_image_controller(
    raw_bytes: bytes,
    filename: str,
    content_type: str,
    *,
    evidence_id: str | None = None,
    inspection_id: str | None = None,
    user_id: str | None = None,
    description: str = "",
    category: str = "PHOTO",
    location=None,
) -> dict:
    if not raw_bytes:
        raise AppError(400, "EMPTY_IMAGE", "Uploaded image file is empty.")
    if content_type != "application/octet-stream" and not is_allowed_image_mime(content_type):
        raise AppError(400, "UNSUPPORTED_MEDIA_TYPE", f"Unsupported image MIME type: {content_type}")

    saved = store_image_bytes(
        raw_bytes,
        filename,
        "image/jpeg" if content_type == "application/octet-stream" else content_type,
        evidence_id=evidence_id,
        inspection_id=inspection_id,
        user_id=user_id,
        description=description,
        category=category,
        location=location,
    )
    record_audit_event(
        "IMAGE_UPLOADED_GRIDFS",
        user_id or "Officer",
        inspection_id=inspection_id,
        details=f"Stored {saved['fileName']} ({saved['size']} bytes) in GridFS bucket '{saved['bucket']}'.",
    )
    return {"success": True, **saved}


def upload_image_json_controller(body: dict) -> dict:
    raw, mime = parse_data_url(body["dataUrl"], body.get("fileType") or "image/jpeg")
    ev_id = body.get("evidenceId")
    return upload_image_controller(
        raw,
        body.get("fileName") or f"evidence_{ev_id or 'photo'}.jpg",
        mime,
        evidence_id=ev_id,
        inspection_id=body.get("inspectionId"),
        user_id=body.get("userId"),
        description=body.get("description") or "",
        category=body.get("category") or "PHOTO",
        location=body.get("location"),
    )


def list_images_controller(inspection_id: str | None, evidence_id: str | None, limit: int) -> dict:
    data = list_images(inspection_id=inspection_id, evidence_id=evidence_id, limit=limit)
    return {"bucket": get_mongo_config().bucket_name, "total": len(data), "data": data}


def get_image_response(file_id: str) -> Response:
    try:
        data, meta = download_image_by_id(file_id)
    except ValueError as exc:
        raise AppError(400, "INVALID_IMAGE_ID", str(exc)) from None
    except Exception:
        raise AppError(404, "IMAGE_NOT_FOUND", f"Image '{file_id}' not found in GridFS.") from None

    safe_name = sanitize_filename(meta.get("originalFileName") or f"{file_id}.jpg")
    return Response(
        content=data,
        media_type=meta.get("contentType") or "application/octet-stream",
        headers={
            "Content-Disposition": f'inline; filename="{safe_name}"',
            "Cache-Control": "public, max-age=31536000, immutable",
        },
    )


def get_image_by_evidence_response(evidence_id: str) -> Response:
    res = download_image_by_evidence_id(evidence_id)
    if not res:
        raise AppError(404, "IMAGE_NOT_FOUND", f"No image found for evidenceId '{evidence_id}'.")
    data, meta = res
    safe_name = sanitize_filename(meta.get("originalFileName") or f"{evidence_id}.jpg")
    return Response(
        content=data,
        media_type=meta.get("contentType") or "application/octet-stream",
        headers={"Content-Disposition": f'inline; filename="{safe_name}"'},
    )


def delete_image_controller(file_id: str) -> dict:
    try:
        delete_image_by_id(file_id)
    except ValueError as exc:
        raise AppError(400, "INVALID_IMAGE_ID", str(exc)) from None
    except Exception:
        raise AppError(404, "IMAGE_NOT_FOUND", f"Image '{file_id}' not found in GridFS.") from None
    return {"success": True, "fileId": file_id}


def delete_evidence_images_controller(evidence_id: str) -> dict:
    count = delete_images_by_evidence_id(evidence_id)
    if count == 0:
        raise AppError(404, "IMAGE_NOT_FOUND", f"No image found for evidenceId '{evidence_id}'.")
    return {"success": True, "evidenceId": evidence_id, "deletedCount": count}


def save_evidence_compat_controller(body: dict) -> dict:
    ev_id = body.get("evidenceId")
    insp_id = body.get("inspectionId")
    if not ev_id or not insp_id:
        raise AppError(400, "MISSING_FIELDS", "evidenceId and inspectionId are required.")
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    mongo_file_id = None
    mongo_url = None
    if body.get("dataUrl") and get_mongo_config().configured:
        try:
            raw, mime = parse_data_url(body["dataUrl"], body.get("fileType") or "image/jpeg")
            saved = store_image_bytes(
                raw,
                body.get("fileName") or f"evidence_{ev_id}.jpg",
                mime,
                evidence_id=ev_id,
                inspection_id=insp_id,
                description=body.get("description") or "",
            )
            mongo_file_id = saved["fileId"]
            mongo_url = saved["url"]
        except Exception:
            pass
    save_evidence_metadata(
        {
            "id": ev_id,
            "inspectionId": insp_id,
            "fileName": body.get("fileName") or f"evidence_{ev_id}.jpg",
            "fileType": body.get("fileType") or "image/jpeg",
            "description": body.get("description") or "",
            "mongoFileId": mongo_file_id,
            "mongoImageUrl": mongo_url,
            "syncStatus": "SYNCED",
            "uploadedAt": now,
        }
    )
    out = {
        "success": True,
        "evidenceId": ev_id,
        "downloadUrl": mongo_url or f"/api/evidence/{ev_id}",
        "syncedAt": now,
    }
    if mongo_file_id:
        out["mongoFileId"] = mongo_file_id
        out["imageUrl"] = mongo_url
    return out


def get_evidence_compat_controller(evidence_id: str) -> dict:
    rec = get_evidence_metadata(evidence_id)
    if not rec:
        raise AppError(404, "EVIDENCE_NOT_FOUND", f"Evidence '{evidence_id}' not found.")
    return {"data": rec}
