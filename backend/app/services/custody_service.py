from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.models.case import CaseAssignment
from app.models.custody import CustodyEvent
from app.models.evidence import Evidence
from app.models.transaction import BlockchainTransaction
from app.models.transfer import TransferApproval, TransferRequest
from app.models.user import User
from app.security.permissions import ROLE_AUTHORIZED_CUSTODIAN
from app.services.audit_service import log_audit_event
from app.services.blockchain_service import blockchain_service
from app.services.notification_service import notify_admins, notify_user


def _next_transfer_code(db: Session) -> str:
    codes = [r[0] for r in db.query(TransferRequest.transfer_code).all()]
    max_num = 0
    for c in codes:
        digits = "".join(ch for ch in c if ch.isdigit())
        if digits:
            max_num = max(max_num, int(digits))
    return f"TR-{max_num + 1:03d}"


def _next_event_code(db: Session, evidence_id: int, evidence_code: str) -> str:
    count = db.query(CustodyEvent).filter(CustodyEvent.evidence_id == evidence_id).count()
    return f"{evidence_code}-{count + 1}"


def request_custody_transfer(
    db: Session,
    *,
    actor: User,
    evidence: Evidence,
    recipient: User,
    reason: str,
    ip_address: Optional[str] = None,
) -> TransferRequest:
    if evidence.current_custodian_id != actor.id:
        raise ValueError("Only the current Authorized Custodian holding this evidence can initiate a transfer.")
    if recipient.id == actor.id:
        raise ValueError("Cannot transfer evidence to yourself.")
    if recipient.role_name != ROLE_AUTHORIZED_CUSTODIAN or recipient.status != "approved" or not recipient.is_active:
        raise ValueError("Recipient must be an active approved Authorized Custodian.")

    assigned = (
        db.query(CaseAssignment)
        .filter(CaseAssignment.case_id == evidence.case_id, CaseAssignment.user_id == recipient.id)
        .first()
    )
    if not assigned:
        raise ValueError("Recipient custodian is not assigned to this evidence's investigation case.")

    existing_active = (
        db.query(TransferRequest)
        .filter(
            TransferRequest.evidence_id == evidence.id,
            TransferRequest.status.in_(["pending_admin", "authorized"]),
        )
        .first()
    )
    if existing_active:
        raise ValueError(f"Duplicate transfer blocked: transfer {existing_active.transfer_code} is already active for {evidence.evidence_code}.")

    onchain_transfer_id = None
    request_tx_hash = None
    bc_health = blockchain_service.check_health()
    if bc_health.get("connected") and bc_health.get("contracts_deployed"):
        onchain_ev = blockchain_service.verify_evidence_onchain(evidence.evidence_code)
        if onchain_ev.get("exists"):
            tx_res = blockchain_service.request_transfer(
                evidence_code=evidence.evidence_code,
                from_wallet=actor.wallet_address,
                to_wallet=recipient.wallet_address,
                reason=reason,
            )
            request_tx_hash = tx_res["tx_hash"]
            onchain_transfer_id = tx_res.get("onchain_transfer_id")
            db.add(
                BlockchainTransaction(
                    tx_hash=request_tx_hash,
                    contract_name="ChainOfCustody",
                    function_name="requestTransfer",
                    evidence_id=evidence.id,
                    case_id=evidence.case_id,
                    from_address=tx_res["from_address"],
                    block_number=tx_res["block_number"],
                    gas_used=tx_res["gas_used"],
                    status="confirmed",
                    payload_summary=json.dumps({"evidence": evidence.evidence_code, "to": recipient.user_code}),
                )
            )

    tr = TransferRequest(
        transfer_code=_next_transfer_code(db),
        evidence_id=evidence.id,
        from_user_id=actor.id,
        to_user_id=recipient.id,
        reason=reason,
        status="pending_admin",
        onchain_transfer_id=onchain_transfer_id,
        request_tx_hash=request_tx_hash,
    )
    db.add(tr)
    db.flush()

    db.add(
        CustodyEvent(
            event_code=_next_event_code(db, evidence.id, evidence.evidence_code),
            evidence_id=evidence.id,
            event_type="TRANSFER_REQUESTED",
            previous_custodian_id=actor.id,
            new_custodian_id=recipient.id,
            actor_id=actor.id,
            actor_role=actor.role_name,
            remarks=reason,
            authorization_status="pending",
            is_blockchain_event=1 if request_tx_hash else 0,
            blockchain_tx_hash=request_tx_hash,
            blockchain_status="confirmed" if request_tx_hash else "off_chain",
        )
    )

    notify_admins(
        db,
        event_type="custody_transfer_requested",
        title=f"Transfer Authorization Required: {tr.transfer_code}",
        message=f"{actor.full_name} requested custody transfer of {evidence.evidence_code} to {recipient.full_name}.",
        severity="warning",
        link_url="/admin/transfers",
    )
    log_audit_event(
        db=db,
        actor=actor,
        action="TRANSFER_REQUESTED",
        resource_type="transfer",
        resource_id=tr.transfer_code,
        status="success",
        ip_address=ip_address,
        details=f"{evidence.evidence_code}: {actor.user_code} -> {recipient.user_code}",
        commit=False,
    )
    db.commit()
    db.refresh(tr)
    return tr


