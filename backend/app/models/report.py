from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    report_code = Column(String(32), unique=True, nullable=False, index=True)  # e.g., REP-001
    report_type = Column(String(64), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    case_id = Column(Integer, ForeignKey("cases.id", ondelete="SET NULL"), nullable=True, index=True)
    evidence_id = Column(Integer, ForeignKey("evidence.id", ondelete="SET NULL"), nullable=True, index=True)
    generated_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    allowed_roles = Column(String(200), nullable=False, default="Administrator")
    file_path = Column(String(500), nullable=False)
    sha256_hash = Column(String(64), nullable=False)
    summary_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

