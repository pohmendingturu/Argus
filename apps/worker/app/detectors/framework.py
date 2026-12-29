import json
from pathlib import Path

IGNORED_DIRS = {
    ".git",
    "node_modules",
    ".next",
    "target",
    ".venv",
    "__pycache__",
    "vendor",
}


def _read_text_safe(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8", errors="ignore").lower()
    except OSError:
        return ""


def detect_frameworks(root_dir: Path) -> list[str]:
    detected: set[str] = set()

    for path in root_dir.rglob("*"):
        if not path.is_file():
            continue
        if any(part in IGNORED_DIRS for part in path.parts):
            continue

        name = path.name.lower()

        if name == "package.json":
            try:
                data = json.loads(path.read_text(encoding="utf-8", errors="ignore"))
                deps = {
                    **data.get("dependencies", {}),
                    **data.get("devDependencies", {}),
                }
                dep_keys = {str(k).lower() for k in deps.keys()}
                if "next" in dep_keys:
                    detected.add("Next.js")
                if "react" in dep_keys:
                    detected.add("React")
                if "vue" in dep_keys:
                    detected.add("Vue")
                if "tailwindcss" in dep_keys:
                    detected.add("Tailwind CSS")
                if "express" in dep_keys:
                    detected.add("Express")
            except (json.JSONDecodeError, OSError):
                pass

        elif name == "cargo.toml":
            content = _read_text_safe(path)
            if "axum" in content:
                detected.add("Axum")
            if "actix-web" in content:
                detected.add("Actix Web")
            if "tokio" in content:
                detected.add("Tokio")

        elif name in {"requirements.txt", "pyproject.toml"}:
            content = _read_text_safe(path)
            if "fastapi" in content:
                detected.add("FastAPI")
            if "django" in content:
                detected.add("Django")
            if "flask" in content:
                detected.add("Flask")

        elif name == "composer.json":
            content = _read_text_safe(path)
            if "laravel/framework" in content:
                detected.add("Laravel")

    return sorted(detected)
