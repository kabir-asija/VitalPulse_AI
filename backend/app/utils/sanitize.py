"""Input sanitization helpers to clean user-supplied text."""

from __future__ import annotations

import re

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]")
_WHITESPACE_RE = re.compile(r"\s+")


def sanitize_text(value: str | None, max_length: int = 500) -> str | None:
    """Strip control characters, collapse extraneous whitespace, and bound length."""
    if value is None:
        return None
    cleaned = _CONTROL_CHARS_RE.sub("", value).strip()
    cleaned = _WHITESPACE_RE.sub(" ", cleaned)
    if not cleaned:
        return None
    return cleaned[:max_length]


def sanitize_tag_list(items: list[str] | None, max_items: int = 20, max_item_len: int = 60) -> list[str]:
    """Normalize and deduplicate string lists (allergies, injuries, conditions)."""
    if not items:
        return []
    seen: set[str] = set()
    result: list[str] = []
    for raw in items:
        cleaned = sanitize_text(raw, max_length=max_item_len)
        if not cleaned:
            continue
        key = cleaned.lower()
        if key in seen:
            continue
        seen.add(key)
        result.append(cleaned)
        if len(result) >= max_items:
            break
    return result
