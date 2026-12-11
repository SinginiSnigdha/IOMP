from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, Field


class TransferCreateRequest(BaseModel):
    evidence_id: int
    to_user_id: int
    reason: str = Field(..., min_length=3, max_length=500)


class TransferAuthorizeRequest(BaseModel):
    approved: bool
    remarks: str = Field(default="")


class TransferRespondRequest(BaseModel):
    accept: bool
    remarks: str = Field(default="")

