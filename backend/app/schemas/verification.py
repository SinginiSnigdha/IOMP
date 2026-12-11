from __future__ import annotations

from typing import Optional
from pydantic import BaseModel


class VerificationExecuteRequest(BaseModel):
    notes: Optional[str] = None


class ReportGenerateRequest(BaseModel):
    report_type: str
    case_id: Optional[int] = None
    evidence_id: Optional[int] = None
    title: Optional[str] = None

