from pathlib import Path
from app.detectors import detect_frameworks, detect_languages, inspect_structure


def test_detectors_on_sample_project(tmp_path: Path) -> None:
    (tmp_path / "package.json").write_text(
        '{"dependencies": {"next": "15.0.0", "react": "19.0.0"}}',
        encoding="utf-8",
    )
    src = tmp_path / "src"
    src.mkdir()
    (src / "index.tsx").write_text("export default function App() {}", encoding="utf-8")

    languages = detect_languages(tmp_path)
    frameworks = detect_frameworks(tmp_path)
    structure = inspect_structure(tmp_path)

    assert "TypeScript" in languages
    assert "Next.js" in frameworks
    assert "React" in frameworks
    assert structure["total_files"] == 2
    assert structure["total_dirs"] == 1
    assert "package.json" in structure["config_files"]
    assert "src/index.tsx" in structure["entry_points"]
