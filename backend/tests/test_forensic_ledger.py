from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
sys.path.insert(0, str(BACKEND_DIR))

# Use isolated test DB & storage so dev DB is untouched
os.environ["DATABASE_URL"] = f"sqlite:///{(BACKEND_DIR / 'test_forensic_ledger.db').as_posix()}"
os.environ["STORAGE_ROOT"] = str(BACKEND_DIR / "test_storage")

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models.case import Case, CaseAssignment  # noqa: E402
from app.models.evidence import Evidence  # noqa: E402
from app.models.user import User  # noqa: E402
from app.services.encryption import encrypt_stream_aes256_gcm, decrypt_bytes_aes256_gcm  # noqa: E402
from app.services.hashing import compute_sha256_bytes  # noqa: E402
from app.services.key_management import generate_data_encryption_key  # noqa: E402
from app.services.merkle_tree import build_merkle_tree, generate_merkle_proof, verify_merkle_proof  # noqa: E402
from app.services.role_management import ensure_bootstrap_admin  # noqa: E402


@pytest.fixture(scope="module")
def client():
    db_file = BACKEND_DIR / "test_forensic_ledger.db"
    if db_file.exists():
        db_file.unlink()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    ensure_bootstrap_admin(db)
    db.close()

    with TestClient(app) as c:
        yield c

    engine.dispose()
    if db_file.exists():
        db_file.unlink()


def _login(client: TestClient, identifier: str, password: str) -> str:
    res = client.post("/api/v1/auth/login", json={"identifier": identifier, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def _register_and_approve(
    client: TestClient,
    admin_token: str,
    full_name: str,
    email: str,
    emp_id: str,
    requested_role: str,
    password: str = "StrongPass@2026!",
) -> dict:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "phone_number": "+91-9876543210",
            "department": "Cyber Forensics",
            "employee_id": emp_id,
            "requested_role": requested_role,
            "password": password,
            "confirm_password": password,
        },
    )
    assert reg.status_code == 201, reg.text
    req_code = reg.json()["request_code"]

    # Pending account MUST be blocked from logging in
    pending_login = client.post("/api/v1/auth/login", json={"identifier": email, "password": password})
    assert pending_login.status_code == 403

    reqs = client.get("/api/v1/admin/registrations", headers={"Authorization": f"Bearer {admin_token}"}).json()["items"]
    target = next(r for r in reqs if r["request_code"] == req_code)

    rev = client.post(
        f"/api/v1/admin/registrations/{target['id']}/review",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"approved": True, "assigned_role": requested_role, "review_notes": "Verified"},
    )
    assert rev.status_code == 200, rev.text
    return {"email": email, "password": password, "user_code": reg.json()["user_code"]}


def test_crypto_and_merkle_primitives(tmp_path):
    plaintext = b"Forensic disk sector header sample bytes 0xDEADBEEF"
    src = tmp_path / "sample.bin"
    enc = tmp_path / "sample.enc"
    src.write_bytes(plaintext)

    dek = generate_data_encryption_key()
    with src.open("rb") as f:
        _, ct_size = encrypt_stream_aes256_gcm(f, enc, dek, "EV-TEST")
    assert ct_size > len(plaintext)
    recovered = decrypt_bytes_aes256_gcm(enc.read_bytes(), dek, "EV-TEST")
    assert recovered == plaintext

    items = [
        {"evidence_code": "EV001", "sha256": compute_sha256_bytes(b"a"), "ipfs_cid": "bafkreiaaa"},
        {"evidence_code": "EV002", "sha256": compute_sha256_bytes(b"b"), "ipfs_cid": "bafkreibb"},
        {"evidence_code": "EV003", "sha256": compute_sha256_bytes(b"c"), "ipfs_cid": "bafkreicc"},
    ]
    tree = build_merkle_tree(items)
    proof = generate_merkle_proof(items, "EV002")
    assert verify_merkle_proof(tree["merkle_root"], proof["leaf_hash"], proof["proof"]) is True
    assert verify_merkle_proof(tree["merkle_root"], "0x" + "00" * 32, proof["proof"]) is False


