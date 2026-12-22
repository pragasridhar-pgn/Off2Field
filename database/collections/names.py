"""Canonical MongoDB collection names and GridFS bucket name."""

USERS = "users"
EQUIPMENT = "equipment"
INSPECTIONS = "inspections"
FINDINGS = "findings"
EVIDENCE_METADATA = "evidenceMetadata"
AUDIT_EVENTS = "auditEvents"
MIGRATIONS = "_migrations"

DEFAULT_GRIDFS_BUCKET = "inspectionImages"

ALL_COLLECTIONS = (
    USERS,
    EQUIPMENT,
    INSPECTIONS,
    FINDINGS,
    EVIDENCE_METADATA,
    AUDIT_EVENTS,
)
