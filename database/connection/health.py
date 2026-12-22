"""CLI health check: `python -m database.connection.health`."""
from __future__ import annotations

import sys

from .client import close_mongo_client, get_database, ping_mongodb
from .config import get_mongo_config
from ..gridfs.bucket import get_gridfs_bucket


def main() -> int:
    cfg = get_mongo_config()
    print("=== OFF2FIELD MongoDB Atlas Connection Test (Python) ===")
    print(f"Database name : {cfg.db_name}")
    print(f"GridFS bucket : {cfg.bucket_name}")

    result = ping_mongodb()
    if not result["ok"]:
        status = "NOT CONFIGURED" if not result["configured"] else "CONNECTION FAILED"
        print(f"Status        : {status}")
        if result.get("host"):
            print(f"Cluster host  : {result['host']}")
        print(f"Error         : {result.get('error')}")
        close_mongo_client()
        return 1

    db = get_database()
    collections = db.list_collection_names()
    bucket = get_gridfs_bucket(db)
    file_count = len(list(bucket.find({}, limit=1000)))
    print("Status        : CONNECTED")
    print(f"Cluster host  : {result.get('host', 'unknown')}")
    print(f"Ping latency  : {result.get('latencyMs')} ms")
    print(f"Collections   : {', '.join(collections) if collections else '(none yet)'}")
    print(f"GridFS images : {file_count} file(s) in '{cfg.bucket_name}'")
    close_mongo_client()
    return 0


if __name__ == "__main__":
    sys.exit(main())
