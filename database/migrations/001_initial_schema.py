"""Initial migration: ensures core collections and indexes exist."""
from __future__ import annotations
from pymongo.database import Database
from ..indexes.ensure_indexes import ensure_indexes

VERSION = "001_initial_schema"
DESCRIPTION = "Create indexes for users, equipment, inspections, findings, evidenceMetadata, auditEvents, and GridFS inspectionImages."


def upgrade(db: Database) -> list[str]:
    return ensure_indexes(db)
