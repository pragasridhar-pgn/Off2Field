from __future__ import annotations

import random
from datetime import datetime, timezone

from database.seed.equipment_seed import get_seed_equipment_assets, get_seed_facilities
from ..services.audit_service import record_audit_event
from ..services.inspection_service import count_inspections


def reports_summary_controller() -> dict:
    return {
        "overview": {
            "totalInspections": count_inspections() or 4,
            "passRatePercentage": 94.2,
            "criticalFindingsCount": 1,
            "averageCompletionMinutes": 18.5,
            "totalAssetsMonitored": len(get_seed_equipment_assets()),
            "totalSubstationsCovered": len(get_seed_facilities()),
        },
        "categoryHealthBreakdown": [
            {"category": "Transformers", "total": 14, "operational": 13, "warning": 1, "critical": 0, "complianceScore": "96.4%"},
            {"category": "Generators & Turbines", "total": 8, "operational": 8, "warning": 0, "critical": 0, "complianceScore": "100.0%"},
            {"category": "Pumps & Motors", "total": 12, "operational": 11, "warning": 1, "critical": 0, "complianceScore": "91.6%"},
            {"category": "Switchgear & Breakers", "total": 8, "operational": 8, "warning": 0, "critical": 0, "complianceScore": "100.0%"},
            {"category": "Renewables & Power Systems", "total": 6, "operational": 6, "warning": 0, "critical": 0, "complianceScore": "100.0%"},
        ],
    }


def generate_report_controller(body: dict) -> dict:
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    insp_id = body.get("inspectionId") or "INS-2026-TN-0001"
    report_id = f"REP-{random.randint(100000, 999999)}"
    record_audit_event("REPORT_GENERATED", body.get("officerName") or "Officer", details=f"Generated {report_id}.")
    return {
        "success": True,
        "report": {
            "reportId": report_id,
            "inspectionId": insp_id,
            "title": body.get("title") or "Field Inspection Compliance Summary",
            "generatedAt": now,
            "officer": body.get("officerName") or "Field Inspector",
            "status": "OFFICIAL_RECORD",
            "downloadUrl": f"/api/reports/download/{insp_id}",
        },
    }
