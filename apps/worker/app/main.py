import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, Optional

from app.orchestrator import run_project_scan


def load_env_file(env_path: Path) -> None:
    """Muat file .env sederhana jika ada (tanpa menimpa env yang sudah diset)."""
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


def api_post(
    url: str,
    token: str,
    payload: Optional[Dict[str, Any]] = None,
    timeout: int = 30,
) -> Dict[str, Any]:
    data = json.dumps(payload or {}).encode("utf-8")
    req = urllib.request.Request(
        url=url,
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "X-Worker-Token": token,
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = resp.read().decode("utf-8")
        return json.loads(body) if body else {}


def process_job(
    api_base: str,
    token: str,
    scan_root: Path,
    job: Dict[str, Any],
) -> None:
    scan_id = job["scan_id"]
    project_id = job["project_id"]
    complete_url = f"{api_base}/internal/worker/scans/{scan_id}/complete"

    # Lokasi folder proyek yang akan di-scan
    target_dir = scan_root / str(project_id)
    if not target_dir.is_dir():
        target_dir = Path(".")

    try:
        result = run_project_scan(target_dir)
        payload = {
            "status": "completed",
            "duration_ms": result.get("duration_ms"),
            "error_message": None,
            "tools": [
                {
                    "tool_name": t.get("tool_name", "unknown"),
                    "tool_version": t.get("tool_version"),
                    "ruleset_version": t.get("ruleset_version"),
                    "status": t.get("status", "skipped"),
                }
                for t in result.get("tools", [])
            ],
            "summary": result.get("summary"),
            "findings": result.get("findings", []),
        }
    except Exception as exc:
        payload = {
            "status": "failed",
            "duration_ms": None,
            "error_message": str(exc)[:500],
            "tools": [],
            "summary": {
                "total_findings": 0,
                "critical_count": 0,
                "high_count": 0,
                "medium_count": 0,
                "low_count": 0,
            },
            "findings": [],
        }

    api_post(complete_url, token, payload)
    print(f"[worker] scan {scan_id} -> {payload['status']}")


def main() -> None:
    load_env_file(Path(".env"))

    api_base = os.environ.get("API_BASE_URL", "http://localhost:8000/api/v1").rstrip(
        "/"
    )
    token = os.environ.get("WORKER_API_TOKEN", "")
    poll_interval = float(os.environ.get("WORKER_POLL_INTERVAL_SECONDS", "3"))
    scan_root = Path(os.environ.get("WORKER_SCAN_ROOT", "/tmp/argus-scans"))

    if not token:
        print("[worker] ERROR: WORKER_API_TOKEN belum diset di environment/.env")
        return

    print(f"[worker] started polling {api_base}/internal/worker/claim")

    while True:
        try:
            resp = api_post(f"{api_base}/internal/worker/claim", token)
            job = resp.get("job")
            if job:
                print(f"[worker] claimed scan {job.get('scan_id')}")
                process_job(api_base, token, scan_root, job)
            else:
                time.sleep(poll_interval)
        except urllib.error.HTTPError as err:
            print(f"[worker] HTTP error {err.code}: {err.reason}")
            time.sleep(poll_interval)
        except Exception as err:
            print(f"[worker] polling error: {err}")
            time.sleep(poll_interval)


if __name__ == "__main__":
    main()
