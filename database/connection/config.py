from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
_ENV_LOADED = False


def load_database_env() -> None:
    """Loads backend/.env (preferred) and root .env without overriding process env vars."""
    global _ENV_LOADED
    if _ENV_LOADED:
        return
    _ENV_LOADED = True
    for candidate in (REPO_ROOT / "backend" / ".env", REPO_ROOT / ".env"):
        if candidate.exists():
            load_dotenv(dotenv_path=candidate, override=False)


def has_uri_placeholder(uri: str) -> bool:
    if not uri:
        return False
    return bool(re.search(r"<[^>]+>|YOUR_PASSWORD|YOUR_CLUSTER|CHANGEME", uri, re.IGNORECASE))


def sanitize_mongo_error(err: object) -> str:
    raw = str(err or "Unknown MongoDB error")
    redacted = re.sub(r"mongodb(\+srv)?://[^@\s]+@", r"mongodb\1://***:***@", raw, flags=re.IGNORECASE)
    return re.sub(r"password=[^&\s]+", "password=***", redacted, flags=re.IGNORECASE)


def get_sanitized_host(uri: str) -> str | None:
    if not uri or has_uri_placeholder(uri):
        return None
    m = re.search(r"mongodb(?:\+srv)?://(?:[^@/]+@)?([^/?]+)", uri, re.IGNORECASE)
    return m.group(1) if m else None


@dataclass(frozen=True)
class MongoConfig:
    uri: str
    db_name: str
    bucket_name: str

    @property
    def has_placeholder(self) -> bool:
        return has_uri_placeholder(self.uri)

    @property
    def configured(self) -> bool:
        return bool(self.uri) and not self.has_placeholder


def get_mongo_config() -> MongoConfig:
    load_database_env()
    return MongoConfig(
        uri=os.getenv("MONGODB_URI", "").strip(),
        db_name=os.getenv("MONGODB_DB_NAME", "OFF2FIELD").strip() or "OFF2FIELD",
        bucket_name=os.getenv("MONGODB_GRIDFS_BUCKET", "inspectionImages").strip() or "inspectionImages",
    )
