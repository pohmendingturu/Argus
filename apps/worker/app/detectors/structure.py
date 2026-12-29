from pathlib import Path
from typing import Any

IGNORED_DIRS = {
    ".git",
    "node_modules",
    ".next",
    "target",
    ".venv",
    "__pycache__",
    "vendor",
}

CONFIG_FILENAMES = {
    "package.json",
    "tsconfig.json",
    "next.config.ts",
    "next.config.js",
    "next.config.mjs",
    "cargo.toml",
    "pyproject.toml",
    "requirements.txt",
    "composer.json",
    "docker-compose.yml",
    "dockerfile",
    ".env.example",
}

ENTRYPOINT_FILENAMES = {
    "main.rs",
    "main.py",
    "app.py",
    "index.ts",
    "index.tsx",
    "index.js",
    "server.js",
    "server.ts",
}


def inspect_structure(root_dir: Path) -> dict[str, Any]:
    total_files = 0
    total_dirs = 0
    config_files: list[str] = []
    entry_points: list[str] = []
    size_bytes = 0

    for path in root_dir.rglob("*"):
        if any(part in IGNORED_DIRS for part in path.parts):
            continue

        rel = path.relative_to(root_dir).as_posix()
        if path.is_dir():
            total_dirs += 1
        elif path.is_file():
            total_files += 1
            try:
                size_bytes += path.stat().st_size
            except OSError:
                pass

            lower_name = path.name.lower()
            if lower_name in CONFIG_FILENAMES:
                config_files.append(rel)
            if lower_name in ENTRYPOINT_FILENAMES:
                entry_points.append(rel)

    return {
        "total_files": total_files,
        "total_dirs": total_dirs,
        "size_bytes": size_bytes,
        "config_files": sorted(config_files),
        "entry_points": sorted(entry_points),
    }