def authorize_custody_transfer(
    db: Session,
    *,
    admin: User,
    tr: TransferRequest,
    approved: bool,
    remarks: str,
    ip_address: Optional[str] = None,
) -> TransferRequest:
    if tr.status != "pending_admin":
        raise ValueError(f"Transfer {tr.transfer_code} is in state '{tr.status}' and cannot be authorized.")

    ev = db.query(Evidence).filter(Evidence.id == tr.evidence_id).first()
    tx_hash = None
    if tr.onchain_transfer_id is not None:
        bc_health = blockchain_service.check_health()
        if bc_health.get("connected") and bc_health.get("contracts_deployed"):
            tx_res = blockchain_service.authorize_transfer(tr.onchain_transfer_id, approved, remarks or "Admin review")
            tx_hash = tx_res["tx_hash"]
            db.add(
                BlockchainTransaction(
                    tx_hash=tx_hash,
                    contract_name="ChainOfCustody",
                    function_name="authorizeTransfer",
                    evidence_id=tr.evidence_id,
                    case_id=ev.case_id if ev else None,
                    from_address=tx_res["from_address"],
                    block_number=tx_res["block_number"],
                    gas_used=tx_res["gas_used"],
                    status="confirmed",
                    payload_summary=json.dumps({"transfer": tr.transfer_code, "approved": approved}),
                )
            )

    tr.status = "authorized" if approved else "rejected_admin"
    tr.approved_by_id = admin.id
    tr.admin_remarks = remarks
    tr.authorize_tx_hash = tx_hash
    tr.authorized_at = datetime.now(timezone.utc)

    db.add(
        TransferApproval(
            transfer_id=tr.id,
            approver_id=admin.id,
            approver_role=admin.role_name,
            decision="authorized" if approved else "rejected",
            remarks=remarks,
            tx_hash=tx_hash,
        )
    )
    db.add(
        CustodyEvent(
            event_code=_next_event_code(db, ev.id, ev.evidence_code),
            evidence_id=ev.id,
            event_type="TRANSFER_AUTHORIZED" if approved else "TRANSFER_REJECTED_ADMIN",
            previous_custodian_id=tr.from_user_id,
            new_custodian_id=tr.to_user_id,
            actor_id=admin.id,
            actor_role=admin.role_name,
            remarks=remarks or ("Approved by administrator" if approved else "Rejected by administrator"),
            authorization_status="authorized" if approved else "rejected",
            is_blockchain_event=1 if tx_hash else 0,
            blockchain_tx_hash=tx_hash,
            blockchain_status="confirmed" if tx_hash else "off_chain",
        )
    )

    if approved:
        notify_user(
            db,
            tr.to_user_id,
            event_type="incoming_custody_request",
            title=f"Incoming Authorized Transfer: {ev.evidence_code}",
            message=f"Administrator authorized transfer {tr.transfer_code}. Please accept or reject custody.",
            severity="info",
            link_url="/custodian/incoming-transfers",
        )
        notify_user(
            db,
            tr.from_user_id,
            event_type="transfer_authorized",
            title=f"Transfer Authorized: {tr.transfer_code}",
            message=f"Administrator authorized your transfer of {ev.evidence_code}. Awaiting recipient acceptance.",
            severity="success",
            link_url="/custodian/outgoing-transfers",
        )
    else:
        notify_user(
            db,
            tr.from_user_id,
            event_type="transfer_rejected",
            title=f"Transfer Rejected: {tr.transfer_code}",
            message=f"Administrator rejected transfer of {ev.evidence_code}: {remarks}",
            severity="error",
            link_url="/custodian/outgoing-transfers",
        )

    log_audit_event(
        db=db,
        actor=admin,
        action="TRANSFER_AUTHORIZED" if approved else "TRANSFER_REJECTED_ADMIN",
        resource_type="transfer",
        resource_id=tr.transfer_code,
        status="success",
        ip_address=ip_address,
        details=remarks,
        commit=False,
    )
    db.commit()
    db.refresh(tr)
    return tr


