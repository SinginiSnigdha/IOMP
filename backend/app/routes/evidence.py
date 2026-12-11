from __future__ import annotations

import json
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.authentication import get_current_user
from app.middleware.rbac import assert_case_access, require_permission
from app.models.case import Case, CaseAssignment
from app.models.evidence import Evidence
from app.models.user import User
from app.models.verification import MerkleBatch, VerificationRecord
from app.security.permissions import ROLE_ADMINISTRATOR, ROLE_AUTHORIZED_CUSTODIAN, ROLE_COURT_OFFICER
from app.services.audit_service import log_audit_event
from app.services.blockchain_service import blockchain_service
from app.services.evidence_processing import process_and_register_evidence, retrieve_and_decrypt_evidence
from app.services.merkle_tree import compute_leaf_hash, generate_merkle_proof, verify_merkle_proof

router = APIRouter(prefix="/evidence", tags=["Evidence"])


def serialize_evidence(db: Session, ev: Evidence) -> dict:
    latest_ver = (
        db.query(VerificationRecord)
        .filter(VerificationRecord.evidence_id == ev.id)
        .order_by(VerificationRecord.verified_at.desc(), VerificationRecord.id.desc())
        .first()
    )
    meta = ev.metadata_record
    ref = ev.storage_ref
    return {
        "id": ev.id,
        "evidence_code": ev.evidence_code,
        "case_id": ev.case_id,
        "case_code": ev.case.case_code if ev.case else None,
        "case_title": ev.case.title if ev.case else None,
        "title": ev.title,
        "description": ev.description,
        "category": ev.category,
        "original_filename": ev.original_filename,
        "file_type": ev.file_type,
        "file_size": ev.file_size,
        "sha256_hash": ev.sha256_hash,
        "ipfs_cid": ev.ipfs_cid,
        "merkle_root": ev.merkle_root,
        "merkle_batch_id": ev.merkle_batch_id,
        "blockchain_tx_hash": ev.blockchain_tx_hash,
        "blockchain_confirmed": bool(ev.blockchain_confirmed),
        "status": ev.status,
        "is_synthetic": bool(ev.is_synthetic),
        "registered_by_name": ev.registered_by_user.full_name if ev.registered_by_user else None,
        "registered_by_code": ev.registered_by_user.user_code if ev.registered_by_user else None,
        "current_custodian_id": ev.current_custodian_id,
        "current_custodian_name": ev.current_custodian.full_name if ev.current_custodian else None,
        "current_custodian_code": ev.current_custodian.user_code if ev.current_custodian else None,
        "encryption_algorithm": ref.encryption_algorithm if ref else "AES-256-GCM",
        "storage_mode": ref.storage_mode if ref else "unassigned",
        "latest_verification": {
            "verification_code": latest_ver.verification_code,
            "outcome": latest_ver.outcome,
            "summary_badge": latest_ver.summary_badge,
            "verified_at": latest_ver.verified_at.isoformat(),
        }
        if latest_ver
        else None,
        "metadata": {
            "collection_time": meta.collection_time if meta else None,
            "collection_location": meta.collection_location if meta else None,
            "source_device": meta.source_device if meta else None,
            "collector_name": meta.collector_name if meta else None,
            "mime_type": meta.mime_type if meta else None,
            "additional_notes": meta.additional_notes if meta else None,
        },
        "created_at": ev.created_at.isoformat(),
    }


