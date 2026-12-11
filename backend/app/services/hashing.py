from __future__ import annotations

import hashlib
from pathlib import Path
from typing import BinaryIO

CHUNK_SIZE = 1024 * 1024  # 1 MB streaming chunks


def compute_sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def compute_sha256_stream(file_obj: BinaryIO) -> tuple[str, int]:
    hasher = hashlib.sha256()
    total_size = 0
    file_obj.seek(0)
    while True:
        chunk = file_obj.read(CHUNK_SIZE)
        if not chunk:
            break
        hasher.update(chunk)
        total_size += len(chunk)
    file_obj.seek(0)
    return hasher.hexdigest(), total_size


def compute_sha256_file(path: Path) -> str:
    hasher = hashlib.sha256()
    with path.open("rb") as f:
        while True:
            chunk = f.read(CHUNK_SIZE)
            if not chunk:
                break
            hasher.update(chunk)
    return hasher.hexdigest()

