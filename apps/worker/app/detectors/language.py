from pathlib import Path

EXTENSION_LANGUAGE_MAP: dict[str, str] = {
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".py": "Python",
    ".rs": "Rust",
    ".php": "PHP",
    ".go": "Go",
    ".java": "Java",
    ".kt": "Kotlin",
    ".rb": "Ruby",
    ".sql": "SQL",
    ".yml": "YAML",
    ".yaml": "YAML",
    ".sh": "Bash",
    ".html": "HTML",
    ".css": "CSS",
    ".scss": "SCSS",
    ".json": "JSON",
}

IGNORED_DIRS = {
    ".git",
    "node_modules",
    ".next",
    "target",
    ".venv",
    "__pycache__",
    "dist",
    "build",
    "vendor",
}


def detect_languages(root_dir: Path) -> list[str]:
    counts: dict[str, int] = {}

    for path in root_dir.rglob("*"):
        if not path.is_file():
            continue
        if any(part in IGNORED_DIRS for part in path.parts):
            continue

        language = EXTENSION_LANGUAGE_MAP.get(path.suffix.lower())
        if language:
            counts[language] = counts.get(language, 0) + 1

    sorted_languages = sorted(counts.items(), key=lambda item: (-item[1], item[0]))
    return [lang for lang, _ in sorted_languages]
