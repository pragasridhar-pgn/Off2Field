from __future__ import annotations

import json
from pathlib import Path
from typing import Any

CATALOG_JSON_PATH = Path(__file__).resolve().parents[2] / "shared" / "constants" / "equipment_catalog.json"


def load_catalog_data() -> dict[str, Any]:
    """Loads the language-neutral equipment catalog exported from shared/constants/."""
    with CATALOG_JSON_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def get_seed_equipment_assets() -> list[dict[str, Any]]:
    return load_catalog_data().get("equipmentAssets", [])


def get_seed_facilities() -> list[dict[str, Any]]:
    return load_catalog_data().get("facilities", [])


def get_seed_templates() -> list[dict[str, Any]]:
    raw = load_catalog_data().get("templates", [])
    if isinstance(raw, dict):
        return list(raw.values())
    return raw
