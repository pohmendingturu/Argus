import zipfile
from pathlib import Path

MAX_EXTRACTED_BYTES = 200 * 1024 * 1024  # 200 MB
MAX_FILES = 10_000


def safe_extract_zip(zip_path: Path, dest_dir: Path) -> None:
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_root = dest_dir.resolve()

    with zipfile.ZipFile(zip_path, "r") as zf:
        infos = zf.infolist()
        if len(infos) > MAX_FILES:
            raise ValueError(f"Archive contains too many files (max {MAX_FILES})")

        total_size = sum(info.file_size for info in infos)
        if total_size > MAX_EXTRACTED_BYTES:
            raise ValueError("Extracted archive exceeds maximum allowed size")

        for info in infos:
            target = (dest_root / info.filename).resolve()
            if not str(target).startswith(str(dest_root)):
                raise ValueError(f"Unsafe path detected in archive: {info.filename}")

            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                with zf.open(info, "r") as src, open(target, "wb") as dst:
                    dst.write(src.read())
