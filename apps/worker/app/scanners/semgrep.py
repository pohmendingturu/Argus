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
                    "rule_id": str(item.get("check_id", "ARGUS-SEMGREP")),
                    "category": "security",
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
