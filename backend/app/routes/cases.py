from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.authentication import get_current_user
from app.middleware.rbac import assert_case_access, require_roles
from app.models.case import Case, CaseAssignment
from app.models.evidence import Evidence
from app.models.user import User
from app.schemas.case import CaseAssignRequest, CaseCreateRequest, CaseUpdateRequest
from app.security.permissions import ROLE_ADMINISTRATOR, ROLE_AUTHORIZED_CUSTODIAN
from app.services.audit_service import log_audit_event
from app.services.notification_service import notify_users

router = APIRouter(prefix="/cases", tags=["Cases"])


def _next_case_code(db: Session) -> str:
    codes = [r[0] for r in db.query(Case.case_code).all()]
    max_num = 0
    for c in codes:
        digits = "".join(ch for ch in c if ch.isdigit())
        if digits:
            max_num = max(max_num, int(digits))
    return f"C{max_num + 1:03d}"


def _serialize_case(db: Session, case: Case) -> dict:
    assignments = []
    for a in case.assignments:
        if a.user:
            assignments.append(
                {
                    "user_id": a.user.id,
                    "user_code": a.user.user_code,
                    "full_name": a.user.full_name,
                    "email": a.user.email,
                    "role_name": a.user.role_name,
                }
            )
    ev_count = db.query(Evidence).filter(Evidence.case_id == case.id).count()
    return {
        "id": case.id,
        "case_code": case.case_code,
        "title": case.title,
        "description": case.description,
        "category": case.category,
        "department": case.department,
        "priority": case.priority,
        "status": case.status,
        "is_synthetic": bool(case.is_synthetic),
        "evidence_count": ev_count,
        "assignments": assignments,
        "created_at": case.created_at.isoformat(),
        "updated_at": case.updated_at.isoformat(),
    }


