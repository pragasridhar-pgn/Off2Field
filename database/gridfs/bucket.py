from __future__ import annotations

from gridfs import GridFSBucket
from pymongo.database import Database

from ..connection.client import get_database
from ..connection.config import get_mongo_config


def get_gridfs_bucket(db: Database | None = None, bucket_name: str | None = None) -> GridFSBucket:
    """Returns a GridFSBucket bound to 'inspectionImages' (or configured bucket name)."""
    target_db = db if db is not None else get_database()
    name = bucket_name or get_mongo_config().bucket_name
    return GridFSBucket(target_db, bucket_name=name)
