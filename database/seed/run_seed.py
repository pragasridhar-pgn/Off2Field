"""Seed MongoDB 'equipment' collection: `python -m database.seed.run_seed`."""
from __future__ import annotations

from datetime import datetime, timezone
from pymongo.database import Database

from ..collections.repositories import equipment_collection
from ..connection.client import close_mongo_client, get_database
from .equipment_seed import get_seed_equipment_assets


def seed_equipment(db: Database | None = None) -> int:
    target_db = db if db is not None else get_database()
    col = equipment_collection(target_db)
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    assets = get_seed_equipment_assets()
    for asset in assets:
        col.update_one(
            {"id": asset["id"]},
            {"$set": {**asset, "updatedAt": now}, "$setOnInsert": {"createdAt": now}},
            upsert=True,
        )
    return len(assets)


if __name__ == "__main__":
    count = seed_equipment()
    print(f"Seeded {count} equipment assets into MongoDB collection 'equipment'.")
    close_mongo_client()
