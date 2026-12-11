from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import BigInteger, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Evidence(Base):
    __tablename__ = "evidence"

    id = Column(Integer, primary_key=True, index=True)
    evidence_code = Column(String(32), unique=True, nullable=False, index=True)  # e.g., EV001
    case_id = Column(Integer, ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False, default="")
    category = Column(String(64), nullable=False, default="Digital Artifact")
    original_filename = Column(String(255), nullable=False)
    file_type = Column(String(64), nullable=False)
    file_size = Column(BigInteger, nullable=False, default=0)
    sha256_hash = Column(String(64), nullable=False, index=True)
    ipfs_cid = Column(String(128), nullable=True, index=True)
    merkle_root = Column(String(64), nullable=True)
    merkle_batch_id = Column(String(64), nullable=True)
    blockchain_tx_hash = Column(String(128), nullable=True, index=True)
    blockchain_confirmed = Column(Integer, nullable=False, default=0)
    status = Column(String(32), nullable=False, default="registered", index=True)  # processing, registered, local_test, failed
    is_synthetic = Column(Integer, nullable=False, default=0)
    registered_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    current_custodian_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    case = relationship("Case")
    registered_by_user = relationship("User", foreign_keys=[registered_by])
    current_custodian = relationship("User", foreign_keys=[current_custodian_id])
    metadata_record = relationship("EvidenceMetadata", back_populates="evidence", uselist=False, cascade="all, delete-orphan")
    storage_ref = relationship("EvidenceStorageRef", back_populates="evidence", uselist=False, cascade="all, delete-orphan")


class EvidenceMetadata(Base):
    __tablename__ = "evidence_metadata"

    id = Column(Integer, primary_key=True, index=True)
    evidence_id = Column(Integer, ForeignKey("evidence.id", ondelete="CASCADE"), unique=True, nullable=False)
    collection_time = Column(String(64), nullable=True)
    collection_location = Column(String(200), nullable=True)
    source_device = Column(String(200), nullable=True)
    collector_name = Column(String(120), nullable=True)
    mime_type = Column(String(120), nullable=True)
    additional_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    evidence = relationship("Evidence", back_populates="metadata_record")


class EvidenceStorageRef(Base):
    __tablename__ = "evidence_storage_refs"

    id = Column(Integer, primary_key=True, index=True)
    evidence_id = Column(Integer, ForeignKey("evidence.id", ondelete="CASCADE"), unique=True, nullable=False)
    encryption_algorithm = Column(String(32), nullable=False, default="AES-256-GCM")
    nonce_b64 = Column(String(64), nullable=False)
    wrapped_dek_b64 = Column(Text, nullable=False)  # DEK encrypted with master key (KEK)
    key_version = Column(String(32), nullable=False, default="v1")
    ciphertext_sha256 = Column(String(64), nullable=False)
    ciphertext_size = Column(BigInteger, nullable=False)
    local_encrypted_path = Column(String(500), nullable=False)
    ipfs_cid = Column(String(128), nullable=True)
    ipfs_pinned = Column(Integer, nullable=False, default=0)
    storage_mode = Column(String(32), nullable=False, default="local_ipfs_store")  # kubo_ipfs | local_ipfs_store
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    evidence = relationship("Evidence", back_populates="storage_ref")

