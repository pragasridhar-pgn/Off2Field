from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any

from .config import get_jwt_secret

_SCRYPT_N = 16384
_SCRYPT_R = 8
_SCRYPT_P = 1
_SCRYPT_DKLEN = 64


def hash_password(plain_password: str) -> str:
    """Hashes a password with a per-user random salt using scrypt."""
    salt = secrets.token_hex(16)
    derived = hashlib.scrypt(
        plain_password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=_SCRYPT_DKLEN,
    ).hex()
    return f"scrypt${salt}${derived}"


def verify_password(plain_password: str, stored_hash: str) -> bool:
    """Verifies a plaintext password against a stored scrypt hash in constant time."""
    if not plain_password or not stored_hash:
        return False
    parts = stored_hash.split("$")
    if len(parts) != 3 or parts[0] != "scrypt":
        return False
    _, salt, key_hex = parts
    try:
        derived = hashlib.scrypt(
            plain_password.encode("utf-8"),
            salt=salt.encode("utf-8"),
            n=_SCRYPT_N,
            r=_SCRYPT_R,
            p=_SCRYPT_P,
            dklen=_SCRYPT_DKLEN,
        )
        stored = bytes.fromhex(key_hex)
        return len(derived) == len(stored) and hmac.compare_digest(derived, stored)
    except Exception:
        return False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    pad = "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode((data + pad).encode("ascii"))


def create_access_token(payload: dict[str, Any], ttl_seconds: int = 60 * 60 * 24 * 7) -> tuple[str, int]:
    now = int(time.time())
    exp = now + ttl_seconds
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    body_obj = {**payload, "iat": now, "exp": exp}
    body = _b64url_encode(json.dumps(body_obj, separators=(",", ":")).encode())
    signing_input = f"{header}.{body}".encode("ascii")
    sig = _b64url_encode(hmac.new(get_jwt_secret().encode("utf-8"), signing_input, hashlib.sha256).digest())
    return f"{header}.{body}.{sig}", exp


def verify_access_token(token: str) -> dict[str, Any] | None:
    if not token or not isinstance(token, str):
        return None
    parts = token.split(".")
    if len(parts) != 3:
        return None
    header, body, sig = parts
    signing_input = f"{header}.{body}".encode("ascii")
    expected_sig = _b64url_encode(
        hmac.new(get_jwt_secret().encode("utf-8"), signing_input, hashlib.sha256).digest()
    )
    if not hmac.compare_digest(sig, expected_sig):
        return None
    try:
        payload = json.loads(_b64url_decode(body).decode("utf-8"))
        if isinstance(payload.get("exp"), (int, float)) and time.time() > payload["exp"]:
            return None
        return payload
    except Exception:
        return None
