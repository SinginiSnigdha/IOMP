from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.authentication import get_current_user
from app.middleware.rbac import assert_case_access, require_permission
from app.models.audit_log import AuditLog
from app.models.case import Case, CaseAssignment
from app.models.custody import CustodyEvent
from app.models.evidence import Evidence
from app.models.report import Report
from app.models.user import User
from app.models.verification import VerificationRecord
from app.schemas.verification import ReportGenerateRequest
from app.security.permissions import (
    ROLE_ADMINISTRATOR,
    ROLE_AUTHORIZED_CUSTODIAN,
    ROLE_COURT_OFFICER,
    ROLE_EVIDENCE_OFFICER,
)
from app.services.audit_service import log_audit_event
from app.services.report_generator import generate_pdf_report

router = APIRouter(prefix="/reports", tags=["Reports"])

VALID_REPORT_TYPES = {
    "Evidence Registration Report",
    "Chain of Custody Report",
    "Case Summary Report",
    "Evidence Integrity Verification Report",
    "Court Verification Report",
    "Administrative Audit Report",
}


def _next_report_code(db: Session) -> str:
    codes = [r[0] for r in db.query(Report.report_code).all()]
    max_num = 0
    for c in codes:
        digits = "".join(ch for ch in c if ch.isdigit())
        if digits:
            max_num = max(max_num, int(digits))
    return f"REP-{max_num + 1:03d}"


def _serialize_report(r: Report) -> dict:
    return {
        "id": r.id,
        "report_code": r.report_code,
        "report_type": r.report_type,
        "title": r.title,
        "case_id": r.case_id,
        "evidence_id": r.evidence_id,
        "allowed_roles": r.allowed_roles.split(","),
        "sha256_hash": r.sha256_hash,
        "created_at": r.created_at.isoformat(),
    }