@router.get("")
def list_cases(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    q: Optional[str] = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Case)
    if user.role_name != ROLE_ADMINISTRATOR:
        assigned_case_ids = [
            row[0] for row in db.query(CaseAssignment.case_id).filter(CaseAssignment.user_id == user.id).all()
        ]
        if not assigned_case_ids:
            return {"items": []}
        query = query.filter(Case.id.in_(assigned_case_ids))

    if status_filter:
        query = query.filter(Case.status == status_filter)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter((Case.case_code.ilike(like)) | (Case.title.ilike(like)))

    cases = query.order_by(Case.created_at.desc()).all()
    return {"items": [_serialize_case(db, c) for c in cases]}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_case(
    payload: CaseCreateRequest,
    request: Request,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    case_code = _next_case_code(db)
    case = Case(
        case_code=case_code,
        title=payload.title.strip(),
        description=payload.description.strip(),
        category=payload.category.strip(),
        department=payload.department.strip(),
        priority=payload.priority.lower(),
        status="active",
        created_by=admin.id,
    )
    db.add(case)
    db.flush()

    assigned_ids = set(payload.assigned_user_ids)
    assigned_ids.add(admin.id)
    for uid in assigned_ids:
        u = db.query(User).filter(User.id == uid, User.status == "approved").first()
        if u:
            db.add(
                CaseAssignment(
                    case_id=case.id,
                    user_id=u.id,
                    assigned_role=u.role_name,
                    assigned_by=admin.id,
                )
            )

    notify_users(
        db,
        [uid for uid in assigned_ids if uid != admin.id],
        event_type="case_assigned",
        title=f"Assigned to Case {case_code}",
        message=f"You have been assigned to investigation case {case_code}: {case.title}.",
        severity="info",
        link_url=f"/cases/{case.id}",
    )
    log_audit_event(
        db=db,
        actor=admin,
        action="CASE_CREATED",
        resource_type="case",
        resource_id=case_code,
        status="success",
        ip_address=request.client.host if request.client else None,
        details=f"Title: {case.title}",
        commit=False,
    )
    db.commit()
    db.refresh(case)
    return _serialize_case(db, case)


@router.get("/assignable-users")
def list_assignable_users(
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    users = db.query(User).filter(User.status == "approved", User.is_active == True).order_by(User.full_name.asc()).all()
    return {
        "items": [
            {
                "id": u.id,
                "user_code": u.user_code,
                "full_name": u.full_name,
                "email": u.email,
                "role_name": u.role_name,
                "department": u.department,
            }
            for u in users
        ]
    }


@router.get("/{case_id}")
def get_case_details(
    case_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found.")
    assert_case_access(db, user, case.id, request)
    evidences = db.query(Evidence).filter(Evidence.case_id == case.id).order_by(Evidence.created_at.desc()).all()
    data = _serialize_case(db, case)
    data["evidence"] = [
        {
            "id": e.id,
            "evidence_code": e.evidence_code,
            "title": e.title,
            "original_filename": e.original_filename,
            "file_type": e.file_type,
            "sha256_hash": e.sha256_hash,
            "ipfs_cid": e.ipfs_cid,
            "blockchain_tx_hash": e.blockchain_tx_hash,
            "status": e.status,
            "current_custodian_name": e.current_custodian.full_name if e.current_custodian else None,
            "created_at": e.created_at.isoformat(),
        }
        for e in evidences
    ]
    return data


@router.patch("/{case_id}")
def update_case(
    case_id: int,
    payload: CaseUpdateRequest,
    request: Request,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found.")
    if payload.title is not None:
        case.title = payload.title.strip()
    if payload.description is not None:
        case.description = payload.description.strip()
    if payload.category is not None:
        case.category = payload.category.strip()
    if payload.priority is not None:
        case.priority = payload.priority.lower()
    if payload.status is not None:
        if payload.status not in ("active", "submitted", "closed"):
            raise HTTPException(status_code=400, detail="Case status must be active, submitted, or closed.")
        case.status = payload.status

    log_audit_event(
        db=db,
        actor=admin,
        action="CASE_UPDATED",
        resource_type="case",
        resource_id=case.case_code,
        status="success",
        ip_address=request.client.host if request.client else None,
        details=f"Status={case.status}, Priority={case.priority}",
        commit=False,
    )
    db.commit()
    db.refresh(case)
    return _serialize_case(db, case)


@router.post("/{case_id}/assign")
def assign_case_users(
    case_id: int,
    payload: CaseAssignRequest,
    request: Request,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found.")

    existing_ids = {
        r[0] for r in db.query(CaseAssignment.user_id).filter(CaseAssignment.case_id == case.id).all()
    }
    target_ids = set(payload.user_ids)
    target_ids.add(admin.id)

    # Remove unassigned non-admins
    for uid in existing_ids - target_ids:
        db.query(CaseAssignment).filter(
            CaseAssignment.case_id == case.id,
            CaseAssignment.user_id == uid,
        ).delete()

    newly_added = []
    for uid in target_ids - existing_ids:
        u = db.query(User).filter(User.id == uid, User.status == "approved").first()
        if u:
            db.add(
                CaseAssignment(
                    case_id=case.id,
                    user_id=u.id,
                    assigned_role=u.role_name,
                    assigned_by=admin.id,
                )
            )
            newly_added.append(u.id)

    if newly_added:
        notify_users(
            db,
            newly_added,
            event_type="case_assigned",
            title=f"Assigned to Case {case.case_code}",
            message=f"Administrator assigned you to case {case.case_code}: {case.title}.",
            severity="info",
            link_url=f"/cases/{case.id}",
        )

    log_audit_event(
        db=db,
        actor=admin,
        action="CASE_PERSONNEL_ASSIGNED",
        resource_type="case",
        resource_id=case.case_code,
        status="success",
        ip_address=request.client.host if request.client else None,
        details=f"Assigned user IDs: {sorted(target_ids)}",
        commit=False,
    )
    db.commit()
    db.refresh(case)
    return _serialize_case(db, case)


@router.get("/{case_id}/custodians")
def list_case_custodians(
    case_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assert_case_access(db, user, case_id, request)
    assignments = (
        db.query(CaseAssignment)
        .join(User, CaseAssignment.user_id == User.id)
        .filter(
            CaseAssignment.case_id == case_id,
            User.role_name == ROLE_AUTHORIZED_CUSTODIAN,
            User.status == "approved",
            User.is_active == True,
        )
        .all()
    )
    return {
        "items": [
            {
                "id": a.user.id,
                "user_code": a.user.user_code,
                "full_name": a.user.full_name,
                "email": a.user.email,
                "wallet_address": a.user.wallet_address,
            }
            for a in assignments
        ]
    }

