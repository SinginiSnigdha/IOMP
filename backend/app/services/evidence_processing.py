from __future__ import annotations

import json
import shutil
import tempfile
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.config import settings
from app.models.case import Case, CaseAssignment
from app.models.custody import CustodyEvent
from app.models.evidence import Evidence, EvidenceMetadata, EvidenceStorageRef
from app.models.transaction import BlockchainTransaction
from app.models.user import User
from app.models.verification import MerkleBatch
from app.security.file_validation import validate_upload_file
from app.services.audit_service import log_audit_event
from app.services.blockchain_service import blockchain_service
from app.services.encryption import decrypt_bytes_aes256_gcm, encrypt_stream_aes256_gcm
from app.services.hashing import compute_sha256_file, compute_sha256_stream
from app.services.ipfs_service import ipfs_service
from app.services.key_management import generate_data_encryption_key, unwrap_dek, wrap_dek
from app.services.merkle_tree import build_merkle_tree
from app.services.notification_service import notify_users


def next_evidence_code(db: Session) -> str:
    existing_codes = [row[0] for row in db.query(Evidence.evidence_code).all()]
    max_num = 0
    for code in existing_codes:
        digits = "".join(ch for ch in code if ch.isdigit())
        if digits:
            max_num = max(max_num, int(digits))
    return f"EV{max_num + 1:03d}"


