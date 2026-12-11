from __future__ import annotations

from typing import Optional
from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog, SecurityAlert
from app.models.user import User


def log_audit_event(
    db: Session,
    actor: Optional[User],
    action: str,
    resource_type: str,
    resource_id: Optional[str] = None,
    status: str = "success",
    ip_address: Optional[str] = None,
    details: Optional[str] = None,
    commit: bool = True,
) -> AuditLog:
    entry = AuditLog(
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else None,
        actor_role=actor.role_name if actor else None,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        status=status,
        ip_address=ip_address,
        details=details,
    )
    db.add(entry)
    if commit:
        db.commit()
        db.refresh(entry)
    return entry


def create_security_alert(
    db: Session,
    alert_type: str,
    title: str,
    description: str,
    severity: str = "high",
    related_user_id: Optional[int] = None,
    related_evidence_id: Optional[int] = None,
    commit: bool = True,
) -> SecurityAlert:
    alert = SecurityAlert(
        alert_type=alert_type,
        severity=severity,
        title=title,
        description=description,
        related_user_id=related_user_id,
        related_evidence_id=related_evidence_id,
    )
    db.add(alert)
    if commit:
        db.commit()
        db.refresh(alert)
    return alert

