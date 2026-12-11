from __future__ import annotations

import base64
import hashlib
from pathlib import Path
from typing import Dict, Optional, Tuple

import requests

from app.config import settings


def compute_ipfs_cidv1_raw(data: bytes) -> str:
    """
    Compute specification-compliant IPFS CIDv1 (raw codec 0x55, sha2-256 multihash 0x12 0x20)
    encoded as lowercase base32 multibase ('b...').
    """
    digest = hashlib.sha256(data).digest()
    multihash = bytes([0x01, 0x55, 0x12, 0x20]) + digest
    b32 = base64.b32encode(multihash).decode("ascii").lower().rstrip("=")
    return "b" + b32


class IPFSService:
    def __init__(self) -> None:
        self.api_url = settings.IPFS_API_URL.rstrip("/")
        self.local_blocks_dir = settings.storage_path / "ipfs_local_blocks"
        self.local_blocks_dir.mkdir(parents=True, exist_ok=True)

    def check_health(self) -> Dict[str, str | bool]:
        try:
            resp = requests.post(f"{self.api_url}/api/v0/version", timeout=1.5)
            if resp.status_code == 200:
                info = resp.json()
                return {
                    "connected": True,
                    "mode": "kubo_ipfs",
                    "version": info.get("Version", "unknown"),
                    "endpoint": self.api_url,
                }
        except Exception:
            pass

        return {
            "connected": False,
            "mode": "local_ipfs_store" if settings.IPFS_FALLBACK_LOCAL_STORE else "unavailable",
            "version": "Kubo daemon offline (content-addressed local CIDv1 blockstore active)"
            if settings.IPFS_FALLBACK_LOCAL_STORE
            else "unavailable",
            "endpoint": self.api_url,
        }

    def add_encrypted_bytes(self, encrypted_bytes: bytes, filename: str) -> Tuple[str, str]:
        """
        Upload encrypted evidence bytes to Kubo IPFS (or content-addressed CIDv1 fallback store).
        Returns (cid, storage_mode).
        """
        try:
            resp = requests.post(
                f"{self.api_url}/api/v0/add",
                params={"cid-version": 1, "pin": "true"},
                files={"file": (f"{filename}.enc", encrypted_bytes)},
                timeout=10,
            )
            if resp.status_code == 200:
                data = resp.json()
                cid = data["Hash"]
                # Also mirror locally for resilience
                (self.local_blocks_dir / cid).write_bytes(encrypted_bytes)
                return cid, "kubo_ipfs"
        except Exception:
            pass

        if not settings.IPFS_FALLBACK_LOCAL_STORE:
            raise RuntimeError("Kubo IPFS node is unavailable and local fallback store is disabled.")

        cid = compute_ipfs_cidv1_raw(encrypted_bytes)
        (self.local_blocks_dir / cid).write_bytes(encrypted_bytes)
        return cid, "local_ipfs_store"

    def fetch_encrypted_bytes(self, cid: str, local_fallback_path: Optional[Path] = None) -> Optional[bytes]:
        if not cid:
            return None
        try:
            resp = requests.post(
                f"{self.api_url}/api/v0/cat",
                params={"arg": cid},
                timeout=10,
            )
            if resp.status_code == 200:
                return resp.content
        except Exception:
            pass

        block_path = self.local_blocks_dir / cid
        if block_path.exists():
            return block_path.read_bytes()

        if local_fallback_path and local_fallback_path.exists():
            return local_fallback_path.read_bytes()

        return None


ipfs_service = IPFSService()

