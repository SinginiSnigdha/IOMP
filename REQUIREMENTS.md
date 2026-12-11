# REQUIREMENTS.md — Forensic Ledger

**Project Title:** An Intelligent Blockchain-Based Framework for Secure Digital Forensics Investigation  
**Application Name:** Forensic Ledger  
**Extracted Date:** 2026-12-11  

---

## 1. Source Documents Analyzed

1. `majorpro document - Copy.docx` — B.Tech Project Stage-I Dissertation (Ch. Madhuri Satvika, Singini Snigdha, Md Faiza Yasmeen; Guide: Mr. Santhosh Ramtenki, CVR College of Engineering, Oct 2026).
2. `Roles%20and%20Access%20Information.docx` — Role definitions, access control matrix, and approval policy (latest explicit role specification).
3. `Dashboard%20Data%20-%20Illustrated.docx` — Role dashboard workflows, components, design specifications, and 4 dashboard mockups (`image1.png`–`image4.png`).
4. `Forensic_Ledger_UI_Workflow.docx` — 10-screen UI & user journey specification.
5. `Forensic_Ledger_Dataset.zip` — Synthetic development dataset (`README.txt`, `users.csv`, `cases.csv`, `case_assignments.csv`, `evidence.csv`, `custody_events.csv`, `transfers.csv`, `verifications.csv`, `seed.json`, `evidence_files/EV001.txt`–`EV015.txt`).
6. `project diagrams/project/*` — System diagrams (`Blockchain Forensics Use Case Diagram.png`, `use case diagram.png`, `sequence diagram.png`, `activity.drawio.png`, `Blockchain Evidence Management Class Diagram.png`, `.drawio` files).

---

## 2. Recorded Requirement Conflicts & Resolution

> **Policy:** Prioritize the latest explicitly approved role permissions (`Roles%20and%20Access%20Information.docx` & `Dashboard%20Data%20-%20Illustrated.docx`) and record all conflicts without silently altering requirements.

### Conflict 1: Evidence Officer vs. Authorized Custodian Responsibilities
- **Earlier Sources (`majorpro document - Copy.docx`, `Forensic_Ledger_UI_Workflow.docx`, `use case diagram.png`, `sequence diagram.png`, `Blockchain Evidence Management Class Diagram.png`):**
  - Described **Evidence Officer / Investigator** as uploading and registering digital evidence, and `Blockchain Forensics Use Case Diagram.png` listed actors as `Investigator`, `Analyst`, `Admin`, `Judge`, `Court Portal User`.
- **Latest Explicit Specification (`Roles%20and%20Access%20Information.docx`, `Dashboard%20Data%20-%20Illustrated.docx`, `Forensic_Ledger_Dataset.zip`):**
  - **Evidence Officer** is user-specified as **strictly read-only** (`Yes — read-only dashboard`; allowed: view case details, evidence records, investigation status, chain of custody; restricted: cannot upload, modify, delete, or transfer evidence).
  - **Authorized Custodian** is responsible for uploading and registering evidence, requesting custody transfers, accepting/rejecting incoming transfers, and generating evidence reports (`U003`, `U004` in `Forensic_Ledger_Dataset.zip`).
- **Resolution:** Implement the exact 4-role model from `Roles%20and%20Access%20Information.docx` & `Dashboard%20Data%20-%20Illustrated.docx`: **Administrator**, **Evidence Officer (Read-Only)**, **Authorized Custodian**, and **Court Officer**.

### Conflict 2: Illustrative Sample Counts vs. Database-Driven Data
- **Sources (`Dashboard%20Data%20-%20Illustrated.docx` mockups, `Forensic_Ledger_UI_Workflow.docx`):**
  - Mockups show illustrative numbers (e.g., 48 total users, EV-028, CASE-024) with explicit footer: *"Illustrative interface mockup • sample records only"*.
- **Resolution:** Match the visual layout, palette, and component structure of `Dashboard%20Data%20-%20Illustrated.docx`, while populating all counts, tables, hashes, CIDs, and transactions dynamically from the backend database, IPFS service, and blockchain.

