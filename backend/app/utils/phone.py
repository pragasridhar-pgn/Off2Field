import re


def normalize_indian_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", str(raw or ""))
    if len(digits) == 10:
        return f"+91{digits}"
    if len(digits) == 12 and digits.startswith("91"):
        return f"+{digits}"
    stripped = re.sub(r"[\s\-()]", "", str(raw or "").strip())
    if stripped.startswith("+"):
        return stripped
    return f"+91{digits[-10:]}" if digits else ""
