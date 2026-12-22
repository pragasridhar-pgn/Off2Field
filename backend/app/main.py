from __future__ import annotations

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database.connection.client import close_mongo_client
from database.connection.config import load_database_env
from .api.router import api_router
from .core.config import get_app_settings
from .core.exceptions import AppError
from .middleware.error_handler import (
    app_error_handler,
    generic_error_handler,
    mongo_not_configured_handler,
)
from .middleware.logging import request_logger_middleware
from database.connection.client import MongoNotConfiguredError


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_database_env()
    yield
    close_mongo_client()


def create_app() -> FastAPI:
    cfg = get_app_settings()
    app = FastAPI(
        title="OFF2FIELD API",
        version=cfg["version"],
        description="Python FastAPI backend for OFF2FIELD (MongoDB Atlas + GridFS inspectionImages).",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg["corsOrigins"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.middleware("http")(request_logger_middleware)

    app.add_exception_handler(AppError, app_error_handler)
    app.add_exception_handler(MongoNotConfiguredError, mongo_not_configured_handler)
    app.add_exception_handler(Exception, generic_error_handler)

    app.include_router(api_router)
    return app


app = create_app()
