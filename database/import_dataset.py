"""
Idempotent dataset importer for Forensic_Ledger_Dataset.zip fixtures.
Follows datasets/README.txt import order:
  users -> cases -> case_assignments -> evidence -> custody_events -> transfers -> verifications
"""
from __future__ import annotations

import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models.case import Case, CaseAssignment
from app.models.custody import CustodyEvent
from app.models.evidence import Evidence, EvidenceMetadata, EvidenceStorageRef
from app.models.role import Role
from app.models.transaction import BlockchainTransaction
from app.models.transfer import TransferRequest
from app.models.user import User
from app.models.verification import MerkleBatch, VerificationRecord
from app.security.password_hashing import hash_password
from app.services.blockchain_service import blockchain_service
from app.services.encryption import encrypt_stream_aes256_gcm
from app.services.hashing import compute_sha256_file
from app.services.ipfs_service import ipfs_service
from app.services.key_management import generate_data_encryption_key, wrap_dek
from app.services.merkle_tree import build_merkle_tree
from app.services.role_management import seed_roles_and_permissions

DATASETS_DIR = ROOT_DIR / "datasets"

DEMO_PASSWORDS = {
    "U001": "Admin@Forensic2026!",
    "U002": "Officer@Forensic2026!",
    "U003": "Custodian1@Forensic2026!",
    "U004": "Custodian2@Forensic2026!",
    "U005": "Court@Forensic2026!",
}

DEMO_DEPARTMENTS = {
    "Administrator": "Forensic Administration",
    "Evidence Officer": "Cyber Crime Investigation Unit",
    "Authorized Custodian": "Digital Evidence Vault",
    "Court Officer": "Judicial Forensics Review Board",
}


def _load_deployment_wallets() -> Dict[str, str]:
    dep_path = ROOT_DIR / "blockchain" / "deployments" / "localhost.json"
    if not dep_path.exists():
        return {}
    try:
        data = json.loads(dep_path.read_text(encoding="utf-8"))
        accounts = data.get("roleAccounts", {})
        return {
            "U001": accounts.get("admin", ""),
            "U002": accounts.get("evidenceOfficer", ""),
            "U003": accounts.get("custodian1", ""),
            "U004": accounts.get("custodian2", ""),
            "U005": accounts.get("courtOfficer", ""),
        }
    except Exception:
        return {}


