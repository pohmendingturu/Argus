import json
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from app.normalizer import normalize_finding


def _mask_secret(value: str) -> str:
    if not value:
        return "***"
    if len(value) <= 6:
        return "***"
    return f"{value[:2]}{'*' * (len(value) - 4)}{value[-2:]}"


def run_gitleaks(target_dir: Path, timeout_seconds: int = 120) -> dict[str, Any]:
    binary = shutil.which("gitleaks")
    if not binary:
        return {
            "tool_name": "gitleaks",
            "status": "skipped",
            "reason": "gitleaks binary not found in PATH",
            "findings": [],
        }

    with tempfile.NamedTemporaryFile(suffix=".json", delete=True) as report_file:
        cmd = [
            binary,
            "detect",
            "--source",
            str(target_dir),
            "--no-git",
            "--report-format",
            "json",
            "--report-path",
            report_file.name,
        ]

        try:
            subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=timeout_seconds,
                check=False,
            )
        except subprocess.TimeoutExpired:
            return {
                "tool_name": "gitleaks",
                "status": "failed",
                "reason": f"gitleaks timed out after {timeout_seconds}s",
                "findings": [],
            }

        try:
            raw_text = Path(report_file.name).read_text(encoding="utf-8")
            items = json.loads(raw_text) if raw_text.strip() else []
        except (OSError, json.JSONDecodeError):
            return {
                "tool_name": "gitleaks",
                "status": "failed",
                "reason": "invalid JSON output from gitleaks",
                "findings": [],
            }

    findings: list[dict[str, Any]] = []
    for item in items:
        finding = normalize_finding(
            {
                "rule_id": f"GITLEAKS-{item.get('RuleID', 'SECRET')}",
                "category": "secret",
                "severity": "critical",
                "title": f"Potential hardcoded secret ({item.get('RuleID', 'secret')})",
                "file": str(item.get("File", "")),
                "line": int(item.get("StartLine", 0)),
                "description": str(
                    item.get("Description", "Potential hardcoded credential detected.")
                ),
                "recommendation": "Remove the secret from source code, rotate the credential immediately, and load it from environment variables.",
            },
            source="gitleaks",
        )
        finding["evidence_masked"] = _mask_secret(str(item.get("Secret", "")))
        findings.append(finding)

    return {
        "tool_name": "gitleaks",
        "status": "completed",
        "findings": findings,
    }
