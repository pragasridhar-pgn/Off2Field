from __future__ import annotations

from fastapi import Request
from fastapi.responses import JSONResponse

from database.connection.client import MongoNotConfiguredError
from database.connection.config import sanitize_mongo_error
from ..core.exceptions import AppError


async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
    body = {"error": exc.code, "message": exc.message}
    if exc.details is not None:
        body["details"] = exc.details
    return JSONResponse(status_code=exc.status_code, content=body)


async def mongo_not_configured_handler(_request: Request, exc: MongoNotConfiguredError) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={"error": "MONGODB_NOT_CONFIGURED", "message": sanitize_mongo_error(exc)},
    )


async def generic_error_handler(_request: Request, exc: Exception) -> JSONResponse:
    safe = sanitize_mongo_error(exc)
    if "MongoDB connection failed" in safe or "ServerSelectionTimeoutError" in safe:
        return JSONResponse(status_code=503, content={"error": "MONGODB_UNAVAILABLE", "message": safe})
    return JSONResponse(status_code=500, content={"error": "INTERNAL_SERVER_ERROR", "message": safe})
