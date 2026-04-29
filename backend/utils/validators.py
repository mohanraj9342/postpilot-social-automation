# ===================================================================
# utils/validators.py — Input Validation Helpers
# ===================================================================
import re

def validate_required_fields(data: dict, fields: list) -> tuple[bool, str]:
    """Returns (is_valid, error_message)."""
    for field in fields:
        if not data.get(field):
            return False, f"'{field}' is required"
    return True, ""


def validate_platform(platform: str) -> bool:
    return platform in ["instagram", "facebook", "linkedin", "all"]


def sanitize_text(text: str, max_length: int = 2000) -> str:
    """Strips dangerous characters and trims length."""
    if not text:
        return ""
    # Remove script tags and SQL patterns
    text = re.sub(r"<script.*?>.*?</script>", "", text, flags=re.DOTALL)
    text = re.sub(r"[;'\"\\]", "", text)
    return text[:max_length].strip()
