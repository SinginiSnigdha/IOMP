from __future__ import annotations

from sqlalchemy.orm import Session

from app.config import settings
from app.models.role import Permission, Role, RolePermission
from app.models.user import User
from app.security.password_hashing import hash_password
from app.security.permissions import (
    PERMISSION_DESCRIPTIONS,
    ROLE_ADMINISTRATOR,
    ROLE_AUTHORIZED_CUSTODIAN,
    ROLE_COURT_OFFICER,
    ROLE_EVIDENCE_OFFICER,
    ROLE_PERMISSIONS,
)

ROLE_DESCRIPTIONS = {
    ROLE_ADMINISTRATOR: "System administration, registration approval, role assignment, case creation, transfer authorization, and audit monitoring.",
    ROLE_EVIDENCE_OFFICER: "Strictly read-only investigation monitoring of assigned cases, evidence metadata, and chain of custody.",
    ROLE_AUTHORIZED_CUSTODIAN: "Evidence acquisition, SHA-256/AES-256-GCM/IPFS/blockchain registration, and custody transfer execution.",
    ROLE_COURT_OFFICER: "Independent evidence integrity verification, Merkle proof validation, custody validation, and court report generation.",
}


def seed_roles_and_permissions(db: Session) -> None:
    perm_map = {}
    for code, desc in PERMISSION_DESCRIPTIONS.items():
        perm = db.query(Permission).filter(Permission.code == code).first()
        if not perm:
            perm = Permission(code=code, description=desc)
            db.add(perm)
            db.flush()
        perm_map[code] = perm

    for role_name, perm_codes in ROLE_PERMISSIONS.items():
        role = db.query(Role).filter(Role.name == role_name).first()
        if not role:
            role = Role(
                name=role_name,
                description=ROLE_DESCRIPTIONS.get(role_name, ""),
                is_read_only=1 if role_name == ROLE_EVIDENCE_OFFICER else 0,
            )
            db.add(role)
            db.flush()

        existing = {
            rp.permission_id
            for rp in db.query(RolePermission).filter(RolePermission.role_id == role.id).all()
        }
        for code in perm_codes:
            p = perm_map[code]
            if p.id not in existing:
                db.add(RolePermission(role_id=role.id, permission_id=p.id))

    db.commit()


def ensure_bootstrap_admin(db: Session) -> User:
    seed_roles_and_permissions(db)
    admin_role = db.query(Role).filter(Role.name == ROLE_ADMINISTRATOR).first()
    existing_admin = db.query(User).filter(User.role_name == ROLE_ADMINISTRATOR).first()
    if existing_admin:
        return existing_admin

    email = settings.BOOTSTRAP_ADMIN_EMAIL.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if user:
        user.role_id = admin_role.id if admin_role else None
        user.role_name = ROLE_ADMINISTRATOR
        user.status = "approved"
        user.is_active = True
        db.commit()
        db.refresh(user)
        return user

    user = User(
        user_code="U001",
        full_name=settings.BOOTSTRAP_ADMIN_NAME,
        email=email,
        phone_number="+91-9000000001",
        department="Forensic Administration",
        employee_id="EMP-ADMIN-001",
        password_hash=hash_password(settings.BOOTSTRAP_ADMIN_PASSWORD),
        role_id=admin_role.id if admin_role else None,
        role_name=ROLE_ADMINISTRATOR,
        status="approved",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user

