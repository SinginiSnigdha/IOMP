from __future__ import annotations

import re
from pathlib import Path
from typing import Tuple

ALLOWED_EXTENSIONS = {
    ".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".tiff",
    ".mp4", ".avi", ".mov", ".mkv", ".webm",
    ".mp3", ".wav", ".ogg", ".flac",
    ".txt", ".log", ".csv", ".json", ".xml", ".eml", ".msg",
    ".pcap", ".pcapng", ".cap",
    ".dd", ".raw", ".e01", ".img", ".iso", ".zip", ".tar", ".gz",
}

BLOCKED_EXECUTABLE_EXTENSIONS = {
    ".exe", ".bat", ".cmd", ".ps1", ".vbs", ".js", ".msi", ".dll", ".scr", ".com", ".sh", ".hta",
}


def sanitize_filename(filename: str) -> str:
    base = Path(filename or "evidence.bin").name
    clean = re.sub(r"[^A-Za-z0-9._-]", "_", base).strip("._")
    return clean or "evidence.bin"


def validate_upload_file(filename: str, size_bytes: int, max_size_mb: int) -> Tuple[bool, str, str]:
    clean_name = sanitize_filename(filename)
    ext = Path(clean_name).suffix.lower()
    if ext in BLOCKED_EXECUTABLE_EXTENSIONS:
        return False, clean_name, f"Executable file extension '{ext}' is not permitted."
    if ext not in ALLOWED_EXTENSIONS:
        return False, clean_name, f"Unsupported forensic file extension '{ext or '(none)'}'."
    if size_bytes <= 0:
        return False, clean_name, "Uploaded evidence file is empty."
    max_bytes = max_size_mb * 1024 * 1024
    if size_bytes > max_bytes:
        return False, clean_name, f"File exceeds maximum allowed size of {max_size_mb} MB."
    return True, clean_name, ext.lstrip(".")

