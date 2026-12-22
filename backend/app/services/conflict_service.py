from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

ConflictStrategy = Literal["LOCAL_WINS", "CLOUD_WINS", "LAST_WRITE_WINS"]


def _parse_ts(raw: str | None) -> float:
    if not raw:
        return 0.0
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00")).timestamp()
    except Exception:
        return 0.0


def resolve_conflict(
    local: dict[str, Any],
    cloud: dict[str, Any],
    strategy: ConflictStrategy = "LAST_WRITE_WINS",
) -> dict[str, Any]:
    local_ts = _parse_ts(local.get("updatedAt"))
    cloud_ts = _parse_ts(cloud.get("updatedAt"))
    conflict = bool(local_ts and cloud_ts and local_ts != cloud_ts)

    if strategy == "LOCAL_WINS":
        return {"winner": "LOCAL", "resolved": local, "conflictDetected": conflict}
    if strategy == "CLOUD_WINS":
        return {"winner": "CLOUD", "resolved": cloud, "conflictDetected": conflict}

    if local_ts > cloud_ts:
        return {"winner": "LOCAL", "resolved": local, "conflictDetected": conflict}
    return {"winner": "CLOUD", "resolved": cloud, "conflictDetected": conflict}