### Conflict 3: Evidence Verification Outcomes Terminology
- **Sources:**
  - `majorpro document - Copy.docx` & `Forensic_Ledger_UI_Workflow.docx` use `VALID`, `TAMPERED`, `INCONCLUSIVE`.
  - `Forensic_Ledger_Dataset.zip` uses `hash_match` and `blockchain_verified: False` for unanchored local fixtures.
  - Master specification defines granular outcomes: `Integrity Verified`, `Hash Mismatch`, `Custody Validation Failed`, `Blockchain Record Unavailable`, `Evidence Unavailable`, `Verification Incomplete`.
- **Resolution:** Support the full granular verification status codes (`Integrity Verified` / `VALID`, `Hash Mismatch` / `TAMPERED`, `Custody Validation Failed`, `Blockchain Record Unavailable`, `Evidence Unavailable`, `Verification Incomplete` / `INCONCLUSIVE`), clearly mapping both the detailed status and summary badge (`VALID` / `TAMPERED` / `INCONCLUSIVE`) and distinguishing technical integrity verification from legal admissibility.

---

## 3. Functional Requirements by Module

### 3.1 Authentication & Registration (`Forensic_Ledger_UI_Workflow.docx`, `Roles%20and%20Access%20Information.docx`)
- Login with email/username + password (Argon2id/bcrypt), show/hide password, remember-me, forgot password flow, invalid credential error feedback, pending/rejected status display, and optional MetaMask wallet connection/challenge signing.
- Registration collects: full name, email, phone number, organization/department, official employee/officer ID, requested role (cannot self-grant privileged roles or Administrator), password, confirm password, optional wallet address and supporting identification document metadata.
- Workflow: User submits -> status `Pending Approval` -> Admin notified -> Admin reviews -> Admin approves & assigns role (or rejects) -> User accesses role-specific dashboard.
- Initial Administrator created via secure bootstrap process.

### 3.2 Role-Based Access Control (RBAC) (`Roles%20and%20Access%20Information.docx`, `Dashboard%20Data%20-%20Illustrated.docx`)
Enforced across Frontend UI, Backend APIs, Database case-scope queries, and Smart Contracts:
1. **Administrator:** Approve/reject registrations, assign roles, manage/suspend users, create cases, assign case personnel, monitor evidence & custody, authorize/reject custody transfers, view audit logs, monitor blockchain/IPFS/DB/API health, generate administrative reports. *Cannot* modify original evidence, delete blockchain records, bypass integrity controls, or overwrite custody history.
2. **Evidence Officer (Read-Only):** View assigned cases, evidence registry, metadata, integrity status, current custodian, chain of custody, investigation status, search/filter. *Cannot* upload, edit, delete, transfer, approve, or modify any records. Clear Read-Only indicator on UI.
3. **Authorized Custodian:** View assigned cases, upload & register evidence (SHA-256 -> AES-256-GCM -> IPFS -> Merkle -> Blockchain), access authorized evidence, initiate custody transfer requests, accept/reject authorized incoming transfers, view custody history, generate evidence reports. *Cannot* assign roles, manage users, access unauthorized cases, modify original evidence, or complete un-authorized transfers.
4. **Court Officer:** View authorized submitted cases & evidence, perform live verification (IPFS fetch -> decrypt -> SHA-256 recompute -> hash comparison -> blockchain check -> custody validation -> Merkle proof verification), record verification results, view verification history, generate/download Court Verification Reports. *Cannot* upload/modify evidence, transfer custody, or manage users.

### 3.3 Case Management (`Forensic_Ledger_UI_Workflow.docx`, `Dashboard%20Data%20-%20Illustrated.docx`, `cases.csv`, `case_assignments.csv`)
- Admin creates/manages cases with unique Case ID (e.g., `C001`), title, description, category, department, creation date, priority, status (`active`, `submitted`, `closed`), assigned Evidence Officer, Authorized Custodian(s), and Court Officer.
- Case-scoped access control across all endpoints.