def import_all(anchor_blockchain_if_online: bool = True) -> Dict[str, int]:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    counts = {"users": 0, "cases": 0, "assignments": 0, "evidence": 0, "custody": 0, "transfers": 0, "verifications": 0}

    try:
        seed_roles_and_permissions(db)
        wallets = _load_deployment_wallets()
        roles_by_name = {r.name: r for r in db.query(Role).all()}

        # 1. Users
        user_by_code: Dict[str, User] = {}
        with (DATASETS_DIR / "users.csv").open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                code = row["user_id"].strip()
                existing = db.query(User).filter(User.user_code == code).first()
                if not existing:
                    role_name = row["role"].strip()
                    role_obj = roles_by_name.get(role_name)
                    u = User(
                        user_code=code,
                        full_name=row["name"].strip(),
                        email=row["email"].strip().lower(),
                        phone_number="+91-90000000" + code[-2:],
                        department=DEMO_DEPARTMENTS.get(role_name, "Digital Forensics"),
                        employee_id=f"EMP-{code}",
                        password_hash=hash_password(DEMO_PASSWORDS.get(code, "Forensic@2026!")),
                        role_id=role_obj.id if role_obj else None,
                        role_name=role_name,
                        status=row["status"].strip(),
                        is_active=True,
                        wallet_address=wallets.get(code) or None,
                    )
                    db.add(u)
                    db.flush()
                    user_by_code[code] = u
                    counts["users"] += 1
                else:
                    if not existing.wallet_address and wallets.get(code):
                        existing.wallet_address = wallets[code]
                    user_by_code[code] = existing

        # 2. Cases
        case_by_code: Dict[str, Case] = {}
        with (DATASETS_DIR / "cases.csv").open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                code = row["case_id"].strip()
                existing = db.query(Case).filter(Case.case_code == code).first()
                if not existing:
                    creator = user_by_code[row["created_by"].strip()]
                    c = Case(
                        case_code=code,
                        title=row["title"].strip(),
                        description=f"Synthetic forensic development case: {row['title'].strip()}",
                        category="Simulated Incident",
                        department="Cyber Crime Investigation Unit",
                        priority="medium",
                        status=row["status"].strip(),
                        is_synthetic=1,
                        created_by=creator.id,
                    )
                    db.add(c)
                    db.flush()
                    case_by_code[code] = c
                    counts["cases"] += 1
                else:
                    case_by_code[code] = existing

        # 3. Case Assignments
        with (DATASETS_DIR / "case_assignments.csv").open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                c = case_by_code[row["case_id"].strip()]
                u = user_by_code[row["user_id"].strip()]
                exists = (
                    db.query(CaseAssignment)
                    .filter(CaseAssignment.case_id == c.id, CaseAssignment.user_id == u.id)
                    .first()
                )
                if not exists:
                    db.add(
                        CaseAssignment(
                            case_id=c.id,
                            user_id=u.id,
                            assigned_role=u.role_name,
                            assigned_by=user_by_code["U001"].id,
                        )
                    )
                    counts["assignments"] += 1
        db.flush()

        # 4. Evidence (encrypt plaintext inputs with AES-256-GCM + store in IPFS)
        bc_health = blockchain_service.check_health() if anchor_blockchain_if_online else {"connected": False}
        bc_ready = bool(bc_health.get("connected") and bc_health.get("contracts_deployed"))
        enc_dir = settings.storage_path / "encrypted_evidence"
        enc_dir.mkdir(parents=True, exist_ok=True)

        evidence_by_code: Dict[str, Evidence] = {}
        case_items_for_merkle: Dict[int, list] = {}

        with (DATASETS_DIR / "evidence.csv").open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                ev_code = row["evidence_id"].strip()
                c = case_by_code[row["case_id"].strip()]
                custodian = user_by_code[row["current_custodian"].strip()]
                filename = row["filename"].strip()
                src_file = DATASETS_DIR / "evidence_files" / filename
                existing = db.query(Evidence).filter(Evidence.evidence_code == ev_code).first()

                if not existing:
                    sha_hex = compute_sha256_file(src_file)
                    if sha_hex.lower() != row["sha256"].strip().lower():
                        raise ValueError(f"SHA-256 mismatch on fixture {src_file}")

                    enc_file = enc_dir / f"{ev_code}.enc"
                    dek = generate_data_encryption_key()
                    wrapped_dek = wrap_dek(dek, ev_code)
                    with src_file.open("rb") as f_in:
                        nonce_b64, ct_size = encrypt_stream_aes256_gcm(f_in, enc_file, dek, ev_code)
                    ct_sha256 = compute_sha256_file(enc_file)
                    ipfs_cid, storage_mode = ipfs_service.add_encrypted_bytes(enc_file.read_bytes(), filename)

                    ev = Evidence(
                        evidence_code=ev_code,
                        case_id=c.id,
                        title=f"Synthetic Artifact {ev_code}",
                        description="Synthetic plaintext forensic fixture encrypted into AES-256-GCM & IPFS.",
                        category="System Log",
                        original_filename=filename,
                        file_type="txt",
                        file_size=src_file.stat().st_size,
                        sha256_hash=sha_hex,
                        ipfs_cid=ipfs_cid,
                        blockchain_tx_hash=None,
                        blockchain_confirmed=0,
                        status=row["status"].strip(),
                        is_synthetic=1,
                        registered_by=user_by_code["U003"].id,
                        current_custodian_id=custodian.id,
                    )
                    db.add(ev)
                    db.flush()

                    db.add(
                        EvidenceMetadata(
                            evidence_id=ev.id,
                            collection_time="2026-12-01T09:00:00Z",
                            collection_location="Synthetic Lab Environment",
                            source_device="Fixture Generator",
                            collector_name=user_by_code["U003"].full_name,
                            mime_type="text/plain",
                            additional_notes="Synthetic development fixture from Forensic_Ledger_Dataset.zip",
                        )
                    )
                    db.add(
                        EvidenceStorageRef(
                            evidence_id=ev.id,
                            encryption_algorithm="AES-256-GCM",
                            nonce_b64=nonce_b64,
                            wrapped_dek_b64=wrapped_dek,
                            key_version="v1",
                            ciphertext_sha256=ct_sha256,
                            ciphertext_size=ct_size,
                            local_encrypted_path=str(enc_file),
                            ipfs_cid=ipfs_cid,
                            ipfs_pinned=1 if storage_mode == "kubo_ipfs" else 0,
                            storage_mode=storage_mode,
                        )
                    )
                    evidence_by_code[ev_code] = ev
                    counts["evidence"] += 1
                else:
                    evidence_by_code[ev_code] = existing

                ev_obj = evidence_by_code[ev_code]
                case_items_for_merkle.setdefault(c.id, []).append(
                    {
                        "evidence_code": ev_obj.evidence_code,
                        "sha256": ev_obj.sha256_hash,
                        "ipfs_cid": ev_obj.ipfs_cid or "",
                    }
                )

        # Build Merkle batches per case & optionally anchor on local Hardhat blockchain
        for case_id, items in case_items_for_merkle.items():
            case_obj = db.query(Case).filter(Case.id == case_id).first()
            batch_code = f"MB-{case_obj.case_code}-SEED"
            tree = build_merkle_tree(items)
            merkle_root = tree["merkle_root"]

            batch = db.query(MerkleBatch).filter(MerkleBatch.batch_code == batch_code).first()
            if not batch:
                merkle_tx_hash = None
                if bc_ready:
                    try:
                        m_res = blockchain_service.register_merkle_root(
                            batch_code=batch_code,
                            case_code=case_obj.case_code,
                            merkle_root_hex=merkle_root,
                            leaf_count=tree["leaf_count"],
                        )
                        merkle_tx_hash = m_res["tx_hash"]
                    except Exception:
                        merkle_tx_hash = None

                batch = MerkleBatch(
                    batch_code=batch_code,
                    case_id=case_id,
                    merkle_root=merkle_root[2:],
                    leaf_count=tree["leaf_count"],
                    leaves_json=json.dumps(tree["leaves"]),
                    blockchain_tx_hash=merkle_tx_hash,
                    blockchain_confirmed=bool(merkle_tx_hash),
                    created_by=user_by_code["U001"].id,
                )
                db.add(batch)

            for item in items:
                ev_obj = evidence_by_code[item["evidence_code"]]
                ev_obj.merkle_root = merkle_root[2:]
                ev_obj.merkle_batch_id = batch_code
                if bc_ready and not ev_obj.blockchain_tx_hash:
                    try:
                        tx_res = blockchain_service.register_evidence(
                            evidence_code=ev_obj.evidence_code,
                            case_code=case_obj.case_code,
                            sha256_hex=ev_obj.sha256_hash,
                            ipfs_cid=ev_obj.ipfs_cid or "",
                            merkle_root_hex=merkle_root,
                            custodian_wallet=ev_obj.current_custodian.wallet_address if ev_obj.current_custodian else None,
                        )
                        ev_obj.blockchain_tx_hash = tx_res["tx_hash"]
                        ev_obj.blockchain_confirmed = 1
                        ev_obj.status = "registered"
                        db.add(
                            BlockchainTransaction(
                                tx_hash=tx_res["tx_hash"],
                                contract_name="EvidenceRegistry",
                                function_name="registerEvidence",
                                evidence_id=ev_obj.id,
                                case_id=case_id,
                                from_address=tx_res["from_address"],
                                block_number=tx_res["block_number"],
                                gas_used=tx_res["gas_used"],
                                status="confirmed",
                                payload_summary=json.dumps({"evidence": ev_obj.evidence_code, "seed": True}),
                            )
                        )
                    except Exception:
                        pass

        # 5. Custody Events
        with (DATASETS_DIR / "custody_events.csv").open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                event_code = row["event_id"].strip()
                if db.query(CustodyEvent).filter(CustodyEvent.event_code == event_code).first():
                    continue
                ev_obj = evidence_by_code[row["evidence_id"].strip()]
                actor = user_by_code[row["actor"].strip()]
                ts = datetime.fromisoformat(row["timestamp"].strip().replace("Z", "+00:00"))
                db.add(
                    CustodyEvent(
                        event_code=event_code,
                        evidence_id=ev_obj.id,
                        event_type=row["event"].strip(),
                        previous_custodian_id=user_by_code["U003"].id if "transfer" in row["event"] else None,
                        new_custodian_id=actor.id if row["event"] in ("local_registration", "transfer_accepted") else None,
                        actor_id=actor.id,
                        actor_role=actor.role_name,
                        remarks="Imported simulated custody fixture event",
                        authorization_status="confirmed",
                        is_blockchain_event=0,
                        blockchain_tx_hash=None,
                        blockchain_status="simulated",
                        event_timestamp=ts,
                    )
                )
                counts["custody"] += 1

        # 6. Transfers
        with (DATASETS_DIR / "transfers.csv").open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                t_code = row["transfer_id"].strip()
                if db.query(TransferRequest).filter(TransferRequest.transfer_code == t_code).first():
                    continue
                ev_obj = evidence_by_code[row["evidence_id"].strip()]
                from_u = user_by_code[row["from_user"].strip()]
                to_u = user_by_code[row["to_user"].strip()]
                app_u = user_by_code[row["approved_by"].strip()]
                db.add(
                    TransferRequest(
                        transfer_code=t_code,
                        evidence_id=ev_obj.id,
                        from_user_id=from_u.id,
                        to_user_id=to_u.id,
                        approved_by_id=app_u.id,
                        reason="Synthetic custody transfer fixture",
                        status=row["status"].strip(),
                        completed_at=datetime(2026, 12, 1, 13, 0, tzinfo=timezone.utc),
                    )
                )
                counts["transfers"] += 1

        # 7. Verifications
        with (DATASETS_DIR / "verifications.csv").open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                v_code = row["verification_id"].strip()
                if db.query(VerificationRecord).filter(VerificationRecord.verification_code == v_code).first():
                    continue
                ev_obj = evidence_by_code[row["evidence_id"].strip()]
                officer = user_by_code[row["officer"].strip()]
                bc_ver = row["blockchain_verified"].strip().lower() == "true"
                db.add(
                    VerificationRecord(
                        verification_code=v_code,
                        evidence_id=ev_obj.id,
                        officer_id=officer.id,
                        registered_sha256=ev_obj.sha256_hash,
                        computed_sha256=row["computed_sha256"].strip(),
                        hash_match=row["result"].strip() == "hash_match",
                        blockchain_verified=bc_ver,
                        custody_valid=True,
                        merkle_valid=True,
                        ipfs_available=True,
                        outcome="Integrity Verified" if bc_ver else "Blockchain Record Unavailable",
                        summary_badge="VALID" if bc_ver else "INCONCLUSIVE",
                        notes="Imported synthetic verification fixture (hash match recorded; blockchain_verified=False in CSV).",
                        is_synthetic=1,
                    )
                )
                counts["verifications"] += 1

        db.commit()
        return counts
    finally:
        db.close()


if __name__ == "__main__":
    summary = import_all(anchor_blockchain_if_online=True)
    print("Dataset import completed:", summary)

