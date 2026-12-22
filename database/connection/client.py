from __future__ import annotations

import threading
import time
from typing import Any

from pymongo import MongoClient
from pymongo.database import Database

from .config import get_mongo_config, get_sanitized_host, sanitize_mongo_error


class MongoNotConfiguredError(RuntimeError):
    """Raised when MONGODB_URI is missing or still contains placeholder text."""


_lock = threading.Lock()
_client: MongoClient | None = None
_cached_uri: str = ""
_last_error: str | None = None
_last_connected_at: str | None = None


def get_mongo_client() -> MongoClient:
    """Returns a pooled singleton MongoClient using backend/.env configuration."""
    global _client, _cached_uri, _last_error, _last_connected_at
    cfg = get_mongo_config()

    if not cfg.uri:
        msg = "MONGODB_URI is not set. Add your MongoDB Atlas connection string to backend/.env."
        _last_error = msg
        raise MongoNotConfiguredError(msg)

    if cfg.has_placeholder:
        msg = "MONGODB_URI still contains placeholder text. Replace it in backend/.env."
        _last_error = msg
        raise MongoNotConfiguredError(msg)

    with _lock:
        if _client is not None and _cached_uri == cfg.uri:
            return _client
        if _client is not None:
            try:
                _client.close()
            except Exception:
                pass
            _client = None

        try:
            client = MongoClient(
                cfg.uri,
                maxPoolSize=10,
                minPoolSize=0,
                serverSelectionTimeoutMS=8000,
                connectTimeoutMS=8000,
            )
            _client = client
            _cached_uri = cfg.uri
            _last_error = None
            return client
        except Exception as exc:
            _last_error = sanitize_mongo_error(exc)
            raise RuntimeError(f"MongoDB connection failed: {_last_error}") from None


def get_database() -> Database:
    """Returns the configured MongoDB database (default: OFF2FIELD)."""
    cfg = get_mongo_config()
    return get_mongo_client()[cfg.db_name]


def ping_mongodb() -> dict[str, Any]:
    """Actively pings MongoDB Atlas and returns sanitized latency/status metadata."""
    global _last_error, _last_connected_at
    cfg = get_mongo_config()
    if not cfg.configured:
        return {
            "ok": False,
            "configured": False,
            "connected": False,
            "dbName": cfg.db_name,
            "bucketName": cfg.bucket_name,
            "error": (
                "MONGODB_URI is not set in backend/.env."
                if not cfg.uri
                else "MONGODB_URI still contains placeholder text in backend/.env."
            ),
        }

    start = time.perf_counter()
    try:
        db = get_database()
        db.command("ping")
        latency_ms = round((time.perf_counter() - start) * 1000)
        _last_error = None
        _last_connected_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        return {
            "ok": True,
            "configured": True,
            "connected": True,
            "dbName": cfg.db_name,
            "bucketName": cfg.bucket_name,
            "latencyMs": latency_ms,
            "host": get_sanitized_host(cfg.uri),
        }
    except Exception as exc:
        safe = sanitize_mongo_error(exc)
        _last_error = safe
        return {
            "ok": False,
            "configured": True,
            "connected": False,
            "dbName": cfg.db_name,
            "bucketName": cfg.bucket_name,
            "host": get_sanitized_host(cfg.uri),
            "error": safe,
        }


def get_mongo_status() -> dict[str, Any]:
    """Returns synchronous connection diagnostics without network calls or secrets."""
    cfg = get_mongo_config()
    connected = _client is not None and cfg.configured and _cached_uri == cfg.uri and _last_error is None
    if not cfg.uri:
        msg = "MONGODB_URI is not configured yet in backend/.env."
    elif cfg.has_placeholder:
        msg = "MONGODB_URI contains placeholder text. Please update backend/.env."
    elif connected:
        msg = "MongoDB Atlas client is initialized."
    else:
        msg = _last_error or "Configured; connection initializes on first request."
    return {
        "configured": cfg.configured,
        "connected": connected,
        "hasPlaceholder": cfg.has_placeholder,
        "dbName": cfg.db_name,
        "bucketName": cfg.bucket_name,
        "lastConnectedAt": _last_connected_at,
        "lastError": _last_error,
        "message": msg,
    }


def close_mongo_client() -> None:
    """Closes the singleton MongoDB client and clears cached state."""
    global _client, _cached_uri
    with _lock:
        if _client is not None:
            try:
                _client.close()
            except Exception:
                pass
            _client = None
            _cached_uri = ""
