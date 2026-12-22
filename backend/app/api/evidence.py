from __future__ import annotations

import json
from fastapi import APIRouter, Query, Request, status

from ..controllers.evidence_controller import (
    delete_evidence_images_controller,
    delete_image_controller,
    get_evidence_compat_controller,
    get_image_by_evidence_response,
    get_image_response,
    list_images_controller,
    save_evidence_compat_controller,
    upload_image_controller,
    upload_image_json_controller,
)
from ..core.exceptions import AppError

images_router = APIRouter(prefix="/images", tags=["Images (GridFS)"])
evidence_router = APIRouter(prefix="/evidence", tags=["Evidence"])


@images_router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_image(request: Request):
    ctype = (request.headers.get("content-type") or "").lower()
    if ctype.startswith("multipart/form-data"):
        form = await request.form()
        uploaded = form.get("image") or form.get("file")
        if uploaded is None or not hasattr(uploaded, "read"):
            raise AppError(400, "MISSING_IMAGE", "Provide multipart field 'image' or 'file'.")
        raw = await uploaded.read()
        loc_raw = form.get("location")
        loc = None
        if isinstance(loc_raw, str) and loc_raw.strip():
            try:
                loc = json.loads(loc_raw)
            except Exception:
                loc = loc_raw
        return upload_image_controller(
            raw,
            str(form.get("fileName") or getattr(uploaded, "filename", "evidence.jpg")),
            str(form.get("fileType") or getattr(uploaded, "content_type", "image/jpeg")),
            evidence_id=str(form.get("evidenceId")) if form.get("evidenceId") else None,
            inspection_id=str(form.get("inspectionId")) if form.get("inspectionId") else None,
            user_id=str(form.get("userId")) if form.get("userId") else None,
            description=str(form.get("description") or ""),
            category=str(form.get("category") or "PHOTO"),
            location=loc,
        )
    body = await request.json()
    if not body.get("dataUrl"):
        raise AppError(400, "MISSING_IMAGE", "Provide JSON 'dataUrl' or multipart image file.")
    return upload_image_json_controller(body)


@images_router.get("")
def list_images(
    inspectionId: str | None = Query(default=None),
    evidenceId: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
):
    return list_images_controller(inspectionId, evidenceId, limit)


@images_router.get("/evidence/{evidence_id}")
def get_by_evidence(evidence_id: str):
    return get_image_by_evidence_response(evidence_id)


@images_router.delete("/evidence/{evidence_id}")
def delete_by_evidence(evidence_id: str):
    return delete_evidence_images_controller(evidence_id)


@images_router.get("/{file_id}")
def get_by_id(file_id: str):
    return get_image_response(file_id)


@images_router.delete("/{file_id}")
def delete_by_id(file_id: str):
    return delete_image_controller(file_id)


@evidence_router.post("/upload")
async def upload_evidence_compat(request: Request):
    body = await request.json()
    return save_evidence_compat_controller(body)


@evidence_router.get("/{evidence_id}")
def get_evidence_compat(evidence_id: str):
    return get_evidence_compat_controller(evidence_id)