@router.get("")
def list_reports(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(Report).order_by(Report.created_at.desc(), Report.id.desc())
    reports = q.all()
    visible = []
    assigned_cases = None
    if user.role_name != ROLE_ADMINISTRATOR:
        assigned_cases = {
            r[0] for r in db.query(CaseAssignment.case_id).filter(CaseAssignment.user_id == user.id).all()
        }

    for r in reports:
        allowed = [role.strip() for role in r.allowed_roles.split(",")]
        if user.role_name != ROLE_ADMINISTRATOR and user.role_name not in allowed:
            continue
        if assigned_cases is not None and r.case_id is not None and r.case_id not in assigned_cases:
            continue
        visible.append(_serialize_report(r))
    return {"items": visible}


@router.post("/generate", status_code=status.HTTP_201_CREATED)
def generate_report(
    payload: ReportGenerateRequest,
    request: Request,
    user: User = Depends(require_permission("report:generate")),
    db: Session = Depends(get_db),
):
    if user.role_name == ROLE_EVIDENCE_OFFICER:
        raise HTTPException(status_code=403, detail="Evidence Officer is strictly read-only and cannot generate reports.")
    if payload.report_type not in VALID_REPORT_TYPES:
        raise HTTPException(status_code=400, detail=f"Unsupported report type '{payload.report_type}'.")
    if payload.report_type == "Administrative Audit Report" and user.role_name != ROLE_ADMINISTRATOR:
        raise HTTPException(status_code=403, detail="Only Administrator can generate Administrative Audit Reports.")
    if payload.report_type == "Court Verification Report" and user.role_name not in (ROLE_COURT_OFFICER, ROLE_ADMINISTRATOR):
        raise HTTPException(status_code=403, detail="Only Court Officer or Administrator can generate Court Verification Reports.")

    case_obj: Optional[Case] = None
    ev_obj: Optional[Evidence] = None
    if payload.evidence_id:
        ev_obj = db.query(Evidence).filter(Evidence.id == payload.evidence_id).first()
        if not ev_obj:
            raise HTTPException(status_code=404, detail="Evidence not found.")
        assert_case_access(db, user, ev_obj.case_id, request)
        case_obj = ev_obj.case
    elif payload.case_id:
        case_obj = db.query(Case).filter(Case.id == payload.case_id).first()
        if not case_obj:
            raise HTTPException(status_code=404, detail="Case not found.")
        assert_case_access(db, user, case_obj.id, request)

    report_code = _next_report_code(db)
    title = payload.title or f"{payload.report_type} — {ev_obj.evidence_code if ev_obj else (case_obj.case_code if case_obj else 'System')}"
    sections = []

    if ev_obj:
        sections.append(
            {
                "heading": "Evidence Identification & Cryptographic Commitment",
                "kv": [
                    ("Evidence ID", ev_obj.evidence_code),
                    ("Case ID", f"{ev_obj.case.case_code} — {ev_obj.case.title}" if ev_obj.case else "-"),
                    ("Title / Filename", f"{ev_obj.title} ({ev_obj.original_filename})"),
                    ("Category / Type", f"{ev_obj.category} ({ev_obj.file_type}, {ev_obj.file_size} bytes)"),
                    ("SHA-256 Hash", ev_obj.sha256_hash),
                    ("IPFS CID", ev_obj.ipfs_cid or "Not assigned"),
                    ("Merkle Root", ev_obj.merkle_root or "Not batched"),
                    ("Blockchain TX", ev_obj.blockchain_tx_hash or "Off-chain / Pending anchor"),
                    ("Current Custodian", f"{ev_obj.current_custodian.full_name} ({ev_obj.current_custodian.user_code})" if ev_obj.current_custodian else "-"),
                ],
            }
        )
        custody = (
            db.query(CustodyEvent)
            .filter(CustodyEvent.evidence_id == ev_obj.id)
            .order_by(CustodyEvent.event_timestamp.asc())
            .all()
        )
        if custody:
            sections.append(
                {
                    "heading": "Chain of Custody Timeline",
                    "table": {
                        "headers": ["Event ID", "Event", "Actor", "Timestamp", "Status / TX"],
                        "rows": [
                            [
                                c.event_code,
                                c.event_type,
                                f"{c.actor.full_name if c.actor else '-'} ({c.actor_role})",
                                c.event_timestamp.strftime("%Y-%m-%d %H:%M UTC"),
                                c.blockchain_tx_hash[:18] + "..." if c.blockchain_tx_hash else c.blockchain_status,
                            ]
                            for c in custody
                        ],
                    },
                }
            )
        verifs = (
            db.query(VerificationRecord)
            .filter(VerificationRecord.evidence_id == ev_obj.id)
            .order_by(VerificationRecord.verified_at.desc())
            .all()
        )
        if verifs:
            sections.append(
                {
                    "heading": "Verification Results",
                    "table": {
                        "headers": ["ID", "Officer", "Outcome", "Badge", "Hash Match", "Blockchain", "Merkle"],
                        "rows": [
                            [
                                v.verification_code,
                                v.officer.full_name if v.officer else "-",
                                v.outcome,
                                v.summary_badge,
                                str(v.hash_match),
                                str(v.blockchain_verified),
                                str(v.merkle_valid),
                            ]
                            for v in verifs
                        ],
                    },
                }
            )
    elif case_obj:
        case_evidences = db.query(Evidence).filter(Evidence.case_id == case_obj.id).all()
        sections.append(
            {
                "heading": "Case Summary",
                "kv": [
                    ("Case ID", case_obj.case_code),
                    ("Title", case_obj.title),
                    ("Department", case_obj.department),
                    ("Category / Priority", f"{case_obj.category} / {case_obj.priority}"),
                    ("Status", case_obj.status),
                    ("Total Evidence Items", str(len(case_evidences))),
                ],
            }
        )
        if case_evidences:
            sections.append(
                {
                    "heading": "Registered Evidence Items",
                    "table": {
                        "headers": ["Evidence ID", "Filename", "SHA-256 (prefix)", "IPFS CID", "Custodian"],
                        "rows": [
                            [
                                e.evidence_code,
                                e.original_filename,
                                e.sha256_hash[:20] + "...",
                                (e.ipfs_cid[:18] + "...") if e.ipfs_cid else "-",
                                e.current_custodian.full_name if e.current_custodian else "-",
                            ]
                            for e in case_evidences
                        ],
                    },
                }
            )
    else:
        logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(30).all()
        sections.append(
            {
                "heading": "Recent System Audit Events",
                "table": {
                    "headers": ["Timestamp", "Actor", "Action", "Resource", "Status"],
                    "rows": [
                        [
                            l.created_at.strftime("%Y-%m-%d %H:%M UTC"),
                            l.actor_email or "system",
                            l.action,
                            f"{l.resource_type}:{l.resource_id or '-'}",
                            l.status,
                        ]
                        for l in logs
                    ],
                },
            }
        )

    disclaimer = (
        "Technical integrity verification validates SHA-256 hashes, AES-256-GCM ciphertext storage, "
        "chain-of-custody records, Merkle proofs, and blockchain commitments. It does not independently "
        "establish legal admissibility or prove the accuracy of initial physical acquisition."
    )
    file_path, pdf_sha256 = generate_pdf_report(
        report_code=report_code,
        report_type=payload.report_type,
        title=title,
        generated_by_name=user.full_name,
        generated_by_role=user.role_name,
        sections=sections,
        disclaimer=disclaimer,
    )

    allowed_roles = f"{ROLE_ADMINISTRATOR},{ROLE_COURT_OFFICER},{ROLE_AUTHORIZED_CUSTODIAN}"
    if payload.report_type == "Administrative Audit Report":
        allowed_roles = ROLE_ADMINISTRATOR
    elif payload.report_type == "Court Verification Report":
        allowed_roles = f"{ROLE_ADMINISTRATOR},{ROLE_COURT_OFFICER}"

    rep = Report(
        report_code=report_code,
        report_type=payload.report_type,
        title=title,
        case_id=case_obj.id if case_obj else None,
        evidence_id=ev_obj.id if ev_obj else None,
        generated_by=user.id,
        allowed_roles=allowed_roles,
        file_path=file_path,
        sha256_hash=pdf_sha256,
        summary_json=json.dumps({"case_code": case_obj.case_code if case_obj else None, "evidence_code": ev_obj.evidence_code if ev_obj else None}),
    )
    db.add(rep)
    log_audit_event(
        db=db,
        actor=user,
        action="REPORT_GENERATED",
        resource_type="report",
        resource_id=report_code,
        ip_address=request.client.host if request.client else None,
        details=f"Type={payload.report_type}",
        commit=False,
    )
    db.commit()
    db.refresh(rep)
    return _serialize_report(rep)


@router.get("/{report_id}/download")
def download_report(
    report_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rep = db.query(Report).filter(Report.id == report_id).first()
    if not rep:
        raise HTTPException(status_code=404, detail="Report not found.")

    allowed = [r.strip() for r in rep.allowed_roles.split(",")]
    if user.role_name != ROLE_ADMINISTRATOR and user.role_name not in allowed:
        raise HTTPException(status_code=403, detail="Role is not permitted to download this report.")
    if rep.case_id is not None:
        assert_case_access(db, user, rep.case_id, request)

    p = Path(rep.file_path)
    if not p.exists():
        raise HTTPException(status_code=404, detail="Report PDF file missing from storage.")

    log_audit_event(
        db=db,
        actor=user,
        action="REPORT_DOWNLOADED",
        resource_type="report",
        resource_id=rep.report_code,
        ip_address=request.client.host if request.client else None,
    )
    return FileResponse(path=str(p), media_type="application/pdf", filename=f"{rep.report_code}.pdf")