def test_end_to_end_rbac_custody_verification_and_tampering(client: TestClient):
    # 1. Self-registration cannot request Administrator
    bad_reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Attacker",
            "email": "attacker@example.test",
            "phone_number": "9999999999",
            "department": "External",
            "employee_id": "EMP-BAD",
            "requested_role": "Administrator",
            "password": "Password@123",
            "confirm_password": "Password@123",
        },
    )
    assert bad_reg.status_code == 400

    # 2. Bootstrap Admin logs in & approves 4 users across the roles
    admin_token = _login(client, "demo.admin@example.test", "Admin@Forensic2026!")

    officer = _register_and_approve(client, admin_token, "Officer One", "officer1@example.test", "EMP-OFF-1", "Evidence Officer")
    cust1 = _register_and_approve(client, admin_token, "Custodian A", "cust1@example.test", "EMP-CUS-1", "Authorized Custodian")
    cust2 = _register_and_approve(client, admin_token, "Custodian B", "cust2@example.test", "EMP-CUS-2", "Authorized Custodian")
    court = _register_and_approve(client, admin_token, "Court Judge", "court1@example.test", "EMP-CRT-1", "Court Officer")

    officer_token = _login(client, officer["email"], officer["password"])
    cust1_token = _login(client, cust1["email"], cust1["password"])
    cust2_token = _login(client, cust2["email"], cust2["password"])
    court_token = _login(client, court["email"], court["password"])

    # Lookup user IDs
    users = client.get("/api/v1/admin/users", headers={"Authorization": f"Bearer {admin_token}"}).json()["items"]
    uid_map = {u["email"]: u["id"] for u in users}

    # 3. Admin creates Case 1 (assigned to all 4) and Case 2 (unassigned to officer/cust1)
    c1 = client.post(
        "/api/v1/cases",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "title": "Ransomware Server Intrusion",
            "description": "Production logs and PCAP capture",
            "category": "Network Intrusion",
            "department": "Cyber Forensics",
            "priority": "high",
            "assigned_user_ids": [uid_map[officer["email"]], uid_map[cust1["email"]], uid_map[cust2["email"]], uid_map[court["email"]]],
        },
    )
    assert c1.status_code == 201, c1.text
    case1_id = c1.json()["id"]

    c2 = client.post(
        "/api/v1/cases",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"title": "Restricted Case Two", "assigned_user_ids": []},
    )
    assert c2.status_code == 201
    case2_id = c2.json()["id"]

    # Case-scoped access denial
    unassigned_case_res = client.get(f"/api/v1/cases/{case2_id}", headers={"Authorization": f"Bearer {cust1_token}"})
    assert unassigned_case_res.status_code == 403

    # 4. Evidence Officer MUST be strictly read-only even via direct API calls
    officer_upload = client.post(
        "/api/v1/evidence/upload",
        headers={"Authorization": f"Bearer {officer_token}"},
        data={"case_id": str(case1_id), "title": "Illegal Upload"},
        files={"file": ("illegal.txt", b"illegal", "text/plain")},
    )
    assert officer_upload.status_code == 403

    officer_create_case = client.post(
        "/api/v1/cases",
        headers={"Authorization": f"Bearer {officer_token}"},
        json={"title": "Illegal Case"},
    )
    assert officer_create_case.status_code == 403

    officer_report = client.post(
        "/api/v1/reports/generate",
        headers={"Authorization": f"Bearer {officer_token}"},
        json={"report_type": "Case Summary Report", "case_id": case1_id},
    )
    assert officer_report.status_code == 403

    # 5. Custodian 1 uploads real evidence file
    sample_content = b"2026-12-11T10:00:00Z SRC=10.0.0.5 DST=192.168.1.50 PROTO=TCP FLAG=SYN\n"
    expected_sha = compute_sha256_bytes(sample_content)
    up_res = client.post(
        "/api/v1/evidence/upload",
        headers={"Authorization": f"Bearer {cust1_token}"},
        data={
            "case_id": str(case1_id),
            "title": "Firewall Alert Log",
            "category": "System Log",
            "description": "Captured IDS alert log",
            "source_device": "FW-CORE-01",
        },
        files={"file": ("fw_alerts.log", sample_content, "text/plain")},
    )
    assert up_res.status_code == 201, up_res.text
    ev_data = up_res.json()["evidence"]
    ev_id = ev_data["id"]
    assert ev_data["sha256_hash"] == expected_sha
    assert ev_data["ipfs_cid"].startswith("b")

    # 6. Custody Transfer: Custodian 1 requests -> Admin authorizes -> Custodian 2 accepts
    tr_req = client.post(
        "/api/v1/transfers/request",
        headers={"Authorization": f"Bearer {cust1_token}"},
        json={"evidence_id": ev_id, "to_user_id": uid_map[cust2["email"]], "reason": "Lab deep inspection"},
    )
    assert tr_req.status_code == 201, tr_req.text
    tr_id = tr_req.json()["id"]

    # Duplicate transfer blocked while active
    dup_req = client.post(
        "/api/v1/transfers/request",
        headers={"Authorization": f"Bearer {cust1_token}"},
        json={"evidence_id": ev_id, "to_user_id": uid_map[cust2["email"]], "reason": "Duplicate"},
    )
    assert dup_req.status_code == 400

    # Premature acceptance blocked before Admin authorization
    premature = client.post(
        f"/api/v1/transfers/{tr_id}/respond",
        headers={"Authorization": f"Bearer {cust2_token}"},
        json={"accept": True, "remarks": "Early accept"},
    )
    assert premature.status_code == 400

    # Evidence Officer cannot authorize transfer
    off_auth = client.post(
        f"/api/v1/transfers/{tr_id}/authorize",
        headers={"Authorization": f"Bearer {officer_token}"},
        json={"approved": True, "remarks": "Unauthorized"},
    )
    assert off_auth.status_code == 403

    # Admin authorizes transfer
    adm_auth = client.post(
        f"/api/v1/transfers/{tr_id}/authorize",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"approved": True, "remarks": "Authorized for lab transfer"},
    )
    assert adm_auth.status_code == 200, adm_auth.text

    # Custodian 2 accepts transfer
    c2_acc = client.post(
        f"/api/v1/transfers/{tr_id}/respond",
        headers={"Authorization": f"Bearer {cust2_token}"},
        json={"accept": True, "remarks": "Sealed packet received"},
    )
    assert c2_acc.status_code == 200, c2_acc.text
    assert c2_acc.json()["status"] == "accepted"

    # Verify current custodian updated to Custodian 2
    ev_after = client.get(f"/api/v1/evidence/{ev_id}", headers={"Authorization": f"Bearer {officer_token}"}).json()
    assert ev_after["current_custodian_id"] == uid_map[cust2["email"]]

    # 7. Court Officer runs verification + Merkle proof + PDF report
    merkle_res = client.get(f"/api/v1/evidence/{ev_id}/merkle-proof", headers={"Authorization": f"Bearer {court_token}"})
    assert merkle_res.status_code == 200
    assert merkle_res.json()["local_verified"] is True

    ver_res = client.post(
        f"/api/v1/verification/evidence/{ev_id}",
        headers={"Authorization": f"Bearer {court_token}"},
        json={"notes": "Judicial integrity check"},
    )
    assert ver_res.status_code == 200, ver_res.text
    ver_body = ver_res.json()
    assert ver_body["checks"]["hash"]["match"] is True
    assert ver_body["checks"]["custody"]["valid"] is True
    assert ver_body["checks"]["merkle"]["valid"] is True

    rep_res = client.post(
        "/api/v1/reports/generate",
        headers={"Authorization": f"Bearer {court_token}"},
        json={"report_type": "Court Verification Report", "evidence_id": ev_id},
    )
    assert rep_res.status_code == 201, rep_res.text
    rep_id = rep_res.json()["id"]
    pdf_dl = client.get(f"/api/v1/reports/{rep_id}/download", headers={"Authorization": f"Bearer {court_token}"})
    assert pdf_dl.status_code == 200
    assert pdf_dl.content.startswith(b"%PDF-1.")

    # 8. Tampered evidence detection: alter registered SHA-256 in DB to simulate tampering/mismatch
    db = SessionLocal()
    ev_row = db.query(Evidence).filter(Evidence.id == ev_id).first()
    ev_row.sha256_hash = "f" * 64
    db.commit()
    db.close()

    tamper_ver = client.post(
        f"/api/v1/verification/evidence/{ev_id}",
        headers={"Authorization": f"Bearer {court_token}"},
        json={"notes": "Post-tamper check"},
    )
    assert tamper_ver.status_code == 200
    assert tamper_ver.json()["verification"]["outcome"] == "Hash Mismatch"
    assert tamper_ver.json()["verification"]["summary_badge"] == "TAMPERED"