def process_and_register_evidence(
    db: Session,
    *,
    actor: User,
    case: Case,
    upload_file: UploadFile,
    title: str,
    description: str,
    category: str,
    collection_time: Optional[str] = None,
    collection_location: Optional[str] = None,
    source_device: Optional[str] = None,
    collector_name: Optional[str] = None,
    additional_notes: Optional[str] = None,
    ip_address: Optional[str] = None,
    require_blockchain: bool = True,
) -> Dict[str, Any]:
    """
    Execute the full 12-step forensic evidence pipeline safely.
    Cleans up temporary and partial artifacts if any mandatory step fails.
    """
    temp_dir = settings.storage_path / "temporary_uploads"
    temp_dir.mkdir(parents=True, exist_ok=True)
    enc_dir = settings.storage_path / "encrypted_evidence"
    enc_dir.mkdir(parents=True, exist_ok=True)

    evidence_code = next_evidence_code(db)
    temp_file = temp_dir / f"{evidence_code}_{Path(upload_file.filename or 'upload.bin').name}"
    enc_file = enc_dir / f"{evidence_code}.enc"

    steps = []

    try:
        # Step 1: Stream upload to temporary file (treating bytes as untrusted)
        upload_file.file.seek(0)
        with temp_file.open("wb") as out:
            shutil.copyfileobj(upload_file.file, out, length=1024 * 1024)

        file_size = temp_file.stat().st_size
        ok, clean_name, file_ext = validate_upload_file(
            upload_file.filename or "evidence.bin",
            file_size,
            settings.MAX_UPLOAD_SIZE_MB,
        )
        if not ok:
            raise ValueError(clean_name if clean_name.startswith("Unsupported") else file_ext)
        steps.append({"step": "File validation", "status": "complete", "detail": f"{clean_name} ({file_size} bytes)"})

        # Step 2-3: Stream SHA-256 of original plaintext bytes
        with temp_file.open("rb") as f_in:
            sha256_hash, verified_size = compute_sha256_stream(f_in)
        steps.append({"step": "SHA-256 original file hash", "status": "complete", "detail": sha256_hash})

        # Step 4-5: Generate per-evidence 256-bit DEK, wrap with KEK, and AES-256-GCM stream-encrypt
        dek = generate_data_encryption_key()
        wrapped_dek = wrap_dek(dek, evidence_code)
        with temp_file.open("rb") as f_in:
            nonce_b64, ciphertext_size = encrypt_stream_aes256_gcm(f_in, enc_file, dek, evidence_code)
        ciphertext_sha256 = compute_sha256_file(enc_file)
        steps.append({"step": "AES-256-GCM encryption", "status": "complete", "detail": f"Encrypted ({ciphertext_size} bytes)"})

        # Step 6-7: Upload encrypted ciphertext to IPFS and obtain real CID
        enc_bytes = enc_file.read_bytes()
        ipfs_cid, storage_mode = ipfs_service.add_encrypted_bytes(enc_bytes, clean_name)
        steps.append({"step": "Encrypted IPFS upload", "status": "complete", "detail": f"{ipfs_cid} ({storage_mode})"})

        # Step 8: Compute deterministic Merkle root for this case (including existing case evidence + new item)
        existing_case_items = (
            db.query(Evidence)
            .filter(Evidence.case_id == case.id, Evidence.ipfs_cid.isnot(None))
            .all()
        )
        batch_items = [
            {
                "evidence_code": ev.evidence_code,
                "sha256": ev.sha256_hash,
                "ipfs_cid": ev.ipfs_cid or "",
            }
            for ev in existing_case_items
        ]
        batch_items.append({"evidence_code": evidence_code, "sha256": sha256_hash, "ipfs_cid": ipfs_cid})
        merkle_tree = build_merkle_tree(batch_items)
        merkle_root = merkle_tree["merkle_root"]
        batch_code = f"MB-{case.case_code}-{len(batch_items):03d}"
        steps.append({"step": "Merkle root generation", "status": "complete", "detail": merkle_root})

        # Step 9: Register commitment on Ethereum smart contract
        tx_hash = None
        block_number = None
        gas_used = None
        from_address = actor.wallet_address or ""
        blockchain_confirmed = 0

        bc_health = blockchain_service.check_health()
        if bc_health.get("connected") and bc_health.get("contracts_deployed"):
            tx_res = blockchain_service.register_evidence(
                evidence_code=evidence_code,
                case_code=case.case_code,
                sha256_hex=sha256_hash,
                ipfs_cid=ipfs_cid,
                merkle_root_hex=merkle_root,
                custodian_wallet=actor.wallet_address,
            )
            tx_hash = tx_res["tx_hash"]
            block_number = tx_res["block_number"]
            gas_used = tx_res["gas_used"]
            from_address = tx_res["from_address"]
            blockchain_confirmed = 1

            # Also anchor the Merkle batch root on-chain
            merkle_tx = blockchain_service.register_merkle_root(
                batch_code=batch_code,
                case_code=case.case_code,
                merkle_root_hex=merkle_root,
                leaf_count=merkle_tree["leaf_count"],
                signer_wallet=actor.wallet_address,
            )
            steps.append({"step": "Ethereum smart contract registration", "status": "complete", "detail": tx_hash})
        else:
            if require_blockchain and settings.APP_ENV == "production":
                raise RuntimeError("Blockchain node is offline; cannot complete evidence registration.")
            merkle_tx = None
            steps.append({
                "step": "Ethereum smart contract registration",
                "status": "pending",
                "detail": "Hardhat node offline — stored locally with null blockchain_tx (not simulated)",
            })

        # Step 10-11: Persist Evidence, Metadata, StorageRef, MerkleBatch, CustodyEvent, Transaction atomically
        ev = Evidence(
            evidence_code=evidence_code,
            case_id=case.id,
            title=title,
            description=description,
            category=category,
            original_filename=clean_name,
            file_type=file_ext,
            file_size=verified_size,
            sha256_hash=sha256_hash,
            ipfs_cid=ipfs_cid,
            merkle_root=merkle_root[2:] if merkle_root.startswith("0x") else merkle_root,
            merkle_batch_id=batch_code,
            blockchain_tx_hash=tx_hash,
            blockchain_confirmed=blockchain_confirmed,
            status="registered" if blockchain_confirmed else "awaiting_blockchain",
            is_synthetic=0,
            registered_by=actor.id,
            current_custodian_id=actor.id,
        )
        db.add(ev)
        db.flush()

        db.add(
            EvidenceMetadata(
                evidence_id=ev.id,
                collection_time=collection_time,
                collection_location=collection_location,
                source_device=source_device,
                collector_name=collector_name or actor.full_name,
                mime_type=upload_file.content_type or "application/octet-stream",
                additional_notes=additional_notes,
            )
        )
        db.add(
            EvidenceStorageRef(
                evidence_id=ev.id,
                encryption_algorithm="AES-256-GCM",
                nonce_b64=nonce_b64,
                wrapped_dek_b64=wrapped_dek,
                key_version="v1",
                ciphertext_sha256=ciphertext_sha256,
                ciphertext_size=ciphertext_size,
                local_encrypted_path=str(enc_file),
                ipfs_cid=ipfs_cid,
                ipfs_pinned=1 if storage_mode == "kubo_ipfs" else 0,
                storage_mode=storage_mode,
            )
        )
        db.add(
            MerkleBatch(
                batch_code=batch_code,
                case_id=case.id,
                merkle_root=merkle_root[2:] if merkle_root.startswith("0x") else merkle_root,
                leaf_count=merkle_tree["leaf_count"],
                leaves_json=json.dumps(merkle_tree["leaves"]),
                blockchain_tx_hash=merkle_tx["tx_hash"] if merkle_tx else None,
                blockchain_confirmed=bool(merkle_tx),
                created_by=actor.id,
            )
        )
        db.add(
            CustodyEvent(
                event_code=f"{evidence_code}-1",
                evidence_id=ev.id,
                event_type="EVIDENCE_REGISTERED",
                previous_custodian_id=None,
                new_custodian_id=actor.id,
                actor_id=actor.id,
                actor_role=actor.role_name,
                remarks=f"Evidence acquired and registered ({clean_name})",
                authorization_status="confirmed",
                is_blockchain_event=blockchain_confirmed,
                blockchain_tx_hash=tx_hash,
                blockchain_status="confirmed" if blockchain_confirmed else "off_chain",
            )
        )
        if tx_hash:
            db.add(
                BlockchainTransaction(
                    tx_hash=tx_hash,
                    contract_name="EvidenceRegistry",
                    function_name="registerEvidence",
                    evidence_id=ev.id,
                    case_id=case.id,
                    from_address=from_address,
                    block_number=block_number,
                    gas_used=gas_used,
                    status="confirmed",
                    payload_summary=json.dumps({"evidence_code": evidence_code, "ipfs_cid": ipfs_cid, "sha256": sha256_hash}),
                )
            )
        if merkle_tx:
            db.add(
                BlockchainTransaction(
                    tx_hash=merkle_tx["tx_hash"],
                    contract_name="MerkleVerification",
                    function_name="registerMerkleRoot",
                    evidence_id=ev.id,
                    case_id=case.id,
                    from_address=merkle_tx["from_address"],
                    block_number=merkle_tx["block_number"],
                    gas_used=merkle_tx["gas_used"],
                    status="confirmed",
                    payload_summary=json.dumps({"batch_code": batch_code, "merkle_root": merkle_root}),
                )
            )

        # Notify assigned case members
        assigned_user_ids = [
            row[0]
            for row in db.query(CaseAssignment.user_id).filter(CaseAssignment.case_id == case.id).all()
        ]
        notify_users(
            db,
            assigned_user_ids,
            event_type="evidence_registered",
            title=f"New Evidence Registered: {evidence_code}",
            message=f"{actor.full_name} registered {clean_name} in case {case.case_code}.",
            severity="success",
            link_url=f"/evidence/{ev.id}",
        )

        log_audit_event(
            db=db,
            actor=actor,
            action="EVIDENCE_REGISTERED",
            resource_type="evidence",
            resource_id=evidence_code,
            status="success",
            ip_address=ip_address,
            details=f"Registered {clean_name} (CID={ipfs_cid}, SHA256={sha256_hash[:16]}...)",
            commit=False,
        )

        db.commit()
        db.refresh(ev)

        return {
            "evidence": ev,
            "steps": steps,
            "storage_mode": storage_mode,
        }
    except Exception:
        db.rollback()
        if enc_file.exists():
            enc_file.unlink(missing_ok=True)
        raise
    finally:
        if temp_file.exists():
            temp_file.unlink(missing_ok=True)


def retrieve_and_decrypt_evidence(db: Session, evidence: Evidence) -> tuple[bytes, str]:
    """
    Fetch encrypted evidence bytes from IPFS (or verified local CID store) and decrypt with AES-256-GCM.
    Returns (plaintext_bytes, source_mode).
    """
    ref = evidence.storage_ref
    if not ref:
        raise FileNotFoundError("No encrypted storage reference found for this evidence.")

    enc_bytes = ipfs_service.fetch_encrypted_bytes(
        evidence.ipfs_cid or "",
        Path(ref.local_encrypted_path) if ref.local_encrypted_path else None,
    )
    if enc_bytes is None:
        raise FileNotFoundError("Encrypted evidence bytes are unavailable in IPFS and local storage.")

    dek = unwrap_dek(ref.wrapped_dek_b64, evidence.evidence_code)
    plaintext = decrypt_bytes_aes256_gcm(enc_bytes, dek, evidence.evidence_code)
    return plaintext, ref.storage_mode

