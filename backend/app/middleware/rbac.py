from __future__ import annotations

from typing import Callable
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.authentication import get_current_user
from app.models.case import CaseAssignment
from app.models.user import User
from app.security.permissions import ROLE_ADMINISTRATOR, has_permission
from app.services.audit_service import log_audit_event


def require_roles(*allowed_roles: str) -> Callable:
    def _dependency(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> User:
        if user.role_name not in allowed_roles:
            log_audit_event(
                db=db,
                actor=user,
                action="UNAUTHORIZED_ROLE_ACCESS",
                resource_type="endpoint",
                resource_id=str(request.url.path),
                status="denied",
                ip_address=request.client.host if request.client else None,
                details=f"Role '{user.role_name}' attempted to access endpoint requiring {allowed_roles}",
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required role: {', '.join(allowed_roles)}.",
            )
        return user

    return _dependency


def require_permission(permission: str) -> Callable:
    def _dependency(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> User:
        if not has_permission(user.role_name, permission):
            log_audit_event(
                db=db,
                actor=user,
                action="UNAUTHORIZED_PERMISSION_ACCESS",
                resource_type="permission",
                resource_id=permission,
                status="denied",
                ip_address=request.client.host if request.client else None,
                details=f"Role '{user.role_name}' denied permission '{permission}' on {request.url.path}",
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission '{permission}' is not granted to role '{user.role_name}'.",
            )
        return user

    return _dependency


def user_has_case_access(db: Session, user: User, case_id: int) -> bool:
    if user.role_name == ROLE_ADMINISTRATOR:
        return True
    assigned = (
        db.query(CaseAssignment)
        .filter(CaseAssignment.case_id == case_id, CaseAssignment.user_id == user.id)
        .first()
    )
    return assigned is not None


def assert_case_access(db: Session, user: User, case_id: int, request: Request | None = None) -> None:
    if not user_has_case_access(db, user, case_id):
        log_audit_event(
            db=db,
            actor=user,
            action="UNAUTHORIZED_CASE_ACCESS",
            resource_type="case",
            resource_id=str(case_id),
            status="denied",
            ip_address=request.client.host if request and request.client else None,
            details=f"User {user.user_code} ({user.role_name}) attempted unauthorized access to case_id={case_id}",
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this investigation case.",
        )

