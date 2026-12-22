import time
from fastapi.testclient import TestClient
import pytest

from app.core.rbac import has_any_role
from app.core.security import create_access_token, hash_password, verify_access_token, verify_password
from app.main import app
from app.services import auth_service


class _FakeUpdateResult:
    def __init__(self, matched_count: int):
        self.matched_count = matched_count


class _FakeCursor:
    def __init__(self, rows):
        self._rows = rows

    def limit(self, n):
        self._rows = self._rows[:n]
        return self

    def __iter__(self):
        return iter(self._rows)


class _FakeUsersCol:
    def __init__(self):
        self.docs = {}

    def find_one(self, flt):
        for d in self.docs.values():
            if all(d.get(k) == v for k, v in flt.items()):
                return dict(d)
        return None

    def insert_one(self, doc):
        self.docs[doc["uid"]] = dict(doc)

    def update_one(self, flt, update):
        for uid, d in self.docs.items():
            if all(d.get(k) == v for k, v in flt.items()):
                d.update(update.get("$set", {}))
                return _FakeUpdateResult(1)
        return _FakeUpdateResult(0)

    def find(self, _flt=None):
        return _FakeCursor([dict(d) for d in self.docs.values()])


def test_password_hashing_and_tokens():
    h1 = hash_password("FieldPass#2026")
    h2 = hash_password("FieldPass#2026")
    assert h1 != h2
    assert h1.startswith("scrypt$")
    assert verify_password("FieldPass#2026", h1) is True
    assert verify_password("wrong", h1) is False

    token, _ = create_access_token({"sub": "usr_1", "role": "Admin"}, ttl_seconds=60)
    payload = verify_access_token(token)
    assert payload is not None and payload["sub"] == "usr_1"
    assert verify_access_token(token + "x") is None

    expired, _ = create_access_token({"sub": "usr_1"}, ttl_seconds=-5)
    assert verify_access_token(expired) is None

    assert has_any_role("Admin", ["SUPERVISOR"]) is True
    assert has_any_role("Field Inspector", ["ADMIN"]) is False


def test_auth_endpoints_and_rbac(monkeypatch):
    fake_col = _FakeUsersCol()
    monkeypatch.setattr(auth_service, "users_collection", lambda: fake_col)
    monkeypatch.setattr(auth_service, "_require_mongo", lambda: None)

    client = TestClient(app)

    admin_reg = client.post(
        "/api/auth/register",
        json={"phone": "9123456780", "password": "AdminPassword1", "name": "Dr Admin", "role": "Admin"},
    )
    assert admin_reg.status_code == 201
    admin_token = admin_reg.json()["token"]
    assert "passwordHash" not in admin_reg.json()["user"]

    insp_reg = client.post(
        "/api/auth/register",
        json={"phone": "9842635574", "password": "InspPassword1", "name": "Sameer", "role": "Field Inspector"},
    )
    assert insp_reg.status_code == 201
    insp_token = insp_reg.json()["token"]

    bad_login = client.post("/api/auth/login", json={"phone": "9842635574", "password": "wrong"})
    assert bad_login.status_code == 401

    ok_login = client.post("/api/auth/login", json={"phone": "9842635574", "password": "InspPassword1"})
    assert ok_login.status_code == 200

    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {insp_token}"}).status_code == 200
    assert client.get("/api/auth/users", headers={"Authorization": f"Bearer {insp_token}"}).status_code == 403

    users_res = client.get("/api/auth/users", headers={"Authorization": f"Bearer {admin_token}"})
    assert users_res.status_code == 200
    assert users_res.json()["total"] == 2
