from __future__ import annotations

import base64
import os
import struct
from pathlib import Path
from typing import BinaryIO, Tuple

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

MAGIC_HEADER = b"FLEG1"
STREAM_CHUNK_SIZE = 4 * 1024 * 1024  # 4 MB per authenticated GCM frame


def _chunk_nonce(base_nonce: bytes, index: int) -> bytes:
    """Derive a unique 96-bit nonce per chunk without ever reusing (key, nonce)."""
    prefix = base_nonce[:8]
    counter = (int.from_bytes(base_nonce[8:12], "big") + index) & 0xFFFFFFFF
    return prefix + counter.to_bytes(4, "big")


def encrypt_stream_aes256_gcm(
    plaintext_stream: BinaryIO,
    output_path: Path,
    dek: bytes,
    evidence_code: str,
) -> Tuple[str, int]:
    """
    Stream-encrypt plaintext into an authenticated framed AES-256-GCM file.
    Returns (base_nonce_b64, ciphertext_size).
    """
    base_nonce = os.urandom(12)
    aesgcm = AESGCM(dek)
    plaintext_stream.seek(0)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    total_written = 0
    chunk_index = 0

    with output_path.open("wb") as out_f:
        out_f.write(MAGIC_HEADER)
        out_f.write(base_nonce)
        total_written += len(MAGIC_HEADER) + len(base_nonce)

        while True:
            chunk = plaintext_stream.read(STREAM_CHUNK_SIZE)
            if not chunk:
                if chunk_index == 0:
                    # Handle empty edge case cleanly if ever passed
                    nonce = _chunk_nonce(base_nonce, 0)
                    aad = f"{evidence_code}:0".encode("utf-8")
                    ct = aesgcm.encrypt(nonce, b"", aad)
                    out_f.write(struct.pack(">I", len(ct)))
                    out_f.write(ct)
                    total_written += 4 + len(ct)
                break

            nonce = _chunk_nonce(base_nonce, chunk_index)
            aad = f"{evidence_code}:{chunk_index}".encode("utf-8")
            ct = aesgcm.encrypt(nonce, chunk, aad)
            out_f.write(struct.pack(">I", len(ct)))
            out_f.write(ct)
            total_written += 4 + len(ct)
            chunk_index += 1

    plaintext_stream.seek(0)
    return base64.b64encode(base_nonce).decode("ascii"), total_written


def decrypt_bytes_aes256_gcm(
    ciphertext_bytes: bytes,
    dek: bytes,
    evidence_code: str,
) -> bytes:
    """Decrypt framed AES-256-GCM bytes and verify every chunk's authentication tag."""
    if len(ciphertext_bytes) < len(MAGIC_HEADER) + 12 or ciphertext_bytes[:5] != MAGIC_HEADER:
        raise ValueError("Invalid encrypted evidence container header.")

    base_nonce = ciphertext_bytes[5:17]
    pos = 17
    aesgcm = AESGCM(dek)
    plaintext_parts = []
    chunk_index = 0

    while pos < len(ciphertext_bytes):
        if pos + 4 > len(ciphertext_bytes):
            raise ValueError("Corrupted encrypted evidence frame length.")
        frame_len = struct.unpack(">I", ciphertext_bytes[pos : pos + 4])[0]
        pos += 4
        if pos + frame_len > len(ciphertext_bytes):
            raise ValueError("Truncated encrypted evidence frame.")
        frame = ciphertext_bytes[pos : pos + frame_len]
        pos += frame_len

        nonce = _chunk_nonce(base_nonce, chunk_index)
        aad = f"{evidence_code}:{chunk_index}".encode("utf-8")
        plaintext_parts.append(aesgcm.decrypt(nonce, frame, aad))
        chunk_index += 1

    return b"".join(plaintext_parts)

