from fastapi.testclient import TestClient
from app.main import app


def test_health_and_config():
    client = TestClient(app)

    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert "OFF2FIELD" in body["application"]
    assert body["stats"]["equipmentAssetsCount"] > 0
    assert body["mongodb"]["dbName"] == "OFF2FIELD"
    assert body["mongodb"]["bucketName"] == "inspectionImages"

    cfg = client.get("/api/config")
    assert cfg.status_code == 200
    cfg_body = cfg.json()
    assert cfg_body["appName"] == "OFF2FIELD"
    assert cfg_body["features"]["mongoGridFS"] is True
    assert cfg_body["features"]["pythonFastApiBackend"] is True
