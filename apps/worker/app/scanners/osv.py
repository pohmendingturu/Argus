import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

from app.normalizer import normalize_finding


def run_osv_scanner(target_dir: Path, timeout_seconds: int = 120) -> dict[str, Any]:
    binary = shutil.which("osv-scanner")
    if not binary:
        return {
            "tool_name": "osv-scanner",
            "status": "skipped",
            "reason": "osv-scanner binary not found in PATH",
            "findings": [],
        }

    cmd = [
        binary,
        "scan",
        "--recursive",
        "--format",
        "json",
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
            "tool_name": "osv-scanner",
            "status": "failed",
            "reason": f"osv-scanner timed out after {timeout_seconds}s",
            "findings": [],
        }

    try:
        payload = json.loads(proc.stdout or "{}")
    except json.JSONDecodeError:
        return {
            "tool_name": "osv-scanner",
            "status": "failed",
            "reason": "invalid JSON output from osv-scanner",
            "findings": [],
        }

    findings: list[dict[str, Any]] = []
    for result in payload.get("results", []):
        source_path = str(result.get("source", {}).get("path", ""))
        try:
            source_path = (
                Path(source_path).resolve().relative_to(target_dir.resolve()).as_posix()
            )
        except ValueError:
            pass

        for pkg in result.get("packages", []):
            pkg_name = str(pkg.get("package", {}).get("name", "unknown"))
            pkg_ver = str(pkg.get("package", {}).get("version", ""))
            for vuln in pkg.get("vulnerabilities", []):
                vuln_id = str(vuln.get("id", "OSV-UNKNOWN"))
                summary = str(vuln.get("summary", f"Vulnerable dependency: {pkg_name}"))
                findings.append(
                    normalize_finding(
                        {
                            "rule_id": vuln_id,
                            "category": "dependency",
                            "severity": "high",
                            "title": f"{pkg_name}@{pkg_ver} — {vuln_id}"[:255],
                            "file": source_path,
                            "line": 0,
                            "description": summary,
                            "recommendation": f"Upgrade {pkg_name} to a patched version that resolves {vuln_id}.",
                        },
                        source="osv-scanner",
                    )
                )

    return {
        "tool_name": "osv-scanner",
        "status": "completed",
        "findings": findings,
    }
