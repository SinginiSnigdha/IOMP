from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.rbac import require_roles
from app.models.audit_log import AuditLog, LoginAttempt, SecurityAlert
from app.models.role import Role
from app.models.user import RegistrationRequest, User
from app.schemas.user import RegistrationReviewRequest, RoleUpdateRequest, UserStatusUpdateRequest
from app.security.permissions import ROLE_ADMINISTRATOR, VALID_ROLES, get_permissions_for_role
from app.services.audit_service import log_audit_event
from app.services.blockchain_service import blockchain_service
from app.services.ipfs_service import ipfs_service
from app.services.notification_service import notify_user

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get("/registrations")
def list_registrations(
    status: Optional[str] = Query(default=None),
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    q = db.query(RegistrationRequest).order_by(RegistrationRequest.created_at.desc())
    if status:
        q = q.filter(RegistrationRequest.status == status)
    reqs = q.all()
    results = []
    for r in reqs:
        u = r.user
        results.append(
            {
                "id": r.id,
                "request_code": r.request_code,
                "user_id": r.user_id,
                "user_code": u.user_code if u else None,
                "full_name": u.full_name if u else None,
                "email": u.email if u else None,
                "phone_number": u.phone_number if u else None,
                "department": u.department if u else None,
                "employee_id": u.employee_id if u else None,
                "requested_role": r.requested_role,
                "assigned_role": r.assigned_role,
                "supporting_doc_name": r.supporting_doc_name,
                "wallet_address": r.wallet_address or (u.wallet_address if u else None),
                "status": r.status,
                "review_notes": r.review_notes,
                "created_at": r.created_at.isoformat(),
                "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            }
        )
    return {"items": results}


@router.post("/registrations/{request_id}/review")
def review_registration(
    request_id: int,
    payload: RegistrationReviewRequest,
    request: Request,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    reg = db.query(RegistrationRequest).filter(RegistrationRequest.id == request_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration request not found.")
    if reg.status != "pending":
        raise HTTPException(status_code=400, detail=f"Registration request already {reg.status}.")

    user = db.query(User).filter(User.id == reg.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Associated user not found.")

    now = datetime.now(timezone.utc)
    reg.reviewed_by = admin.id
    reg.reviewed_at = now
    reg.review_notes = payload.review_notes

    if payload.approved:
        assigned_role = payload.assigned_role or reg.requested_role
        if assigned_role not in VALID_ROLES:
            raise HTTPException(status_code=400, detail=f"Invalid role '{assigned_role}'.")
        role_obj = db.query(Role).filter(Role.name == assigned_role).first()
        reg.status = "approved"
        reg.assigned_role = assigned_role
        user.status = "approved"
        user.is_active = True
        user.role_name = assigned_role
        user.role_id = role_obj.id if role_obj else None

        # Best-effort on-chain role grant if wallet provided and node online
        onchain_msg = None
        if user.wallet_address:
            try:
                bc_res = blockchain_service.grant_role_onchain(assigned_role, user.wallet_address)
                onchain_msg = bc_res.get("tx_hash") or bc_res.get("status")
            except Exception as exc:
                onchain_msg = f"deferred ({exc})"

        notify_user(
            db,
            user.id,
            event_type="registration_approved",
            title="Registration Approved",
            message=f"Your Forensic Ledger account has been approved with role: {assigned_role}.",
            severity="success",
        )
        log_audit_event(
            db=db,
            actor=admin,
            action="REGISTRATION_APPROVED",
            resource_type="registration",
            resource_id=reg.request_code,
            status="success",
            ip_address=request.client.host if request.client else None,
            details=f"Approved {user.user_code} as {assigned_role}. On-chain: {onchain_msg}",
            commit=False,
        )
    else:
        reg.status = "rejected"
        user.status = "rejected"
        user.is_active = False
        notify_user(
            db,
            user.id,
            event_type="registration_rejected",
            title="Registration Rejected",
            message=f"Your registration request was rejected: {payload.review_notes or 'No remarks provided.'}",
            severity="error",
        )
        log_audit_event(
            db=db,
            actor=admin,
            action="REGISTRATION_REJECTED",
            resource_type="registration",
            resource_id=reg.request_code,
            status="success",
            ip_address=request.client.host if request.client else None,
            details=f"Rejected {user.user_code}: {payload.review_notes}",
            commit=False,
        )

    db.commit()
    return {"message": f"Registration {reg.status}.", "request_code": reg.request_code, "status": reg.status}


@router.get("/users")
def list_users(
    role: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    q = db.query(User).order_by(User.id.asc())
    if role:
        q = q.filter(User.role_name == role)
    if status:
        q = q.filter(User.status == status)
    users = q.all()
    return {
        "items": [
            {
                "id": u.id,
                "user_code": u.user_code,
                "full_name": u.full_name,
                "email": u.email,
                "phone_number": u.phone_number,
                "department": u.department,
                "employee_id": u.employee_id,
                "role_name": u.role_name,
                "status": u.status,
                "is_active": u.is_active,
                "wallet_address": u.wallet_address,
                "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
                "created_at": u.created_at.isoformat(),
            }
            for u in users
        ]
    }


@router.patch("/users/{user_id}/role")
def assign_user_role(
    user_id: int,
    payload: RoleUpdateRequest,
    request: Request,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    if payload.role_name not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role '{payload.role_name}'.")
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target.id == admin.id and payload.role_name != ROLE_ADMINISTRATOR:
        raise HTTPException(status_code=400, detail="Administrator cannot remove their own Administrator role.")

    old_role = target.role_name
    role_obj = db.query(Role).filter(Role.name == payload.role_name).first()
    target.role_name = payload.role_name
    target.role_id = role_obj.id if role_obj else None

    if target.wallet_address:
        try:
            blockchain_service.grant_role_onchain(payload.role_name, target.wallet_address)
        except Exception:
            pass

    notify_user(
        db,
        target.id,
        event_type="role_assigned",
        title="Role Updated",
        message=f"Your Forensic Ledger role was updated from {old_role} to {payload.role_name}.",
        severity="info",
    )
    log_audit_event(
        db=db,
        actor=admin,
        action="ROLE_ASSIGNED",
        resource_type="user",
        resource_id=target.user_code,
        status="success",
        ip_address=request.client.host if request.client else None,
        details=f"Role changed: {old_role} -> {payload.role_name}",
        commit=False,
    )
    db.commit()
    return {"message": f"Role updated to {payload.role_name}.", "user_code": target.user_code, "role_name": target.role_name}


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    payload: UserStatusUpdateRequest,
    request: Request,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target.id == admin.id and payload.status == "suspended":
        raise HTTPException(status_code=400, detail="Cannot suspend your own active Administrator account.")
    if payload.status not in ("approved", "suspended"):
        raise HTTPException(status_code=400, detail="Status must be 'approved' or 'suspended'.")

    target.status = payload.status
    target.is_active = payload.is_active if payload.status == "approved" else False
    log_audit_event(
        db=db,
        actor=admin,
        action="USER_STATUS_UPDATED",
        resource_type="user",
        resource_id=target.user_code,
        status="success",
        ip_address=request.client.host if request.client else None,
        details=f"Status={payload.status}, active={target.is_active}. {payload.reason or ''}",
        commit=False,
    )
    db.commit()
    return {"message": f"User status updated to {target.status}.", "user_code": target.user_code}


@router.get("/roles")
def get_roles_matrix(admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)), db: Session = Depends(get_db)):
    roles = db.query(Role).all()
    items = []
    for r in roles:
        items.append(
            {
                "id": r.id,
                "name": r.name,
                "description": r.description,
                "is_read_only": bool(r.is_read_only),
                "user_count": db.query(User).filter(User.role_name == r.name, User.status == "approved").count(),
                "permissions": get_permissions_for_role(r.name),
            }
        )
    return {"items": items}


@router.get("/audit-logs")
def get_audit_logs(
    action: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    limit: int = Query(default=100, le=500),
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    q = db.query(AuditLog).order_by(AuditLog.created_at.desc())
    if action:
        q = q.filter(AuditLog.action.ilike(f"%{action}%"))
    if status_filter:
        q = q.filter(AuditLog.status == status_filter)
    logs = q.limit(limit).all()
    return {
        "items": [
            {
                "id": log.id,
                "actor_email": log.actor_email,
                "actor_role": log.actor_role,
                "action": log.action,
                "resource_type": log.resource_type,
                "resource_id": log.resource_id,
                "status": log.status,
                "ip_address": log.ip_address,
                "details": log.details,
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ]
    }


@router.get("/security-alerts")
def get_security_alerts(admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)), db: Session = Depends(get_db)):
    alerts = db.query(SecurityAlert).order_by(SecurityAlert.created_at.desc()).limit(50).all()
    failed_logins = (
        db.query(LoginAttempt)
        .filter(LoginAttempt.success == False)
        .order_by(LoginAttempt.attempted_at.desc())
        .limit(25)
        .all()
    )
    return {
        "alerts": [
            {
                "id": a.id,
                "alert_type": a.alert_type,
                "severity": a.severity,
                "title": a.title,
                "description": a.description,
                "resolved": a.resolved,
                "created_at": a.created_at.isoformat(),
            }
            for a in alerts
        ],
        "failed_logins": [
            {
                "id": f.id,
                "identifier": f.identifier,
                "ip_address": f.ip_address,
                "reason": f.reason,
                "attempted_at": f.attempted_at.isoformat(),
            }
            for f in failed_logins
        ],
    }


@router.patch("/security-alerts/{alert_id}/resolve")
def resolve_security_alert(
    alert_id: int,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    alert = db.query(SecurityAlert).filter(SecurityAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Security alert not found.")
    alert.resolved = True
    log_audit_event(
        db=db,
        actor=admin,
        action="SECURITY_ALERT_RESOLVED",
        resource_type="security_alert",
        resource_id=str(alert.id),
        details=alert.title,
        commit=False,
    )
    db.commit()
    return {"message": "Security alert resolved."}


@router.get("/system-health")
def get_system_health(admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)), db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    return {
        "api": {"status": "online", "service": "Forensic Ledger FastAPI"},
        "database": {"status": "online" if db_ok else "error", "engine": str(db.bind.url.drivername) if db.bind else "unknown"},
        "blockchain": blockchain_service.check_health(),
        "ipfs": ipfs_service.check_health(),
    }

