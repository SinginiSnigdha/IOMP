from __future__ import annotations

from typing import List, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=2, description="Email, user_code, or employee_id")
    password: str = Field(..., min_length=1)
    remember_me: bool = False
    wallet_address: Optional[str] = None


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    phone_number: str = Field(..., min_length=6, max_length=32)
    department: str = Field(..., min_length=2, max_length=120)
    employee_id: str = Field(..., min_length=2, max_length=64)
    requested_role: str = Field(..., description="Evidence Officer, Authorized Custodian, or Court Officer")
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)
    wallet_address: Optional[str] = None
    supporting_doc_name: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)


class WalletUpdateRequest(BaseModel):
    wallet_address: str = Field(..., min_length=10, max_length=64)


class UserOut(BaseModel):
    id: int
    user_code: str
    full_name: str
    email: str
    phone_number: Optional[str] = None
    department: Optional[str] = None
    employee_id: Optional[str] = None
    role_name: str
    status: str
    is_active: bool
    wallet_address: Optional[str] = None
    permissions: List[str] = []

    class Config:
        from_attributes = True


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut

