from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.authentication import get_current_user
from app.models.audit_log import AuditLog, LoginAttempt, SecurityAlert
from app.models.case import Case, CaseAssignment
from app.models.custody import CustodyEvent
from app.models.evidence import Evidence
from app.models.report import Report
from app.models.transaction import BlockchainTransaction
from app.models.transfer import TransferRequest
from app.models.user import RegistrationRequest, User
from app.models.verification import VerificationRecord
from app.security.permissions import (
    ROLE_ADMINISTRATOR,
    ROLE_AUTHORIZED_CUSTODIAN,
    ROLE_COURT_OFFICER,
    ROLE_EVIDENCE_OFFICER,
)
from app.services.blockchain_service import blockchain_service
from app.services.ipfs_service import ipfs_service

router = APIRouter(tags=["Dashboard & Search"])


@router.get("/dashboard/summary")
def get_dashboard_summary(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    role = user.role_name
    bc_health = blockchain_service.check_health()
    ipfs_health = ipfs_service.check_health()

    if role == ROLE_ADMINISTRATOR:
        total_users = db.query(User).count()
        active_users = db.query(User).filter(User.status == "approved", User.is_active == True).count()
        pending_registrations = db.query(RegistrationRequest).filter(RegistrationRequest.status == "pending").count()
        total_cases = db.query(Case).count()
        active_cases = db.query(Case).filter(Case.status == "active").count()
        registered_evidence = db.query(Evidence).count()
        pending_transfers = db.query(TransferRequest).filter(TransferRequest.status == "pending_admin").count()
        integrity_failures = db.query(VerificationRecord).filter(VerificationRecord.summary_badge == "TAMPERED").count()
        failed_logins = db.query(LoginAttempt).filter(LoginAttempt.success == False).count()
        unresolved_alerts = db.query(SecurityAlert).filter(SecurityAlert.resolved == False).count()

        role_dist = [
            {"name": r[0], "value": r[1]}
            for r in db.query(User.role_name, func.count(User.id)).group_by(User.role_name).all()
        ]
        recent_regs = db.query(RegistrationRequest).order_by(RegistrationRequest.created_at.desc()).limit(5).all()
        recent_audit = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(6).all()
        recent_cases = db.query(Case).order_by(Case.created_at.desc()).limit(5).all()
        pending_transfer_rows = (
            db.query(TransferRequest)
            .filter(TransferRequest.status == "pending_admin")
            .order_by(TransferRequest.created_at.desc())
            .limit(5)
            .all()
        )
        ev_by_cat = [
            {"category": r[0], "count": r[1]}
            for r in db.query(Evidence.category, func.count(Evidence.id)).group_by(Evidence.category).all()
        ]

        return {
            "role": role,
            "stats": {
                "total_users": total_users,
                "active_users": active_users,
                "pending_registrations": pending_registrations,
                "total_cases": total_cases,
                "active_cases": active_cases,
                "registered_evidence": registered_evidence,
                "pending_transfers": pending_transfers,
                "integrity_failures": integrity_failures,
                "failed_logins": failed_logins,
                "unresolved_alerts": unresolved_alerts,
            },
            "charts": {
                "role_distribution": role_dist,
                "evidence_by_category": ev_by_cat,
            },
            "recent_registrations": [
                {
                    "id": r.id,
                    "request_code": r.request_code,
                    "full_name": r.user.full_name if r.user else "-",
                    "requested_role": r.requested_role,
                    "status": r.status,
                }
                for r in recent_regs
            ],
            "pending_transfer_requests": [
                {
                    "id": t.id,
                    "transfer_code": t.transfer_code,
                    "evidence_code": t.evidence.evidence_code if t.evidence else "-",
                    "from_user": t.from_user.full_name if t.from_user else "-",
                    "to_user": t.to_user.full_name if t.to_user else "-",
                    "status": t.status,
                }
                for t in pending_transfer_rows
            ],
            "recent_cases": [
                {
                    "id": c.id,
                    "case_code": c.case_code,
                    "title": c.title,
                    "status": c.status,
                    "priority": c.priority,
                }
                for c in recent_cases
            ],
            "recent_activity": [
                {
                    "id": a.id,
                    "action": a.action,
                    "actor_email": a.actor_email,
                    "resource": f"{a.resource_type}:{a.resource_id or ''}",
                    "status": a.status,
                    "created_at": a.created_at.isoformat(),
                }
                for a in recent_audit
            ],
            "health": {
                "blockchain": bc_health,
                "ipfs": ipfs_health,
                "database": {"status": "online"},
                "api": {"status": "online"},
            },
        }

    # Case-scoped roles (Evidence Officer, Authorized Custodian, Court Officer)
    assigned_case_ids = [
        r[0] for r in db.query(CaseAssignment.case_id).filter(CaseAssignment.user_id == user.id).all()
    ]
    visible_ev_q = db.query(Evidence).filter(Evidence.case_id.in_(assigned_case_ids)) if assigned_case_ids else db.query(Evidence).filter(False)
    visible_ev_list = visible_ev_q.order_by(Evidence.created_at.desc()).all()
    visible_ev_ids = [e.id for e in visible_ev_list]

    if role == ROLE_EVIDENCE_OFFICER:
        verified_ids = {
            r[0]
            for r in db.query(VerificationRecord.evidence_id)
            .filter(VerificationRecord.evidence_id.in_(visible_ev_ids), VerificationRecord.summary_badge == "VALID")
            .all()
        } if visible_ev_ids else set()
        recent_custody = (
            db.query(CustodyEvent)
            .filter(CustodyEvent.evidence_id.in_(visible_ev_ids))
            .order_by(CustodyEvent.event_timestamp.desc())
            .limit(6)
            .all()
        ) if visible_ev_ids else []
        ev_by_type = [
            {"type": r[0], "count": r[1]}
            for r in (
                db.query(Evidence.file_type, func.count(Evidence.id))
                .filter(Evidence.case_id.in_(assigned_case_ids))
                .group_by(Evidence.file_type)
                .all()
            )
        ] if assigned_case_ids else []

        return {
            "role": role,
            "read_only": True,
            "stats": {
                "assigned_cases": len(assigned_case_ids),
                "visible_evidence": len(visible_ev_list),
                "verified_evidence": len(verified_ids),
                "pending_verification": max(0, len(visible_ev_list) - len(verified_ids)),
                "recent_custody_activities": len(recent_custody),
            },
            "evidence_preview": [
                {
                    "id": e.id,
                    "evidence_code": e.evidence_code,
                    "title": e.title,
                    "file_type": e.file_type,
                    "status": "Verified" if e.id in verified_ids else "Pending",
                    "current_custodian": e.current_custodian.full_name if e.current_custodian else "-",
                }
                for e in visible_ev_list[:6]
            ],
            "recent_activity": [
                {
                    "id": c.id,
                    "event_type": c.event_type,
                    "evidence_code": c.evidence.evidence_code if c.evidence else "-",
                    "actor_name": c.actor.full_name if c.actor else "-",
                    "timestamp": c.event_timestamp.isoformat(),
                }
                for c in recent_custody
            ],
            "charts": {"evidence_by_type": ev_by_type},
            "health": {"blockchain": bc_health, "ipfs": ipfs_health},
        }

    if role == ROLE_AUTHORIZED_CUSTODIAN:
        in_custody = db.query(Evidence).filter(Evidence.current_custodian_id == user.id).count()
        registered_by_me = db.query(Evidence).filter(Evidence.registered_by == user.id).count()
        incoming_reqs = (
            db.query(TransferRequest)
            .filter(TransferRequest.to_user_id == user.id, TransferRequest.status == "authorized")
            .order_by(TransferRequest.created_at.desc())
            .all()
        )
        outgoing_reqs = (
            db.query(TransferRequest)
            .filter(TransferRequest.from_user_id == user.id)
            .order_by(TransferRequest.created_at.desc())
            .all()
        )
        pending_approvals = sum(1 for t in outgoing_reqs if t.status == "pending_admin")
        recent_txs = (
            db.query(BlockchainTransaction)
            .filter(BlockchainTransaction.case_id.in_(assigned_case_ids))
            .order_by(BlockchainTransaction.created_at.desc())
            .limit(5)
            .all()
        ) if assigned_case_ids else []

        return {
            "role": role,
            "stats": {
                "evidence_in_custody": in_custody,
                "registered_evidence": registered_by_me,
                "incoming_transfers": len(incoming_reqs),
                "outgoing_transfers": len(outgoing_reqs),
                "pending_transfer_approvals": pending_approvals,
            },
            "incoming_requests": [
                {
                    "id": t.id,
                    "transfer_code": t.transfer_code,
                    "evidence_id": t.evidence_id,
                    "evidence_code": t.evidence.evidence_code if t.evidence else "-",
                    "evidence_title": t.evidence.title if t.evidence else "-",
                    "from_user_name": t.from_user.full_name if t.from_user else "-",
                    "status": t.status,
                }
                for t in incoming_reqs[:5]
            ],
            "recent_transactions": [
                {
                    "tx_hash": tx.tx_hash,
                    "contract": tx.contract_name,
                    "function": tx.function_name,
                    "status": tx.status,
                    "created_at": tx.created_at.isoformat(),
                }
                for tx in recent_txs
            ],
            "wallet_address": user.wallet_address,
            "health": {"blockchain": bc_health, "ipfs": ipfs_health},
        }

    # ROLE_COURT_OFFICER
    submitted_cases = (
        db.query(Case).filter(Case.id.in_(assigned_case_ids), Case.status.in_(["active", "submitted"])).count()
        if assigned_case_ids
        else 0
    )
    ver_records = (
        db.query(VerificationRecord)
        .filter(VerificationRecord.evidence_id.in_(visible_ev_ids))
        .order_by(VerificationRecord.verified_at.desc())
        .all()
    ) if visible_ev_ids else []
    latest_by_ev = {}
    for v in ver_records:
        if v.evidence_id not in latest_by_ev:
            latest_by_ev[v.evidence_id] = v

    verified_count = sum(1 for v in latest_by_ev.values() if v.summary_badge == "VALID")
    integrity_failures = sum(1 for v in latest_by_ev.values() if v.summary_badge == "TAMPERED")
    pending_ver = max(0, len(visible_ev_list) - len(latest_by_ev))
    court_reports = db.query(Report).filter(Report.report_type == "Court Verification Report").count()

    featured_ev = visible_ev_list[0] if visible_ev_list else None
    featured_ver = latest_by_ev.get(featured_ev.id) if featured_ev else None

    return {
        "role": role,
        "stats": {
            "submitted_cases": submitted_cases,
            "verified_evidence": verified_count,
            "pending_verification": pending_ver,
            "integrity_failures": integrity_failures,
            "completed_reports": court_reports,
        },
        "featured_verification": {
            "evidence_id": featured_ev.id,
            "evidence_code": featured_ev.evidence_code,
            "registered_sha256": featured_ev.sha256_hash,
            "computed_sha256": featured_ver.computed_sha256 if featured_ver else None,
            "outcome": featured_ver.outcome if featured_ver else "Pending Verification",
            "summary_badge": featured_ver.summary_badge if featured_ver else "PENDING",
        }
        if featured_ev
        else None,
        "recent_verifications": [
            {
                "id": v.id,
                "verification_code": v.verification_code,
                "evidence_code": v.evidence.evidence_code if v.evidence else "-",
                "outcome": v.outcome,
                "summary_badge": v.summary_badge,
                "verified_at": v.verified_at.isoformat(),
            }
            for v in ver_records[:6]
        ],
        "health": {"blockchain": bc_health, "ipfs": ipfs_health},
    }


@router.get("/search")
def global_search(
    q: str = Query(..., min_length=1),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    like = f"%{q.strip()}%"
    case_q = db.query(Case)
    ev_q = db.query(Evidence)
    if user.role_name != ROLE_ADMINISTRATOR:
        assigned_case_ids = [
            r[0] for r in db.query(CaseAssignment.case_id).filter(CaseAssignment.user_id == user.id).all()
        ]
        if not assigned_case_ids:
            return {"cases": [], "evidence": []}
        case_q = case_q.filter(Case.id.in_(assigned_case_ids))
        ev_q = ev_q.filter(Evidence.case_id.in_(assigned_case_ids))

    cases = (
        case_q.filter((Case.case_code.ilike(like)) | (Case.title.ilike(like)) | (Case.category.ilike(like)))
        .limit(8)
        .all()
    )
    evidences = (
        ev_q.filter(
            (Evidence.evidence_code.ilike(like))
            | (Evidence.title.ilike(like))
            | (Evidence.original_filename.ilike(like))
            | (Evidence.sha256_hash.ilike(like))
            | (Evidence.ipfs_cid.ilike(like))
        )
        .limit(8)
        .all()
    )
    return {
        "cases": [{"id": c.id, "case_code": c.case_code, "title": c.title, "status": c.status} for c in cases],
        "evidence": [
            {
                "id": e.id,
                "evidence_code": e.evidence_code,
                "title": e.title,
                "case_id": e.case_id,
                "sha256_hash": e.sha256_hash,
            }
            for e in evidences
        ],
    }