### 3.4 Evidence Processing Pipeline (`majorpro document - Copy.docx`, `activity.drawio.png`, `sequence diagram.png`)
1. Validate file type, size, metadata, and case authorization (treat file bytes as untrusted; streaming hashing/encryption).
2. Generate unique Evidence ID (e.g., `EV016`).
3. Compute SHA-256 hash of original plaintext bytes.
4. Encrypt evidence using AES-256-GCM with unique 96-bit nonce and securely managed per-evidence data key (or wrapped DEK stored server-side off-chain).
5. Upload encrypted ciphertext to IPFS (Kubo HTTP API or deterministic IPFS CIDv1 / content-addressed local Kubo-compatible blockstore when daemon unavailable, flagged clearly in health status) and obtain real CID.
6. Update/compute Merkle tree leaf & root for the case/batch.
7. Register evidence commitment (`evidenceId`, `caseId`, `sha256Hash`, `ipfsCid`, `merkleRoot`, `custodian`) on Ethereum smart contract (`EvidenceRegistry.sol`) and wait for transaction confirmation.
8. Create initial append-only Chain of Custody event & audit log; persist metadata transactionally without leaving orphaned inconsistent DB records on failure.

### 3.5 Smart Contracts (`majorpro document - Copy.docx`, `Blockchain Evidence Management Class Diagram.png`)
- Solidity smart contracts: `AccessControl.sol`, `EvidenceRegistry.sol`, `ChainOfCustody.sol`, `MerkleVerification.sol`.
- Deployed to local Hardhat Ethereum network (or local EVM node) with automated deployment scripts and unit tests.
- Enforce role permissions, prevent duplicate evidence registration, prevent historical commitment modification, enforce two-step transfer state machine (Request -> Admin Authorize -> Recipient Accept/Reject), prevent replay of completed transfers, and emit verifiable events.

### 3.6 Chain of Custody & Transfer Workflow (`Dashboard%20Data%20-%20Illustrated.docx`, `custody_events.csv`, `transfers.csv`)
- Append-only chronological timeline distinguishing blockchain-confirmed custody events from operational audit events.
- Transfer workflow: Current Custodian requests transfer to eligible Custodian in case -> Admin authorizes or rejects -> Receiving Custodian accepts or rejects -> Blockchain custody transaction confirmed -> Current custodian updated & timeline appended -> Notifications dispatched.

### 3.7 Court Verification & Merkle Tree (`majorpro document - Copy.docx`, `Dashboard%20Data%20-%20Illustrated.docx`, `verifications.csv`)
- Deterministic Merkle tree (SHA-256 sorted-pair / indexed leaf hashing documented in `SECURITY.md`).
- Full verification retrieves encrypted evidence from IPFS, decrypts with controlled key access, recomputes SHA-256, compares with registered commitment, validates blockchain transaction & on-chain commitment, validates custody chain continuity, and validates Merkle proof.
- Reports separate outcomes and explicitly notes that technical integrity verification does not establish legal admissibility.

### 3.8 Notifications, Audit Logs, Reports & Dataset Integration
- Notifications for all lifecycle events with unread count, read status, and authorized deep links.
- Append-only audit logs restricted to Administrator.
- Downloadable PDF reports (Evidence Registration, Chain of Custody, Case Summary, Evidence Integrity Verification, Court Verification, Administrative Audit).
- Idempotent dataset importer for `Forensic_Ledger_Dataset.zip` (`users.csv`, `cases.csv`, `case_assignments.csv`, `evidence.csv`, `custody_events.csv`, `transfers.csv`, `verifications.csv`, `evidence_files/`), encrypting plaintext test fixtures into IPFS/encrypted storage and registering them without fabricating fake blockchain tx hashes for unanchored historical fixtures (or explicitly anchoring them via real local blockchain operations when requested).

---

## 4. UI / UX Specifications (`Dashboard%20Data%20-%20Illustrated.docx`)
- **Theme:** Minimal enterprise cybersecurity dashboard
- **Primary / Sidebar:** `#0F172A`
- **Secondary / Accent:** `#2563EB`
- **Background:** `#F8FAFC`
- **Status Colors:** Success `#16A34A`, Warning/Pending `#F59E0B`, Error `#DC2626`
- **Font:** Inter
- **Dimensions:** Collapsible Sidebar `260px`, Topbar `64px`
- **Layout:** Matches `image1.png`–`image4.png` closely (4 KPI stat cards on top row, main workspace card + right "Status & activity" panel on Overview, dedicated sub-pages per sidebar item, breadcrumb `Workspace / ...`, Notifications + Role indicator in header, Sign out at sidebar footer).

