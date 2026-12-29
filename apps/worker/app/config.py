import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class WorkerConfig:
    api_base_url: str = os.getenv("API_BASE_URL", "http://localhost:8000/api/v1")
    shared_secret: str = os.getenv("WORKER_SHARED_SECRET", "")
    scan_timeout_seconds: int = int(os.getenv("SCAN_TIMEOUT_SECONDS", "120"))


config = WorkerConfig()
