from typing import Any


def normalize_finding(raw: dict[str, Any], source: str) -> dict[str, Any]:
    """Konversi temuan mentah scanner ke Internal Finding Schema Argus."""
    return {
        "rule_id": str(raw.get("rule_id", "ARGUS-UNKNOWN")),
        "category": str(raw.get("category", "quality")),
        "severity": str(raw.get("severity", "low")).lower(),
        "title": str(raw.get("title", "Untitled finding")),
        "file": str(raw.get("file", "")),
        "line": int(raw.get("line", 0)),
        "description": str(raw.get("description", "")),
        "recommendation": str(raw.get("recommendation", "")),
        "source": source,
        "status": "open",
    }
