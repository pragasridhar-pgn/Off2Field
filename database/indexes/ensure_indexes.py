from __future__ import annotations

from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database

from ..collections import names
from ..connection.config import get_mongo_config


def ensure_indexes(db: Database, bucket_name: str | None = None) -> list[str]:
    """Creates recommended indexes across all OFF2FIELD collections and GridFS files."""
    bucket = bucket_name or get_mongo_config().bucket_name
    created: list[str] = []

    specs = [
        (names.USERS, [("uid", ASCENDING)], {"unique": True}),
        (names.USERS, [("phone", ASCENDING)], {"unique": True}),
        (names.USERS, [("email", ASCENDING)], {"sparse": True}),
        (names.EQUIPMENT, [("id", ASCENDING)], {"unique": True}),
        (names.EQUIPMENT, [("assetCode", ASCENDING)], {"unique": True}),
        (names.EQUIPMENT, [("facilityId", ASCENDING), ("category", ASCENDING)], {}),
        (names.INSPECTIONS, [("id", ASCENDING)], {"unique": True}),
        (names.INSPECTIONS, [("userId", ASCENDING), ("updatedAt", DESCENDING)], {}),
        (names.INSPECTIONS, [("machine", ASCENDING), ("status", ASCENDING)], {}),
        (names.FINDINGS, [("id", ASCENDING)], {"unique": True}),
        (names.FINDINGS, [("inspectionId", ASCENDING), ("severity", ASCENDING)], {}),
        (names.EVIDENCE_METADATA, [("id", ASCENDING)], {"unique": True}),
        (names.EVIDENCE_METADATA, [("inspectionId", ASCENDING), ("createdAt", DESCENDING)], {}),
        (names.AUDIT_EVENTS, [("id", ASCENDING)], {"unique": True}),
        (names.AUDIT_EVENTS, [("timestamp", DESCENDING)], {}),
        (f"{bucket}.files", [("metadata.evidenceId", ASCENDING)], {}),
        (f"{bucket}.files", [("metadata.inspectionId", ASCENDING)], {}),
        (f"{bucket}.files", [("uploadDate", DESCENDING)], {}),
    ]

    for col_name, keys, opts in specs:
        idx_name = db[col_name].create_index(keys, **opts)
        created.append(f"{col_name}.{idx_name}")
    return created
