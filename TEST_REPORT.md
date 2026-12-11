# TEST_REPORT.md — Forensic Ledger Verification & Test Results

**Project:** An Intelligent Blockchain-Based Framework for Secure Digital Forensics Investigation  
**Application:** Forensic Ledger  
**Test Execution Date:** 2026-12-11  

---

## 1. Smart Contract Automated Tests (`blockchain/test/*.test.js`)

Executed via `npx hardhat test` (`blockchain/`):
- **ForensicAccessControl (`AccessControl.test.js`):**
  - Grants `ADMIN_ROLE` to initial administrator.
  - Rejects unauthorized `grantRole` calls from non-admins (`AccessControl: caller is not an admin`).
  - Prevents admin from self-revoking `ADMIN_ROLE`.
  - **Result:** PASS
- **EvidenceRegistry & MerkleVerification (`EvidenceRegistry.test.js`):**
  - Restricts `registerEvidence` to `CUSTODIAN_ROLE` (reverts when called by `Evidence Officer`).
  - Prevents duplicate evidence registration (`EvidenceRegistry: duplicate evidenceId`).
  - Validates `verifyHash` positive and negative checks.
  - Verifies deterministic SHA-256 sorted-pair Merkle proof on-chain (`verifyBatchProof`) and rejects invalid proof paths.
  - Restricts `recordVerification` to `COURT_ROLE`.
  - **Result:** PASS
- **ChainOfCustody (`ChainOfCustody.test.js`):**
  - Enforces `requestTransfer` (Custodian) -> `authorizeTransfer` (Admin) -> `acceptTransfer` (Recipient Custodian).
  - Blocks duplicate active transfer requests, premature acceptance before admin authorization, non-admin authorization, and replay of completed transfers.
  - Confirms custodian in `EvidenceRegistry` updates only upon recipient acceptance.
  - **Result:** PASS

**Summary:** 4/4 Hardhat smart contract test cases passed.

---

## 2. Backend Security, Crypto & API Integration Tests (`backend/tests/test_forensic_ledger.py`)

Executed via `python -m pytest -v` (`backend/`) against isolated SQLite test database & storage:
- **`test_crypto_and_merkle_primitives`:**
  - Verified streaming AES-256-GCM encryption + decryption round-trip with 256-bit DEK.
  - Verified deterministic SHA-256 Merkle tree root, proof generation, valid proof verification, and tampered-leaf rejection.
- **`test_end_to_end_rbac_custody_verification_and_tampering`:**
  - Blocked self-registration requesting `Administrator` (`400 Bad Request`).
  - Verified pending registration accounts cannot log in (`403 Forbidden`) until Admin approval.
  - Verified Admin approval & role assignment for all roles (`Evidence Officer`, `Authorized Custodian`, `Court Officer`).
  - Verified case-scoped access control (`403 Forbidden` when accessing unassigned case).
  - Verified **Evidence Officer strictly read-only enforcement** via direct API calls (`403 Forbidden` on `/evidence/upload`, `POST /cases`, `POST /transfers/{id}/authorize`, `POST /reports/generate`).
  - Verified evidence upload pipeline (SHA-256 -> AES-256-GCM -> IPFS CIDv1 -> Merkle batch).
  - Verified 3-step custody transfer lifecycle, duplicate transfer prevention (`400`), and premature acceptance prevention (`400`).
  - Verified Court Officer integrity verification (`hash_match=True`, `custody_valid=True`, `merkle_valid=True`) and PDF Court Verification Report download (`%PDF-1.` magic bytes).
  - Verified tampered evidence detection (`Hash Mismatch` / `TAMPERED` when stored hash mismatches decrypted bytes).

**Summary:** 2/2 backend pytest suites passed.

---

## 3. Frontend Build & Type Check

Executed via `npm run build` (`tsc -b && vite build` in `frontend/`):
- TypeScript compilation and Vite production bundle completed with 0 errors (`dist/assets/index-*.js`, `dist/assets/index-*.css`).

---

## 4. Browser End-to-End Validation (`http://127.0.0.1:5173`)

Validated interactively in Chrome against live FastAPI (`127.0.0.1:8000`) and local Hardhat EVM (`127.0.0.1:8545`, Chain ID `31337`) with 0 API 4xx/5xx errors across all user flows and 0 uncaught React/JS errors:
- **Login & Registration:** Verified `/login`, show/hide password, demo quick-fill helper, `/register` (`A. Kumar`, `REG-001`), and `/pending-approval`.
- **Administrator (`/admin`):** Verified live KPIs, `REG-001` approval (`Assign Role: Evidence Officer`), `Role Distribution` pie chart, `Evidence Records by Category` bar chart, Transfer Authorization (`TR-016`), and System Settings showing all 4 deployed contract addresses and Hardhat block height.
- **Evidence Officer (`/officer`):** Verified `Read-only access` and `Strictly Read-Only Mode` indicators, zero mutation controls, `Evidence Type Distribution` bar chart, pagination across `EV001`–`EV015`, and Evidence Details modal with Merkle Proof & Custody Timeline.
- **Authorized Custodian (`/custodian`):** Verified dashboard KPIs, upload form layout, Chain of Custody timeline, outgoing transfer creation (`TR-016`), and Custodian Two incoming transfer acceptance (`TR-016` -> `accepted`).
- **Court Officer (`/court`):** Verified clean verification portal layout, live verification of `EV001` (`VER-015`: `Integrity Verified` / `VALID`, SHA-256 match, IPFS decryption, Custody validation, Merkle & Blockchain verification), and Court Verification Report PDF generation (`REP-001`).

### Captured Implementation Screenshots (`screenshots/implemented/`)
- `01_login_page.png`
- `02_registration_page.png`
- `03_admin_dashboard.png`
- `04_registration_approval.png`
- `05_evidence_officer_dashboard.png`
- `06_evidence_registry_details.png`
- `07_custodian_dashboard.png`
- `08_upload_evidence.png`
- `09_chain_of_custody.png`
- `10_transfer_approval.png`
- `11_transfer_acceptance.png`
- `12_court_officer_dashboard.png`
- `13_evidence_verification_result.png`
- `14_court_reports.png`
- `15_investigation_status.png`

