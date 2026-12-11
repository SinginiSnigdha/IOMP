from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.authentication import get_current_user
from app.middleware.rbac import assert_case_access
from app.models.case import CaseAssignment
from app.models.custody import CustodyEvent
from app.models.evidence import Evidence
from app.models.user import User
from app.security.permissions import ROLE_ADMINISTRATOR

router = APIRouter(prefix="/custody", tags=["Chain of Custody"])


def _serialize_event(ev: CustodyEvent, evidence: Optional[Evidence] = None) -> dict:
    e_obj = evidence or ev.evidence
    return {
        "id": ev.id,
        "event_code": ev.event_code,
        "evidence_id": ev.evidence_id,
        "evidence_code": e_obj.evidence_code if e_obj else None,
        "case_id": e_obj.case_id if e_obj else None,
        "event_type": ev.event_type,
        "previous_custodian_name": ev.previous_custodian.full_name if ev.previous_custodian else None,
        "previous_custodian_code": ev.previous_custodian.user_code if ev.previous_custodian else None,
        "new_custodian_name": ev.new_custodian.full_name if ev.new_custodian else None,
        "new_custodian_code": ev.new_custodian.user_code if ev.new_custodian else None,
        "actor_name": ev.actor.full_name if ev.actor else None,
        "actor_code": ev.actor.user_code if ev.actor else None,
        "actor_role": ev.actor_role,
        "remarks": ev.remarks,
        "authorization_status": ev.authorization_status,
        "is_blockchain_event": bool(ev.is_blockchain_event),
        "blockchain_tx_hash": ev.blockchain_tx_hash,
        "blockchain_status": ev.blockchain_status,
        "event_timestamp": ev.event_timestamp.isoformat(),
    }


@router.get("/evidence/{evidence_id}")
def get_evidence_custody_timeline(
    evidence_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence not found.")
    assert_case_access(db, user, ev.case_id, request)

    events = (
        db.query(CustodyEvent)
        .filter(CustodyEvent.evidence_id == ev.id)
        .order_by(CustodyEvent.event_timestamp.asc(), CustodyEvent.id.asc())
        .all()
    )
    return {
        "evidence_code": ev.evidence_code,
        "current_custodian_name": ev.current_custodian.full_name if ev.current_custodian else None,
        "current_custodian_code": ev.current_custodian.user_code if ev.current_custodian else None,
        "events": [_serialize_event(item, ev) for item in events],
    }


@router.get("/all")
def list_all_custody_events(
    limit: int = Query(default=100, le=300),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(CustodyEvent).join(Evidence, CustodyEvent.evidence_id == Evidence.id)
    if user.role_name != ROLE_ADMINISTRATOR:
        assigned_case_ids = [
            r[0] for r in db.query(CaseAssignment.case_id).filter(CaseAssignment.user_id == user.id).all()
        ]
        if not assigned_case_ids:
            return {"items": []}
        q = q.filter(Evidence.case_id.in_(assigned_case_ids))

    events = q.order_by(CustodyEvent.event_timestamp.desc(), CustodyEvent.id.desc()).limit(limit).all()
    return {"items": [_serialize_event(e) for e in events]}

