from __future__ import annotations

import base64
import os
import secrets
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Forensic Ledger"
    APP_ENV: str = "development"
    DEBUG: bool = False

    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'forensic_ledger.db').as_posix()}"

    JWT_SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    JWT_REMEMBER_ME_EXPIRE_MINUTES: int = 1440

    EVIDENCE_MASTER_KEY: str = ""

    BOOTSTRAP_ADMIN_EMAIL: str = "demo.admin@example.test"
    BOOTSTRAP_ADMIN_PASSWORD: str = "Admin@Forensic2026!"
    BOOTSTRAP_ADMIN_NAME: str = "Demo Admin"

    BLOCKCHAIN_RPC_URL: str = "http://127.0.0.1:8545"
    BLOCKCHAIN_CHAIN_ID: int = 31337
    BLOCKCHAIN_DEPLOYMENTS_FILE: str = str(BASE_DIR / "blockchain" / "deployments" / "localhost.json")

    ADMIN_SIGNER_PRIVATE_KEY: str = ""
    CUSTODIAN1_SIGNER_PRIVATE_KEY: str = ""
    CUSTODIAN2_SIGNER_PRIVATE_KEY: str = ""
    COURT_SIGNER_PRIVATE_KEY: str = ""

    IPFS_API_URL: str = "http://127.0.0.1:5001"
    IPFS_FALLBACK_LOCAL_STORE: bool = True

    STORAGE_ROOT: str = str(BASE_DIR / "storage")
    MAX_UPLOAD_SIZE_MB: int = 250

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def storage_path(self) -> Path:
        p = Path(self.STORAGE_ROOT)
        if not p.is_absolute():
            p = (BACKEND_DIR / p).resolve()
        p.mkdir(parents=True, exist_ok=True)
        return p


def _load_or_create_dev_secrets(settings: Settings) -> Settings:
    """Ensure local dev runs have persistent cryptographic keys without hardcoding secrets in code."""
    key_file = BACKEND_DIR / ".dev_keys.json"
    if settings.JWT_SECRET_KEY and settings.EVIDENCE_MASTER_KEY:
        return settings

    import json
    stored = {}
    if key_file.exists():
        try:
            stored = json.loads(key_file.read_text(encoding="utf-8"))
        except Exception:
            stored = {}

    changed = False
    if not settings.JWT_SECRET_KEY:
        if "jwt_secret" not in stored:
            stored["jwt_secret"] = secrets.token_hex(32)
            changed = True
        settings.JWT_SECRET_KEY = stored["jwt_secret"]

    if not settings.EVIDENCE_MASTER_KEY:
        if "master_key" not in stored:
            stored["master_key"] = base64.b64encode(os.urandom(32)).decode("ascii")
            changed = True
        settings.EVIDENCE_MASTER_KEY = stored["master_key"]

    if changed and settings.APP_ENV == "development":
        key_file.write_text(json.dumps(stored, indent=2), encoding="utf-8")

    return settings


settings = _load_or_create_dev_secrets(Settings())

