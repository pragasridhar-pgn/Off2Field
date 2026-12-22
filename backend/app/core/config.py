from __future__ import annotations

import os
import secrets
from functools import lru_cache
from pathlib import Path
from database.connection.config import load_database_env

REPO_ROOT = Path(__file__).resolve().parents[3]
_ephemeral_secret: str | None = None


def get_jwt_secret() -> str:
    global _ephemeral_secret
    load_database_env()
    val = os.getenv("JWT_SECRET", "").strip()
    if len(val) >= 16:
        return val
    if _ephemeral_secret is None:
        _ephemeral_secret = secrets.token_hex(32)
    return _ephemeral_secret


@lru_cache(maxsize=1)
def get_app_settings() -> dict:
    load_database_env()
    origins_raw = os.getenv("CORS_ORIGINS", "*")
    origins = [o.strip() for o in origins_raw.split(",") if o.strip()] or ["*"]
    return {
        "appName": "OFF2FIELD",
        "appTitle": "Government Electrical Equipment Field Inspection OS",
        "applicationLabel": "OFF2FIELD Industrial Inspection & Field Management (FastAPI)",
        "version": "2.0.0",
        "countryCode": "+91",
        "env": os.getenv("ENV", "development"),
        "corsOrigins": origins,
        "supportedRegions": [
            "Chennai North",
            "Tambaram South",
            "Guindy West",
            "Ennore Industrial Bay",
            "Avadi Feeder",
            "Cheyyar Solar Park",
        ],
        "departments": [
            "Transmission & Grid Substation",
            "Distribution & Feeder Yard",
            "Thermal & Hydro Generation",
            "Renewable Power Systems",
            "Heavy Machinery & Industrial Drives",
        ],
        "features": {
            "offlineFirstDexie": True,
            "mongoAtlasDatabase": True,
            "mongoGridFS": True,
            "pythonFastApiBackend": True,
            "rbacAuth": True,
            "smartThresholdValidation": True,
            "qrCodeAssetScanner": True,
            "cameraEvidenceWithGPS": True,
            "pdfReportGenerator": True,
            "auditTrailLogging": True,
        },
    }
