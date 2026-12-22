from __future__ import annotations

import logging
from fastapi import Request

logger = logging.getLogger("off2field.api")


async def request_logger_middleware(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api"):
        logger.info("[API %s] %s -> %s", request.method, request.url.path, response.status_code)
    return response
