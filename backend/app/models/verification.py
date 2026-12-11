from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class MerkleBatch(Base):
    __tablename__ = "merkle_batches"

    id = Column(Integer, primary_key=True, index=True)
    batch_code = Column(String(64), unique=True, nullable=False, index=True)
    case_id = Column(Integer, ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True)
    merkle_root = Column(String(64), nullable=False)
    leaf_count = Column(Integer, nullable=False)
    leaves_json = Column(Text, nullable=False)  # ordered list of {evidence_code, sha256, ipfs_cid, leaf_hash}
    blockchain_tx_hash = Column(String(128), nullable=True)
    blockchain_confirmed = Column(Boolean, nullable=False, default=False)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class VerificationRecord(Base):
    __tablename__ = "verification_records"

    id = Column(Integer, primary_key=True, index=True)
    verification_code = Column(String(32), unique=True, nullable=False, index=True)  # e.g., V002
    evidence_id = Column(Integer, ForeignKey("evidence.id", ondelete="CASCADE"), nullable=False, index=True)
    officer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    registered_sha256 = Column(String(64), nullable=False)
    computed_sha256 = Column(String(64), nullable=True)
    hash_match = Column(Boolean, nullable=False, default=False)
    blockchain_verified = Column(Boolean, nullable=False, default=False)
    custody_valid = Column(Boolean, nullable=False, default=False)
    merkle_valid = Column(Boolean, nullable=False, default=False)
    ipfs_available = Column(Boolean, nullable=False, default=False)
    # Integrity Verified | Hash Mismatch | Custody Validation Failed | Blockchain Record Unavailable | Evidence Unavailable | Verification Incomplete
    outcome = Column(String(64), nullable=False, index=True)
    summary_badge = Column(String(32), nullable=False, default="INCONCLUSIVE")  # VALID | TAMPERED | INCONCLUSIVE
    notes = Column(Text, nullable=True)
    blockchain_tx_hash = Column(String(128), nullable=True)
    merkle_proof_json = Column(Text, nullable=True)
    is_synthetic = Column(Integer, nullable=False, default=0)
    verified_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    evidence = relationship("Evidence")
    officer = relationship("User", foreign_keys=[officer_id])

