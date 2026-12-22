from __future__ import annotations

from pymongo.collection import Collection
from pymongo.database import Database

from ..connection.client import get_database
from . import names


def _resolve_db(db: Database | None) -> Database:
    return db if db is not None else get_database()


def users_collection(db: Database | None = None) -> Collection:
    return _resolve_db(db)[names.USERS]


def equipment_collection(db: Database | None = None) -> Collection:
    return _resolve_db(db)[names.EQUIPMENT]


def inspections_collection(db: Database | None = None) -> Collection:
    return _resolve_db(db)[names.INSPECTIONS]


def findings_collection(db: Database | None = None) -> Collection:
    return _resolve_db(db)[names.FINDINGS]


def evidence_metadata_collection(db: Database | None = None) -> Collection:
    return _resolve_db(db)[names.EVIDENCE_METADATA]


def audit_events_collection(db: Database | None = None) -> Collection:
    return _resolve_db(db)[names.AUDIT_EVENTS]