@router.get("")
def list_evidence(
    case_id: Optional[int] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    category: Optional[str] = Query(default=None),
    mine_only: bool = Query(default=False),
    q: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Evidence)
    if user.role_name != ROLE_ADMINISTRATOR:
        assigned_case_ids = [
            r[0] for r in db.query(CaseAssignment.case_id).filter(CaseAssignment.user_id == user.id).all()
        ]
        if not assigned_case_ids:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        query = query.filter(Evidence.case_id.in_(assigned_case_ids))

    if case_id is not None:
        query = query.filter(Evidence.case_id == case_id)
    if status_filter:
        query = query.filter(Evidence.status == status_filter)
    if category:
        query = query.filter(Evidence.category == category)
    if mine_only:
        query = query.filter(Evidence.current_custodian_id == user.id)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            (Evidence.evidence_code.ilike(like))
            | (Evidence.title.ilike(like))
            | (Evidence.original_filename.ilike(like))
            | (Evidence.sha256_hash.ilike(like))
            | (Evidence.ipfs_cid.ilike(like))
        )

    total = query.count()
    items = (
        query.order_by(Evidence.created_at.desc(), Evidence.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return {
        "items": [serialize_evidence(db, e) for e in items],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.post("/upload", status_code=status.HTTP_201_CREATED)
def upload_and_register_evidence(
    request: Request,
    case_id: int = Form(...),
    title: str = Form(...),
    description: str = Form(""),
    category: str = Form("Digital Artifact"),
    collection_time: Optional[str] = Form(None),
    collection_location: Optional[str] = Form(None),
    source_device: Optional[str] = Form(None),
    collector_name: Optional[str] = Form(None),
    additional_notes: Optional[str] = Form(None),
    file: UploadFile = File(...),
    user: User = Depends(require_permission("evidence:upload")),
    db: Session = Depends(get_db),
):
    if user.role_name != ROLE_AUTHORIZED_CUSTODIAN:
        raise HTTPException(status_code=403, detail="Only Authorized Custodians can upload and register evidence.")
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Investigation case not found.")
    assert_case_access(db, user, case.id, request)

    try:
        result = process_and_register_evidence(
            db,
            actor=user,
            case=case,
            upload_file=file,
            title=title.strip(),
            description=description.strip(),
            category=category.strip(),
            collection_time=collection_time,
            collection_location=collection_location,
            source_device=source_device,
            collector_name=collector_name,
            additional_notes=additional_notes,
            ip_address=request.client.host if request.client else None,
            require_blockchain=False,  # Works even if Hardhat node isn't started, without faking tx_hash
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Evidence registration pipeline failed: {exc}")

    return {
        "evidence": serialize_evidence(db, result["evidence"]),
        "pipeline_steps": result["steps"],
        "storage_mode": result["storage_mode"],
    }


@router.get("/{evidence_id}")
def get_evidence_detail(
    evidence_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence record not found.")
    assert_case_access(db, user, ev.case_id, request)
    log_audit_event(
        db=db,
        actor=user,
        action="EVIDENCE_VIEWED",
        resource_type="evidence",
        resource_id=ev.evidence_code,
        ip_address=request.client.host if request.client else None,
        details=f"Metadata inspected by {user.role_name}",
    )
    return serialize_evidence(db, ev)


@router.get("/{evidence_id}/download")
def download_decrypted_evidence(
    evidence_id: int,
    request: Request,
    user: User = Depends(require_permission("evidence:access_bytes")),
    db: Session = Depends(get_db),
):
    if user.role_name not in (ROLE_AUTHORIZED_CUSTODIAN, ROLE_COURT_OFFICER):
        raise HTTPException(status_code=403, detail="Role is not permitted to retrieve decrypted evidence bytes.")
    ev = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence record not found.")
    assert_case_access(db, user, ev.case_id, request)

    try:
        plaintext, _ = retrieve_and_decrypt_evidence(db, ev)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    log_audit_event(
        db=db,
        actor=user,
        action="EVIDENCE_ACCESSED_DECRYPTED",
        resource_type="evidence",
        resource_id=ev.evidence_code,
        ip_address=request.client.host if request.client else None,
        details=f"Decrypted bytes downloaded by {user.role_name}",
    )
    return Response(
        content=plaintext,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="{ev.original_filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/{evidence_id}/merkle-proof")
def get_evidence_merkle_proof(
    evidence_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence record not found.")
    assert_case_access(db, user, ev.case_id, request)

    batch = None
    if ev.merkle_batch_id:
        batch = db.query(MerkleBatch).filter(MerkleBatch.batch_code == ev.merkle_batch_id).first()
    if not batch:
        batch = (
            db.query(MerkleBatch)
            .filter(MerkleBatch.case_id == ev.case_id)
            .order_by(MerkleBatch.id.desc())
            .first()
        )
    if not batch:
        raise HTTPException(status_code=404, detail="No Merkle batch found for this evidence item.")

    leaves = json.loads(batch.leaves_json)
    proof_data = generate_merkle_proof(leaves, ev.evidence_code)
    recomputed_leaf = compute_leaf_hash(ev.evidence_code, ev.sha256_hash, ev.ipfs_cid or "")
    local_valid = verify_merkle_proof(proof_data["merkle_root"], recomputed_leaf, proof_data["proof"])
    onchain_valid = blockchain_service.verify_merkle_proof_onchain(
        proof_data["merkle_root"], recomputed_leaf, proof_data["proof"]
    )
    return {
        "batch_code": batch.batch_code,
        "merkle_root": proof_data["merkle_root"],
        "leaf_hash": recomputed_leaf,
        "proof": proof_data["proof"],
        "leaf_count": proof_data["leaf_count"],
        "local_verified": local_valid,
        "onchain_verified": onchain_valid,
    }

