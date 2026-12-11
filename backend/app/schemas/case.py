from __future__ import annotations

from typing import List, Optional
from pydantic import BaseModel, Field


class CaseCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(default="")
    category: str = Field(default="Cyber Incident")
    department: str = Field(default="Cyber Forensics Unit")
    priority: str = Field(default="medium")
    assigned_user_ids: List[int] = Field(default_factory=list)


class CaseUpdateRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None


class CaseAssignRequest(BaseModel):
    user_ids: List[int]

