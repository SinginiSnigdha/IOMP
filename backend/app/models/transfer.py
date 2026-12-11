from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TransferRequest(Base):
    __tablename__ = "transfer_requests"

    id = Column(Integer, primary_key=True, index=True)
    transfer_code = Column(String(32), unique=True, nullable=False, index=True)  # e.g., T003, TR-001
    evidence_id = Column(Integer, ForeignKey("evidence.id", ondelete="CASCADE"), nullable=False, index=True)
    from_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    to_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    reason = Column(Text, nullable=False)
    # pending_admin -> authorized -> accepted | rejected_admin | rejected_recipient
    status = Column(String(32), nullable=False, default="pending_admin", index=True)
    onchain_transfer_id = Column(Integer, nullable=True)
    request_tx_hash = Column(String(128), nullable=True)
    authorize_tx_hash = Column(String(128), nullable=True)
    accept_tx_hash = Column(String(128), nullable=True)
    approved_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    admin_remarks = Column(Text, nullable=True)
    recipient_remarks = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    authorized_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    evidence = relationship("Evidence")
    from_user = relationship("User", foreign_keys=[from_user_id])
    to_user = relationship("User", foreign_keys=[to_user_id])
    approved_by = relationship("User", foreign_keys=[approved_by_id])


class TransferApproval(Base):
    __tablename__ = "transfer_approvals"

    id = Column(Integer, primary_key=True, index=True)
    transfer_id = Column(Integer, ForeignKey("transfer_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    approver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    approver_role = Column(String(64), nullable=False)
    decision = Column(String(32), nullable=False)  # authorized, rejected, accepted, rejected_recipient
    remarks = Column(Text, nullable=True)
    tx_hash = Column(String(128), nullable=True)
    decided_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

