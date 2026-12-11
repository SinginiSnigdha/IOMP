from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.authentication import get_current_user
from app.middleware.rbac import assert_case_access, require_permission, require_roles
from app.models.case import CaseAssignment
from app.models.evidence import Evidence
from app.models.transfer import TransferRequest
from app.models.user import User
from app.schemas.custody import TransferAuthorizeRequest, TransferCreateRequest, TransferRespondRequest
from app.security.permissions import ROLE_ADMINISTRATOR, ROLE_AUTHORIZED_CUSTODIAN
from app.services.custody_service import (
    authorize_custody_transfer,
    request_custody_transfer,
    respond_to_incoming_transfer,
)

router = APIRouter(prefix="/transfers", tags=["Custody Transfers"])


def _serialize_transfer(tr: TransferRequest) -> dict:
    ev = tr.evidence
    return {
        "id": tr.id,
        "transfer_code": tr.transfer_code,
        "evidence_id": tr.evidence_id,
        "evidence_code": ev.evidence_code if ev else None,
        "evidence_title": ev.title if ev else None,
        "case_id": ev.case_id if ev else None,
        "case_code": ev.case.case_code if ev and ev.case else None,
        "from_user_id": tr.from_user_id,
        "from_user_name": tr.from_user.full_name if tr.from_user else None,
        "from_user_code": tr.from_user.user_code if tr.from_user else None,
        "to_user_id": tr.to_user_id,
        "to_user_name": tr.to_user.full_name if tr.to_user else None,
        "to_user_code": tr.to_user.user_code if tr.to_user else None,
        "approved_by_name": tr.approved_by.full_name if tr.approved_by else None,
        "reason": tr.reason,
        "status": tr.status,
        "onchain_transfer_id": tr.onchain_transfer_id,
        "request_tx_hash": tr.request_tx_hash,
        "authorize_tx_hash": tr.authorize_tx_hash,
        "accept_tx_hash": tr.accept_tx_hash,
        "admin_remarks": tr.admin_remarks,
        "recipient_remarks": tr.recipient_remarks,
        "created_at": tr.created_at.isoformat(),
        "authorized_at": tr.authorized_at.isoformat() if tr.authorized_at else None,
        "completed_at": tr.completed_at.isoformat() if tr.completed_at else None,
    }


@router.get("")
def list_transfers(
    direction: Optional[str] = Query(default=None, description="incoming | outgoing | all"),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(TransferRequest).join(Evidence, TransferRequest.evidence_id == Evidence.id)
    if user.role_name != ROLE_ADMINISTRATOR:
        assigned_case_ids = [
            r[0] for r in db.query(CaseAssignment.case_id).filter(CaseAssignment.user_id == user.id).all()
        ]
        if not assigned_case_ids:
            return {"items": []}
        q = q.filter(Evidence.case_id.in_(assigned_case_ids))

    if direction == "incoming":
        q = q.filter(TransferRequest.to_user_id == user.id)
    elif direction == "outgoing":
        q = q.filter(TransferRequest.from_user_id == user.id)
    elif direction == "mine":
        q = q.filter(or_(TransferRequest.from_user_id == user.id, TransferRequest.to_user_id == user.id))

    if status_filter:
        q = q.filter(TransferRequest.status == status_filter)

    items = q.order_by(TransferRequest.created_at.desc(), TransferRequest.id.desc()).all()
    return {"items": [_serialize_transfer(t) for t in items]}


@router.post("/request", status_code=status.HTTP_201_CREATED)
def create_transfer_request(
    payload: TransferCreateRequest,
    request: Request,
    user: User = Depends(require_permission("transfer:initiate")),
    db: Session = Depends(get_db),
):
    if user.role_name != ROLE_AUTHORIZED_CUSTODIAN:
        raise HTTPException(status_code=403, detail="Only Authorized Custodians can initiate custody transfers.")
    ev = db.query(Evidence).filter(Evidence.id == payload.evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence record not found.")
    assert_case_access(db, user, ev.case_id, request)

    recipient = db.query(User).filter(User.id == payload.to_user_id).first()
    if not recipient:
        raise HTTPException(status_code=404, detail="Receiving custodian not found.")

    try:
        tr = request_custody_transfer(
            db,
            actor=user,
            evidence=ev,
            recipient=recipient,
            reason=payload.reason.strip(),
            ip_address=request.client.host if request.client else None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return _serialize_transfer(tr)


@router.post("/{transfer_id}/authorize")
def authorize_transfer_endpoint(
    transfer_id: int,
    payload: TransferAuthorizeRequest,
    request: Request,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    tr = db.query(TransferRequest).filter(TransferRequest.id == transfer_id).first()
    if not tr:
        raise HTTPException(status_code=404, detail="Transfer request not found.")
    try:
        updated = authorize_custody_transfer(
            db,
            admin=admin,
            tr=tr,
            approved=payload.approved,
            remarks=payload.remarks.strip(),
            ip_address=request.client.host if request.client else None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return _serialize_transfer(updated)


@router.post("/{transfer_id}/respond")
def respond_to_transfer_endpoint(
    transfer_id: int,
    payload: TransferRespondRequest,
    request: Request,
    user: User = Depends(require_permission("transfer:accept")),
    db: Session = Depends(get_db),
):
    if user.role_name != ROLE_AUTHORIZED_CUSTODIAN:
        raise HTTPException(status_code=403, detail="Only Authorized Custodians can accept or reject incoming transfers.")
    tr = db.query(TransferRequest).filter(TransferRequest.id == transfer_id).first()
    if not tr:
        raise HTTPException(status_code=404, detail="Transfer request not found.")
    try:
        updated = respond_to_incoming_transfer(
            db,
            recipient=user,
            tr=tr,
            accept=payload.accept,
            remarks=payload.remarks.strip(),
            ip_address=request.client.host if request.client else None,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return _serialize_transfer(updated)

