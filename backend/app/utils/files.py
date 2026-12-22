from __future__ import annotations

import base64
import re
from urllib.parse import unquote_to_bytes


ALLOWED_IMAGE_PREFIX = "image/"


def is_allowed_image_mime(mime: str) -> bool:
    clean = (mime or "").lower().split(";")[0].strip()
    return clean.startswith(ALLOWED_IMAGE_PREFIX)


def parse_data_url(data_url: str, fallback_mime: str = "image/jpeg") -> tuple[bytes, str]:
    trimmed = data_url.strip()
    match = re.match(r"^data:([^;,]+)?(;base64)?,(.*)$", trimmed, re.DOTALL)
    if match:
        mime = (match.group(1) or fallback_mime).lower().strip()
        is_b64 = bool(match.group(2))
        payload = match.group(3) or ""
        raw = base64.b64decode(payload) if is_b64 else unquote_to_bytes(payload)
        return raw, mime
    return base64.b64decode(trimmed), fallback_mime.lower().strip()
