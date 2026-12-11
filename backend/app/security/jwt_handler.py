from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict

import jwt

from app.config import settings


def create_access_token(
    user_id: int,
    user_code: str,
    email: str,
    role_name: str,
    remember_me: bool = False,
) -> tuple[str, int]:
    now = datetime.now(timezone.utc)
    minutes = (
        settings.JWT_REMEMBER_ME_EXPIRE_MINUTES
        if remember_me
        else settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES
    )
    expires_at = now + timedelta(minutes=minutes)
    payload: Dict[str, Any] = {
        "sub": str(user_id),
        "user_code": user_code,
        "email": email,
        "role": role_name,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
        "jti": str(uuid.uuid4()),
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, minutes * 60


def decode_access_token(token: str) -> Dict[str, Any]:
    return jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])