def respond_to_incoming_transfer(
    db: Session,
    *,
    recipient: User,
    tr: TransferRequest,
    accept: bool,
    remarks: str,
    ip_address: Optional[str] = None,
) -> TransferRequest:
    if tr.to_user_id != recipient.id:
        raise PermissionError("Only the designated receiving custodian can accept or reject this transfer.")
    if tr.status != "authorized":
        raise ValueError(f"Transfer {tr.transfer_code} is in state '{tr.status}' and cannot be accepted/rejected.")

    ev = db.query(Evidence).filter(Evidence.id == tr.evidence_id).first()
    if not ev:
        raise ValueError("Evidence not found.")

    tx_hash = None
    if tr.onchain_transfer_id is not None:
        bc_health = blockchain_service.check_health()
        if bc_health.get("connected") and bc_health.get("contracts_deployed"):
            if accept:
                tx_res = blockchain_service.accept_transfer(
                    tr.onchain_transfer_id, recipient.wallet_address, remarks or "Custody accepted"
                )
                fn_name = "acceptTransfer"
            else:
                tx_res = blockchain_service.reject_incoming_transfer(
                    tr.onchain_transfer_id, recipient.wallet_address, remarks or "Custody rejected"
                )
                fn_name = "rejectIncomingTransfer"
            tx_hash = tx_res["tx_hash"]
            db.add(
                BlockchainTransaction(
                    tx_hash=tx_hash,
                    contract_name="ChainOfCustody",
                    function_name=fn_name,
                    evidence_id=ev.id,
                    case_id=ev.case_id,
                    from_address=tx_res["from_address"],
                    block_number=tx_res["block_number"],
                    gas_used=tx_res["gas_used"],
                    status="confirmed",
                    payload_summary=json.dumps({"transfer": tr.transfer_code, "accepted": accept}),
                )
            )

    now = datetime.now(timezone.utc)
    tr.recipient_remarks = remarks
    tr.accept_tx_hash = tx_hash
    tr.completed_at = now

    if accept:
        tr.status = "accepted"
        # Update current custodian ONLY upon final acceptance
        ev.current_custodian_id = recipient.id
    else:
        tr.status = "rejected_recipient"

    db.add(
        TransferApproval(
            transfer_id=tr.id,
            approver_id=recipient.id,
            approver_role=recipient.role_name,
            decision="accepted" if accept else "rejected_recipient",
            remarks=remarks,
            tx_hash=tx_hash,
        )
    )
    db.add(
        CustodyEvent(
            event_code=_next_event_code(db, ev.id, ev.evidence_code),
            evidence_id=ev.id,
            event_type="TRANSFER_ACCEPTED" if accept else "TRANSFER_REJECTED_RECIPIENT",
            previous_custodian_id=tr.from_user_id,
            new_custodian_id=recipient.id if accept else tr.from_user_id,
            actor_id=recipient.id,
            actor_role=recipient.role_name,
            remarks=remarks or ("Custody accepted" if accept else "Custody rejected by recipient"),
            authorization_status="confirmed" if accept else "rejected",
            is_blockchain_event=1 if tx_hash else 0,
            blockchain_tx_hash=tx_hash,
            blockchain_status="confirmed" if tx_hash else "off_chain",
        )
    )

    notify_user(
        db,
        tr.from_user_id,
        event_type="transfer_completed" if accept else "transfer_rejected",
        title=f"Transfer {'Completed' if accept else 'Declined'}: {tr.transfer_code}",
        message=f"{recipient.full_name} {'accepted' if accept else 'rejected'} custody of {ev.evidence_code}.",
        severity="success" if accept else "warning",
        link_url=f"/evidence/{ev.id}",
    )
    notify_admins(
        db,
        event_type="transfer_completed" if accept else "transfer_rejected",
        title=f"Custody Update: {ev.evidence_code}",
        message=f"Transfer {tr.transfer_code} {'completed' if accept else 'declined'} by {recipient.full_name}.",
        severity="info",
        link_url="/admin/custody",
    )

    log_audit_event(
        db=db,
        actor=recipient,
        action="TRANSFER_ACCEPTED" if accept else "TRANSFER_REJECTED_RECIPIENT",
        resource_type="transfer",
        resource_id=tr.transfer_code,
        status="success",
        ip_address=ip_address,
        details=remarks,
        commit=False,
    )
    db.commit()
    db.refresh(tr)
    return tr

