from __future__ import annotations

import base64
import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.config import settings


def _get_master_key() -> bytes:
    raw = base64.b64decode(settings.EVIDENCE_MASTER_KEY.encode("ascii"))
    if len(raw) != 32:
        raise ValueError("EVIDENCE_MASTER_KEY must decode to exactly 32 bytes (256 bits).")
    return raw


def generate_data_encryption_key() -> bytes:
    return os.urandom(32)


def wrap_dek(dek: bytes, evidence_code: str) -> str:
    """Wrap a 256-bit DEK using AES-256-GCM under the server master KEK."""
    kek = _get_master_key()
    nonce = os.urandom(12)
    aad = f"forensic-ledger:dek:{evidence_code}".encode("utf-8")
    ct = AESGCM(kek).encrypt(nonce, dek, aad)
    return base64.b64encode(nonce + ct).decode("ascii")


def unwrap_dek(wrapped_dek_b64: str, evidence_code: str) -> bytes:
    """Unwrap a 256-bit DEK using AES-256-GCM under the server master KEK."""
    kek = _get_master_key()
    raw = base64.b64decode(wrapped_dek_b64.encode("ascii"))
    nonce, ct = raw[:12], raw[12:]
    aad = f"forensic-ledger:dek:{evidence_code}".encode("utf-8")
    return AESGCM(kek).decrypt(nonce, ct, aad)

