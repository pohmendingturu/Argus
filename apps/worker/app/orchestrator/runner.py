import time
from pathlib import Path
from typing import Any

from app.detectors import detect_frameworks, detect_languages, inspect_structure
from app.scanners import run_gitleaks, run_osv_scanner, run_semgrep


def run_project_scan(target_dir: Path, timeout_seconds: int = 120) -> dict[str, Any]:
    started = time.perf_counter()

    languages = detect_languages(target_dir)
    frameworks = detect_frameworks(target_dir)
    structure = inspect_structure(target_dir)

    tool_results = [
        run_semgrep(target_dir, timeout_seconds=timeout_seconds),
        run_gitleaks(target_dir, timeout_seconds=timeout_seconds),
        run_osv_scanner(target_dir, timeout_seconds=timeout_seconds),
    ]

    all_findings: list[dict[str, Any]] = []
    tools_meta: list[dict[str, Any]] = []

    for res in tool_results:
        tools_meta.append(
            {
                "tool_name": res["tool_name"],
                "status": res["status"],
                "reason": res.get("reason"),
            }
        )
        all_findings.extend(res.get("findings", []))

    summary = {
        "total_findings": len(all_findings),
        "critical_count": sum(1 for f in all_findings if f["severity"] == "critical"),
        "high_count": sum(1 for f in all_findings if f["severity"] == "high"),
        "medium_count": sum(1 for f in all_findings if f["severity"] == "medium"),
        "low_count": sum(1 for f in all_findings if f["severity"] == "low"),
    }

    duration_ms = int((time.perf_counter() - started) * 1000)

    return {
        "duration_ms": duration_ms,
        "languages": languages,
        "frameworks": frameworks,
        "structure": structure,
        "tools": tools_meta,
        "summary": summary,
        "findings": all_findings,
    }
