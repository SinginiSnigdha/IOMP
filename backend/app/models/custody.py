from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CustodyEvent(Base):
    """Append-only chain of custody event record."""
    __tablename__ = "custody_events"

    id = Column(Integer, primary_key=True, index=True)
    event_code = Column(String(64), unique=True, nullable=False, index=True)
    evidence_id = Column(Integer, ForeignKey("evidence.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type = Column(String(64), nullable=False, index=True)
    previous_custodian_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    new_custodian_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    actor_role = Column(String(64), nullable=False)
    remarks = Column(Text, nullable=False, default="")
    authorization_status = Column(String(32), nullable=False, default="confirmed")
    is_blockchain_event = Column(Integer, nullable=False, default=0)
    blockchain_tx_hash = Column(String(128), nullable=True)
    blockchain_status = Column(String(32), nullable=False, default="off_chain")  # confirmed | pending | off_chain | simulated
    event_timestamp = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    evidence = relationship("Evidence")
    previous_custodian = relationship("User", foreign_keys=[previous_custodian_id])
    new_custodian = relationship("User", foreign_keys=[new_custodian_id])
    actor = relationship("User", foreign_keys=[actor_id])

