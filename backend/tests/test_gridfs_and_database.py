import io
from datetime import datetime, timezone
from bson import ObjectId
from fastapi.testclient import TestClient

from app.main import app
from database.connection.config import get_sanitized_host, has_uri_placeholder, sanitize_mongo_error
from database.gridfs import storage as gridfs_storage


class _FakeGridFile:
    def __init__(self, file_id, filename, data, metadata):
        self._id = file_id
        self.filename = filename
        self.data = data
        self.length = len(data)
        self.metadata = metadata
        self.upload_date = datetime.now(timezone.utc)

    def read(self):
        return self.data


class _FakeCursor(list):
    def sort(self, *_args, **_kwargs):
        return self

    def limit(self, n):
        return _FakeCursor(self[:n])


class _FakeBucket:
    def __init__(self):
        self.files = {}

    def upload_from_stream(self, filename, data, metadata=None):
        oid = ObjectId()
        self.files[oid] = _FakeGridFile(oid, filename, data, metadata or {})
        return oid

    def open_download_stream(self, oid):
        if oid not in self.files:
            raise FileNotFoundError(str(oid))
        return self.files[oid]

    def find(self, flt=None):
        flt = flt or {}
        rows = []
        for f in self.files.values():
            if "metadata.evidenceId" in flt and f.metadata.get("evidenceId") != flt["metadata.evidenceId"]:
                continue
            if "metadata.inspectionId" in flt and f.metadata.get("inspectionId") != flt["metadata.inspectionId"]:
                continue
            rows.append(f)
        return _FakeCursor(rows)

    def delete(self, oid):
        if oid not in self.files:
            raise FileNotFoundError(str(oid))
        del self.files[oid]


def test_credential_sanitization_and_placeholders():
    assert has_uri_placeholder("mongodb+srv://u:<db_password>@cluster0.abc.mongodb.net/OFF2FIELD") is True
    assert has_uri_placeholder("mongodb+srv://u:RealSecret@cluster0.abc.mongodb.net/OFF2FIELD") is False
    safe = sanitize_mongo_error("Error connecting mongodb+srv://user:SuperSecret@cluster0.abc.mongodb.net/OFF2FIELD")
    assert "SuperSecret" not in safe and "***:***@" in safe
    assert get_sanitized_host("mongodb+srv://user:pw@cluster0.xyz.mongodb.net/OFF2FIELD") == "cluster0.xyz.mongodb.net"


def test_gridfs_upload_list_download_overwrite_delete(monkeypatch):
    fake_bucket = _FakeBucket()
    monkeypatch.setattr(gridfs_storage, "get_gridfs_bucket", lambda *_args, **_kwargs: fake_bucket)

    client = TestClient(app)

    png_bytes = b"\x89PNG\r\n\x1a\nfakeimgbytes"
    up = client.post(
        "/api/images/upload",
        files={"image": ("gauge.png", io.BytesIO(png_bytes), "image/png")},
        data={"evidenceId": "EVD-PY-1", "inspectionId": "INS-PY-1", "description": "Oil gauge"},
    )
    assert up.status_code == 201
    meta = up.json()
    assert meta["bucket"] == "inspectionImages"
    assert meta["size"] == len(png_bytes)

    lst = client.get("/api/images?inspectionId=INS-PY-1")
    assert lst.status_code == 200 and lst.json()["total"] == 1

    dl = client.get(meta["url"])
    assert dl.status_code == 200 and dl.content == png_bytes

    dl_ev = client.get("/api/images/evidence/EVD-PY-1")
    assert dl_ev.status_code == 200 and dl_ev.content == png_bytes

    # Re-upload same evidenceId replaces older version
    png_v2 = b"\x89PNG\r\n\x1a\nv2bytes"
    up2 = client.post(
        "/api/images/upload",
        files={"image": ("gauge_v2.png", io.BytesIO(png_v2), "image/png")},
        data={"evidenceId": "EVD-PY-1", "inspectionId": "INS-PY-1"},
    )
    assert up2.status_code == 201
    assert client.get("/api/images?evidenceId=EVD-PY-1").json()["total"] == 1
    assert client.get("/api/images/evidence/EVD-PY-1").content == png_v2

    # Invalid ObjectId -> 400
    assert client.get("/api/images/not-an-object-id").status_code == 400

    # Delete by evidenceId
    assert client.delete("/api/images/evidence/EVD-PY-1").status_code == 200
    assert client.get("/api/images/evidence/EVD-PY-1").status_code == 404
