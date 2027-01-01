import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

from app.normalizer import normalize_finding

SEVERITY_MAP = {
    "ERROR": "high",
    "WARNING": "medium",
    "INFO": "low",
}

QUALITY_CATEGORIES = {
    "best-practice",
    "maintainability",
    "correctness",
    "performance",
    "portability",
    "style",
    "code-quality",
}


def _classify_category(check_id: str, extra: dict[str, Any]) -> str:
    metadata = extra.get("metadata") or {}
    meta_category = str(metadata.get("category", "")).lower()
    if meta_category in QUALITY_CATEGORIES:
        return "code_quality"

    lower_id = check_id.lower()
    if any(
        token in lower_id
        for token in (
            "best-practice",
            "maintainability",
            "correctness",
            "performance",
            "unused",
            "dead-code",
        )
    ):
        return "code_quality"

    return "security"


def run_semgrep(target_dir: Path, timeout_seconds: int = 120) -> dict[str, Any]:
    binary = shutil.which("semgrep")
    if not binary:
        return {
            "tool_name": "semgrep",
            "status": "skipped",
            "reason": "semgrep binary not found in PATH",
            "findings": [],
        }

    cmd = [
        binary,
        "--config",
        "auto",
        "--json",
        "--quiet",
        str(target_dir),
    ]

    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout_seconds,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return {
            "tool_name": "semgrep",
            "status": "failed",
            "reason": f"semgrep timed out after {timeout_seconds}s",
            "findings": [],
        }

    try:
        payload = json.loads(proc.stdout or "{}")
    except json.JSONDecodeError:
        return {
            "tool_name": "semgrep",
            "status": "failed",
            "reason": "invalid JSON output from semgrep",
            "findings": [],
        }

    findings: list[dict[str, Any]] = []
    for item in payload.get("results", []):
        extra = item.get("extra", {})
        check_id = str(item.get("check_id", "ARGUS-SEMGREP"))
        raw_sev = str(extra.get("severity", "INFO")).upper()
        severity = SEVERITY_MAP.get(raw_sev, "low")
        rel_path = str(item.get("path", ""))
        try:
            rel_path = (
                Path(rel_path).resolve().relative_to(target_dir.resolve()).as_posix()
            )
        except ValueError:
            pass

        findings.append(
            normalize_finding(
                {
                    "rule_id": check_id,
                    "category": _classify_category(check_id, extra),
                    "severity": severity,
                    "title": str(extra.get("message", "Static analysis finding"))[:255],
                    "file": rel_path,
                    "line": int(item.get("start", {}).get("line", 0)),
                    "description": str(extra.get("message", "")),
                    "recommendation": "Review the flagged code pattern and apply secure coding best practices.",
                },
                source="semgrep",
            )
        )

    return {
        "tool_name": "semgrep",
        "status": "completed",
        "findings": findings,
    }
