from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.authentication import get_current_user
from app.middleware.rate_limiter import login_rate_limiter
from app.models.audit_log import LoginAttempt
from app.models.user import PasswordResetToken, RegistrationRequest, User
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    LoginResponse,
    RegisterRequest,
    ResetPasswordRequest,
    UserOut,
    WalletUpdateRequest,
)
from app.security.jwt_handler import create_access_token
from app.security.password_hashing import hash_password, verify_password
from app.security.permissions import REQUESTABLE_ROLES, get_permissions_for_role
from app.services.audit_service import create_security_alert, log_audit_event
from app.services.notification_service import notify_admins

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _user_to_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        user_code=user.user_code,
        full_name=user.full_name,
        email=user.email,
        phone_number=user.phone_number,
        department=user.department,
        employee_id=user.employee_id,
        role_name=user.role_name,
        status=user.status,
        is_active=user.is_active,
        wallet_address=user.wallet_address,
        permissions=get_permissions_for_role(user.role_name),
    )


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    ident = payload.identifier.strip().lower()
    rate_key = f"{ip}:{ident}"

    allowed, retry_after = login_rate_limiter.check_and_record(rate_key)
    if not allowed:
        create_security_alert(
            db,
            alert_type="RATE_LIMIT_EXCEEDED",
            title="Repeated Failed Login Attempts",
            description=f"Rate limit exceeded for identifier '{ident}' from IP {ip}.",
            severity="high",
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed login attempts. Try again in {retry_after} seconds.",
        )

    user = (
        db.query(User)
        .filter(
            or_(
                func.lower(User.email) == ident,
                func.lower(User.user_code) == ident,
                func.lower(User.employee_id) == ident,
            )
        )
        .first()
    )

    if not user or not verify_password(payload.password, user.password_hash):
        db.add(LoginAttempt(identifier=ident, ip_address=ip, success=False, reason="invalid_credentials"))
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/username or password.",
        )

    if user.status == "pending":
        db.add(LoginAttempt(identifier=ident, ip_address=ip, success=False, reason="pending_approval"))
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ACCOUNT_PENDING: Your registration is pending Administrator approval.",
        )
    if user.status == "rejected":
        db.add(LoginAttempt(identifier=ident, ip_address=ip, success=False, reason="rejected"))
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ACCOUNT_REJECTED: Your registration request was rejected by the Administrator.",
        )
    if user.status == "suspended" or not user.is_active:
        db.add(LoginAttempt(identifier=ident, ip_address=ip, success=False, reason="suspended"))
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ACCOUNT_SUSPENDED: Your account has been suspended. Contact the Administrator.",
        )

    login_rate_limiter.reset(rate_key)
    user.last_login_at = datetime.now(timezone.utc)
    if payload.wallet_address and not user.wallet_address:
        user.wallet_address = payload.wallet_address.strip()

    db.add(LoginAttempt(identifier=ident, ip_address=ip, success=True, reason="authenticated"))
    log_audit_event(
        db=db,
        actor=user,
        action="USER_LOGIN",
        resource_type="session",
        resource_id=user.user_code,
        status="success",
        ip_address=ip,
        details=f"Authenticated as {user.role_name}",
        commit=False,
    )
    db.commit()
    db.refresh(user)

    token, expires_in = create_access_token(
        user_id=user.id,
        user_code=user.user_code,
        email=user.email,
        role_name=user.role_name,
        remember_me=payload.remember_me,
    )
    return LoginResponse(access_token=token, expires_in=expires_in, user=_user_to_out(user))


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    if payload.password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    if payload.requested_role not in REQUESTABLE_ROLES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid requested role. Allowed roles for self-registration: {', '.join(REQUESTABLE_ROLES)}. Administrator role cannot be self-requested.",
        )

    email = payload.email.strip().lower()
    if db.query(User).filter(func.lower(User.email) == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    if db.query(User).filter(func.lower(User.employee_id) == payload.employee_id.strip().lower()).first():
        raise HTTPException(status_code=409, detail="An account with this official Employee/Officer ID already exists.")

    existing_codes = [r[0] for r in db.query(User.user_code).all()]
    max_num = 0
    for c in existing_codes:
        digits = "".join(ch for ch in c if ch.isdigit())
        if digits:
            max_num = max(max_num, int(digits))
    user_code = f"U{max_num + 1:03d}"

    req_count = db.query(RegistrationRequest).count()
    req_code = f"REG-{req_count + 1:03d}"

    user = User(
        user_code=user_code,
        full_name=payload.full_name.strip(),
        email=email,
        phone_number=payload.phone_number.strip(),
        department=payload.department.strip(),
        employee_id=payload.employee_id.strip(),
        password_hash=hash_password(payload.password),
        role_id=None,
        role_name="Pending",  # Requested role is NOT granted until Admin approval
        status="pending",
        is_active=True,
        wallet_address=payload.wallet_address.strip() if payload.wallet_address else None,
    )
    db.add(user)
    db.flush()

    reg = RegistrationRequest(
        request_code=req_code,
        user_id=user.id,
        requested_role=payload.requested_role,
        supporting_doc_name=payload.supporting_doc_name,
        wallet_address=payload.wallet_address.strip() if payload.wallet_address else None,
        status="pending",
    )
    db.add(reg)

    notify_admins(
        db,
        event_type="new_registration_request",
        title=f"New Registration Request: {req_code}",
        message=f"{user.full_name} ({user.department}) requested role '{payload.requested_role}'.",
        severity="info",
        link_url="/admin/registrations",
    )
    log_audit_event(
        db=db,
        actor=user,
        action="REGISTRATION_SUBMITTED",
        resource_type="registration",
        resource_id=req_code,
        status="success",
        ip_address=request.client.host if request.client else None,
        details=f"Requested role: {payload.requested_role}",
        commit=False,
    )
    db.commit()

    return {
        "message": "Registration submitted successfully. Your account is Pending Approval by an Administrator.",
        "request_code": req_code,
        "user_code": user_code,
        "status": "pending",
    }


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if user:
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=token_hash,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
                used=False,
            )
        )
        log_audit_event(
            db=db,
            actor=user,
            action="PASSWORD_RESET_REQUESTED",
            resource_type="user",
            resource_id=user.user_code,
            status="success",
            ip_address=request.client.host if request.client else None,
            details="Password reset token generated",
            commit=False,
        )
        db.commit()
    return {
        "message": "If an account with that email exists, password reset instructions have been issued. Contact an Administrator if you need immediate identity verification."
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    rec = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == token_hash, PasswordResetToken.used == False)
        .first()
    )
    if not rec or rec.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Invalid or expired password reset token.")
    user = db.query(User).filter(User.id == rec.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    user.password_hash = hash_password(payload.new_password)
    rec.used = True
    db.commit()
    return {"message": "Password updated successfully."}


@router.get("/me", response_model=UserOut)
def get_me(user: User = Depends(get_current_user)):
    return _user_to_out(user)


@router.put("/me/wallet", response_model=UserOut)
def update_my_wallet(payload: WalletUpdateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.wallet_address = payload.wallet_address.strip()
    log_audit_event(
        db=db,
        actor=user,
        action="WALLET_CONNECTED",
        resource_type="user",
        resource_id=user.user_code,
        status="success",
        details=f"Wallet set to {user.wallet_address}",
        commit=False,
    )
    db.commit()
    db.refresh(user)
    return _user_to_out(user)


@router.post("/logout")
def logout(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    log_audit_event(
        db=db,
        actor=user,
        action="USER_LOGOUT",
        resource_type="session",
        resource_id=user.user_code,
        status="success",
        ip_address=request.client.host if request.client else None,
        details="User signed out",
    )
    return {"message": "Signed out successfully."}

