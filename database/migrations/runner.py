from __future__ import annotations

import importlib
from datetime import datetime, timezone
from pymongo.database import Database

from ..collections import names
from ..connection.client import get_database

MIGRATIONS = ("database.migrations.001_initial_schema",)


def run_migrations(db: Database | None = None) -> list[str]:
    target_db = db if db is not None else get_database()
    migrations_col = target_db[names.MIGRATIONS]
    applied: list[str] = []

    for mod_path in MIGRATIONS:
        mod = importlib.import_module(mod_path)
        version = mod.VERSION
        if migrations_col.find_one({"version": version}):
            continue
        mod.upgrade(target_db)
        migrations_col.insert_one(
            {
                "version": version,
                "description": getattr(mod, "DESCRIPTION", ""),
                "appliedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            }
        )
        applied.append(version)
    return applied
