from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, Field


class RegistrationReviewRequest(BaseModel):
    approved: bool
    assigned_role: Optional[str] = None
    review_notes: str = Field(default="")


class RoleUpdateRequest(BaseModel):
    role_name: str


class UserStatusUpdateRequest(BaseModel):
    status: str = Field(..., description="approved or suspended")
    is_active: bool = True
    reason: Optional[str] = None

