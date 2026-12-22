from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.main import app
from app.services.conflict_service import resolve_conflict


def test_conflict_resolution_strategies():
    local = {"id": "INS-1", "notes": "local", "updatedAt": "2026-12-22T12:00:00Z"}
    cloud = {"id": "INS-1", "notes": "cloud", "updatedAt": "2026-12-22T10:00:00Z"}
    assert resolve_conflict(local, cloud, "LAST_WRITE_WINS")["winner"] == "LOCAL"
    assert resolve_conflict(cloud, local, "LAST_WRITE_WINS")["winner"] == "CLOUD"
    assert resolve_conflict(cloud, local, "LOCAL_WINS")["winner"] == "LOCAL"
    assert resolve_conflict(local, cloud, "CLOUD_WINS")["winner"] == "CLOUD"


def test_equipment_inspections_sync_and_audit(monkeypatch):
    monkeypatch.setattr("app.services.inspection_service.get_mongo_config", lambda: type("Cfg", (), {"configured": False})())
    monkeypatch.setattr("app.services.equipment_service.get_mongo_config", lambda: type("Cfg", (), {"configured": False})())
    monkeypatch.setattr("app.services.audit_service.get_mongo_config", lambda: type("Cfg", (), {"configured": False})())
    client = TestClient(app)

    eq = client.get("/api/equipment")
    assert eq.status_code == 200 and eq.json()["total"] > 0

    one = client.get("/api/equipment/TRF-102")
    assert one.status_code == 200 and one.json()["data"]["assetCode"] == "TRF-102"

    assert client.get("/api/facilities").json()["total"] > 0
    assert client.get("/api/templates").json()["total"] > 0

    # Create inspection + finding
    c = client.post(
        "/api/inspections",
        json={
            "id": "INS-PY-001",
            "machine": "TRF-102",
            "site": "Substation A",
            "status": "DRAFT",
            "notes": "Initial offline",
            "updatedAt": "2026-12-22T10:00:00Z",
        },
    )
    assert c.status_code == 201

    f = client.post(
        "/api/inspections/INS-PY-001/findings",
        json={"assetId": "TRF-102", "title": "Oil seepage", "severity": "HIGH", "remark": "Check gasket"},
    )
    assert f.status_code == 201
    assert client.get("/api/inspections/INS-PY-001/findings").json()["total"] == 1

    # Sync push with newer offline edit wins conflict resolution
    s = client.post(
        "/api/sync/push",
        json={
            "userId": "usr_test",
            "deviceId": "DEV-0001",
            "strategy": "LAST_WRITE_WINS",
            "items": [
                {
                    "id": "Q-1",
                    "entityType": "INSPECTION",
                    "operationType": "UPDATE_INSPECTION",
                    "payload": {
                        "id": "INS-PY-001",
                        "status": "SUBMITTED",
                        "notes": "Updated offline",
                        "updatedAt": "2026-12-22T12:00:00Z",
                    },
                }
            ],
        },
    )
    assert s.status_code == 200
    assert s.json()["results"][0]["conflictResolved"] == "LOCAL"
    assert client.get("/api/inspections/INS-PY-001").json()["data"]["status"] == "SUBMITTED"

    # RBAC delete check
    insp_token, _ = create_access_token({"sub": "u1", "role": "Field Inspector"})
    admin_token, _ = create_access_token({"sub": "u2", "role": "Admin"})
    assert client.delete("/api/inspections/INS-PY-001", headers={"Authorization": f"Bearer {insp_token}"}).status_code == 403
    assert client.delete("/api/inspections/INS-PY-001", headers={"Authorization": f"Bearer {admin_token}"}).status_code == 200

    # Audit log
    log = client.post("/api/audit/log", json={"action": "PY_TEST", "user": "Tester", "details": "Verified"})
    assert log.status_code == 200 and log.json()["success"] is True
