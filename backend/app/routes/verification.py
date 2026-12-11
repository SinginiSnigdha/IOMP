from __future__ import annotations

import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.authentication import get_current_user
from app.middleware.rbac import assert_case_access, require_permission
from app.models.case import CaseAssignment
from app.models.evidence import Evidence
from app.models.user import User
from app.models.verification import VerificationRecord
from app.schemas.verification import VerificationExecuteRequest
from app.security.permissions import ROLE_ADMINISTRATOR, ROLE_COURT_OFFICER
from app.services.blockchain_service import blockchain_service
from app.services.verification_service import execute_court_verification

router = APIRouter(prefix="/verification", tags=["Court Verification"])


def _serialize_verification(v: VerificationRecord) -> dict:
    ev = v.evidence
    return {
        "id": v.id,
        "verification_code": v.verification_code,
        "evidence_id": v.evidence_id,
        "evidence_code": ev.evidence_code if ev else None,
        "evidence_title": ev.title if ev else None,
        "case_id": ev.case_id if ev else None,
        "case_code": ev.case.case_code if ev and ev.case else None,
        "officer_name": v.officer.full_name if v.officer else None,
        "officer_code": v.officer.user_code if v.officer else None,
        "registered_sha256": v.registered_sha256,
        "computed_sha256": v.computed_sha256,
        "hash_match": v.hash_match,
        "blockchain_verified": v.blockchain_verified,
        "custody_valid": v.custody_valid,
        "merkle_valid": v.merkle_valid,
        "ipfs_available": v.ipfs_available,
        "outcome": v.outcome,
        "summary_badge": v.summary_badge,
        "notes": v.notes,
        "blockchain_tx_hash": v.blockchain_tx_hash,
        "merkle_proof": json.loads(v.merkle_proof_json) if v.merkle_proof_json else None,
        "is_synthetic": bool(v.is_synthetic),
        "verified_at": v.verified_at.isoformat(),
    }


@router.post("/evidence/{evidence_id}")
def verify_evidence(
    evidence_id: int,
    payload: VerificationExecuteRequest,
    request: Request,
    officer: User = Depends(require_permission("verification:execute")),
    db: Session = Depends(get_db),
):
    if officer.role_name != ROLE_COURT_OFFICER:
        raise HTTPException(status_code=403, detail="Only Court Officers can execute court verifications.")
    ev = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence record not found.")
    assert_case_access(db, officer, ev.case_id, request)

    result = execute_court_verification(
        db,
        officer=officer,
        evidence=ev,
        notes=payload.notes,
        ip_address=request.client.host if request.client else None,
    )
    return {
        "verification": _serialize_verification(result["record"]),
        "checks": result["checks"],
        "legal_disclaimer": result["legal_disclaimer"],
    }


@router.get("/history")
def list_verification_history(
    evidence_id: Optional[int] = Query(default=None),
    outcome: Optional[str] = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(VerificationRecord).join(Evidence, VerificationRecord.evidence_id == Evidence.id)
    if user.role_name != ROLE_ADMINISTRATOR:
        assigned_case_ids = [
            r[0] for r in db.query(CaseAssignment.case_id).filter(CaseAssignment.user_id == user.id).all()
        ]
        if not assigned_case_ids:
            return {"items": []}
        q = q.filter(Evidence.case_id.in_(assigned_case_ids))

    if evidence_id is not None:
        q = q.filter(VerificationRecord.evidence_id == evidence_id)
    if outcome:
        q = q.filter(VerificationRecord.outcome == outcome)

    items = q.order_by(VerificationRecord.verified_at.desc(), VerificationRecord.id.desc()).all()
    return {"items": [_serialize_verification(v) for v in items]}


@router.get("/blockchain/{evidence_id}")
def check_blockchain_record(
    evidence_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence not found.")
    assert_case_access(db, user, ev.case_id, request)
    return {
        "evidence_code": ev.evidence_code,
        "db_tx_hash": ev.blockchain_tx_hash,
        "db_confirmed": bool(ev.blockchain_confirmed),
        "onchain": blockchain_service.verify_evidence_onchain(ev.evidence_code, ev.sha256_hash),
    }

