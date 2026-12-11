from __future__ import annotations

import json
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.case import CaseAssignment
from app.models.custody import CustodyEvent
from app.models.evidence import Evidence
from app.models.transaction import BlockchainTransaction
from app.models.user import User
from app.models.verification import MerkleBatch, VerificationRecord
from app.services.audit_service import create_security_alert, log_audit_event
from app.services.blockchain_service import blockchain_service
from app.services.evidence_processing import retrieve_and_decrypt_evidence
from app.services.hashing import compute_sha256_bytes
from app.services.merkle_tree import compute_leaf_hash, generate_merkle_proof, verify_merkle_proof
from app.services.notification_service import notify_admins, notify_users


def _next_verification_code(db: Session) -> str:
    codes = [r[0] for r in db.query(VerificationRecord.verification_code).all()]
    max_num = 0
    for c in codes:
        digits = "".join(ch for ch in c if ch.isdigit())
        if digits:
            max_num = max(max_num, int(digits))
    return f"VER-{max_num + 1:03d}"


def validate_custody_chain(db: Session, evidence: Evidence) -> tuple[bool, str]:
    events = (
        db.query(CustodyEvent)
        .filter(CustodyEvent.evidence_id == evidence.id)
        .order_by(CustodyEvent.event_timestamp.asc(), CustodyEvent.id.asc())
        .all()
    )
    if not events:
        return False, "No custody events recorded."
    first_type = events[0].event_type.lower()
    if "registration" not in first_type and "registered" not in first_type and "collected" not in first_type:
        return False, "Initial registration custody event missing."

    # Check chronological monotonicity and latest accepted custodian match
    prev_ts = events[0].event_timestamp
    for ev in events[1:]:
        if ev.event_timestamp < prev_ts:
            return False, "Custody timeline timestamps are not chronological."
        prev_ts = ev.event_timestamp

    accepted_events = [e for e in events if e.event_type in ("TRANSFER_ACCEPTED", "transfer_accepted") and e.new_custodian_id]
    if accepted_events:
        last_recipient = accepted_events[-1].new_custodian_id
        if last_recipient != evidence.current_custodian_id:
            return False, "Latest accepted transfer custodian does not match current_custodian_id."

    return True, f"Validated {len(events)} chronological custody events."


