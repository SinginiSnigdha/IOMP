from __future__ import annotations

from typing import Iterable, Optional
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.user import User
from app.security.permissions import ROLE_ADMINISTRATOR


def notify_user(
    db: Session,
    user_id: int,
    event_type: str,
    title: str,
    message: str,
    severity: str = "info",
    link_url: Optional[str] = None,
    commit: bool = False,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        event_type=event_type,
        title=title,
        message=message,
        severity=severity,
        link_url=link_url,
    )
    db.add(notif)
    if commit:
        db.commit()
        db.refresh(notif)
    return notif


def notify_admins(
    db: Session,
    event_type: str,
    title: str,
    message: str,
    severity: str = "info",
    link_url: Optional[str] = None,
    commit: bool = False,
) -> None:
    admins = (
        db.query(User)
        .filter(User.role_name == ROLE_ADMINISTRATOR, User.status == "approved", User.is_active == True)
        .all()
    )
    for admin in admins:
        notify_user(db, admin.id, event_type, title, message, severity, link_url, commit=False)
    if commit:
        db.commit()


def notify_users(
    db: Session,
    user_ids: Iterable[int],
    event_type: str,
    title: str,
    message: str,
    severity: str = "info",
    link_url: Optional[str] = None,
    commit: bool = False,
) -> None:
    for uid in set(user_ids):
        notify_user(db, uid, event_type, title, message, severity, link_url, commit=False)
    if commit:
        db.commit()