def execute_court_verification(
    db: Session,
    *,
    officer: User,
    evidence: Evidence,
    notes: Optional[str] = None,
    ip_address: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Execute real multi-layer Court Verification:
      1. Retrieve encrypted evidence from IPFS / storage and decrypt with AES-256-GCM.
      2. Recompute SHA-256 of decrypted bytes and compare against registered hash.
      3. Check blockchain EvidenceRegistry commitment (when online/anchored).
      4. Validate chain of custody continuity.
      5. Compute and verify Merkle proof against MerkleBatch root.
      6. Determine exact verification outcome without masking incomplete checks.
    """
    registered_sha = evidence.sha256_hash.lower()
    computed_sha: Optional[str] = None
    ipfs_available = False
    hash_match = False
    blockchain_verified = False
    merkle_valid = False
    merkle_proof_payload: Dict[str, Any] = {}
    check_details: Dict[str, Any] = {}

    # 1 & 2: Retrieve from IPFS and decrypt
    try:
        plaintext, source_mode = retrieve_and_decrypt_evidence(db, evidence)
        ipfs_available = True
        computed_sha = compute_sha256_bytes(plaintext).lower()
        hash_match = computed_sha == registered_sha
        check_details["ipfs"] = {"available": True, "mode": source_mode, "cid": evidence.ipfs_cid}
        check_details["hash"] = {
            "registered": registered_sha,
            "computed": computed_sha,
            "match": hash_match,
        }
    except Exception as exc:
        check_details["ipfs"] = {"available": False, "error": str(exc), "cid": evidence.ipfs_cid}
        check_details["hash"] = {"registered": registered_sha, "computed": None, "match": False}

    # 3: Custody continuity check
    custody_valid, custody_msg = validate_custody_chain(db, evidence)
    check_details["custody"] = {"valid": custody_valid, "detail": custody_msg}

    # 4: Merkle proof verification
    batch = None
    if evidence.merkle_batch_id:
        batch = db.query(MerkleBatch).filter(MerkleBatch.batch_code == evidence.merkle_batch_id).first()
    if not batch:
        batch = (
            db.query(MerkleBatch)
            .filter(MerkleBatch.case_id == evidence.case_id)
            .order_by(MerkleBatch.id.desc())
            .first()
        )

    if batch and ipfs_available and computed_sha:
        try:
            leaves = json.loads(batch.leaves_json)
            proof_data = generate_merkle_proof(
                [
                    {
                        "evidence_code": item["evidence_code"],
                        "sha256": item["sha256"],
                        "ipfs_cid": item.get("ipfs_cid", ""),
                    }
                    for item in leaves
                ],
                evidence.evidence_code,
            )
            recomputed_leaf = compute_leaf_hash(
                evidence.evidence_code,
                computed_sha,
                evidence.ipfs_cid or "",
            )
            merkle_valid = verify_merkle_proof(proof_data["merkle_root"], recomputed_leaf, proof_data["proof"])
            onchain_merkle = blockchain_service.verify_merkle_proof_onchain(
                proof_data["merkle_root"], recomputed_leaf, proof_data["proof"]
            )
            merkle_proof_payload = {
                "batch_code": batch.batch_code,
                "merkle_root": proof_data["merkle_root"],
                "leaf_hash": recomputed_leaf,
                "proof": proof_data["proof"],
                "onchain_verified": onchain_merkle,
            }
            check_details["merkle"] = {"valid": merkle_valid, **merkle_proof_payload}
        except Exception as exc:
            check_details["merkle"] = {"valid": False, "error": str(exc)}
    else:
        check_details["merkle"] = {"valid": False, "error": "No Merkle batch or evidence unavailable."}

    # 5: Blockchain commitment verification
    onchain_res = blockchain_service.verify_evidence_onchain(evidence.evidence_code, computed_sha)
    if onchain_res.get("available") and onchain_res.get("exists"):
        blockchain_verified = bool(onchain_res.get("hash_match"))
        check_details["blockchain"] = onchain_res
    else:
        blockchain_verified = False
        check_details["blockchain"] = onchain_res

    # 6: Determine precise outcome
    if not ipfs_available:
        outcome = "Evidence Unavailable"
        summary_badge = "INCONCLUSIVE"
    elif not hash_match:
        outcome = "Hash Mismatch"
        summary_badge = "TAMPERED"
    elif not custody_valid:
        outcome = "Custody Validation Failed"
        summary_badge = "TAMPERED"
    elif not onchain_res.get("available") or not onchain_res.get("exists"):
        outcome = "Blockchain Record Unavailable"
        summary_badge = "INCONCLUSIVE"
    elif not blockchain_verified or not merkle_valid:
        outcome = "Verification Incomplete"
        summary_badge = "INCONCLUSIVE"
    else:
        outcome = "Integrity Verified"
        summary_badge = "VALID"

    # Optional on-chain verification log if node online and evidence exists on-chain
    ver_tx_hash = None
    if onchain_res.get("available") and onchain_res.get("exists") and computed_sha:
        try:
            tx_res = blockchain_service.record_verification(
                evidence_code=evidence.evidence_code,
                computed_sha256_hex=computed_sha,
                hash_match=hash_match,
                custody_valid=custody_valid,
                merkle_valid=merkle_valid,
                outcome=outcome,
                court_wallet=officer.wallet_address,
            )
            ver_tx_hash = tx_res["tx_hash"]
            db.add(
                BlockchainTransaction(
                    tx_hash=ver_tx_hash,
                    contract_name="EvidenceRegistry",
                    function_name="recordVerification",
                    evidence_id=evidence.id,
                    case_id=evidence.case_id,
                    from_address=tx_res["from_address"],
                    block_number=tx_res["block_number"],
                    gas_used=tx_res["gas_used"],
                    status="confirmed",
                    payload_summary=json.dumps({"evidence": evidence.evidence_code, "outcome": outcome}),
                )
            )
        except Exception:
            pass

    ver_code = _next_verification_code(db)
    record = VerificationRecord(
        verification_code=ver_code,
        evidence_id=evidence.id,
        officer_id=officer.id,
        registered_sha256=registered_sha,
        computed_sha256=computed_sha,
        hash_match=hash_match,
        blockchain_verified=blockchain_verified,
        custody_valid=custody_valid,
        merkle_valid=merkle_valid,
        ipfs_available=ipfs_available,
        outcome=outcome,
        summary_badge=summary_badge,
        notes=notes or f"Technical integrity verification completed ({outcome}). Does not constitute legal admissibility ruling.",
        blockchain_tx_hash=ver_tx_hash,
        merkle_proof_json=json.dumps(merkle_proof_payload) if merkle_proof_payload else None,
        is_synthetic=0,
    )
    db.add(record)

    # Append custody audit event for verification
    ev_count = db.query(CustodyEvent).filter(CustodyEvent.evidence_id == evidence.id).count()
    db.add(
        CustodyEvent(
            event_code=f"{evidence.evidence_code}-{ev_count + 1}",
            evidence_id=evidence.id,
            event_type="EVIDENCE_VERIFIED",
            previous_custodian_id=evidence.current_custodian_id,
            new_custodian_id=evidence.current_custodian_id,
            actor_id=officer.id,
            actor_role=officer.role_name,
            remarks=f"Court verification: {outcome} ({summary_badge})",
            authorization_status="confirmed",
            is_blockchain_event=1 if ver_tx_hash else 0,
            blockchain_tx_hash=ver_tx_hash,
            blockchain_status="confirmed" if ver_tx_hash else "off_chain",
        )
    )

    # Alert admins and case members if tampering detected
    if summary_badge == "TAMPERED":
        create_security_alert(
            db,
            alert_type="EVIDENCE_TAMPERING_DETECTED",
            title=f"Integrity Failure: {evidence.evidence_code}",
            description=f"Court verification {ver_code} flagged {evidence.evidence_code} as {outcome}.",
            severity="critical",
            related_user_id=officer.id,
            related_evidence_id=evidence.id,
        )
        notify_admins(
            db,
            event_type="integrity_failure",
            title=f"CRITICAL: Integrity Failure on {evidence.evidence_code}",
            message=f"Court Officer {officer.full_name} detected {outcome} during verification {ver_code}.",
            severity="error",
            link_url=f"/evidence/{evidence.id}",
        )
    else:
        assigned_ids = [
            r[0] for r in db.query(CaseAssignment.user_id).filter(CaseAssignment.case_id == evidence.case_id).all()
        ]
        notify_users(
            db,
            assigned_ids,
            event_type="evidence_verified",
            title=f"Verification Completed: {evidence.evidence_code}",
            message=f"{officer.full_name} recorded verification {ver_code}: {outcome} ({summary_badge}).",
            severity="success" if summary_badge == "VALID" else "warning",
            link_url=f"/evidence/{evidence.id}",
        )

    log_audit_event(
        db=db,
        actor=officer,
        action="COURT_VERIFICATION",
        resource_type="evidence",
        resource_id=evidence.evidence_code,
        status="success" if summary_badge == "VALID" else "failure",
        ip_address=ip_address,
        details=f"Outcome={outcome} ({summary_badge}), hash_match={hash_match}, blockchain={blockchain_verified}, merkle={merkle_valid}",
        commit=False,
    )

    db.commit()
    db.refresh(record)
    return {
        "record": record,
        "checks": check_details,
        "legal_disclaimer": "Technical integrity verification confirms cryptographic hash, storage, custody, and ledger consistency; it does not establish legal admissibility.",
    }

