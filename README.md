# Forensic Ledger

**An Intelligent Blockchain-Based Framework for Secure Digital Forensics Investigation**

Forensic Ledger is a full-stack, role-based digital forensics evidence management, chain-of-custody, and verification platform combining **SHA-256 hashing**, **AES-256-GCM authenticated encryption**, **IPFS content-addressed storage**, **Merkle tree proofs**, and **Ethereum Solidity smart contracts**.

---

## Architecture Overview

- **Frontend (`/frontend`):** React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons, ethers.js
- **Backend (`/backend`):** Python FastAPI, SQLAlchemy, Alembic, Pydantic, PyJWT, bcrypt, Cryptography (AES-256-GCM), ReportLab (PDF), Web3.py
- **Smart Contracts (`/blockchain`):** Solidity 0.8.24 + Hardhat (`ForensicAccessControl.sol`, `EvidenceRegistry.sol`, `ChainOfCustody.sol`, `MerkleVerification.sol`)
- **Database & Fixtures (`/database`, `/datasets`):** PostgreSQL / SQLite with Alembic migrations and `Forensic_Ledger_Dataset.zip` synthetic fixture importer

---

## Quick Setup & Run (Windows PowerShell)

### 1. One-Command Setup
```powershell
.\scripts\setup.ps1
```

### 2. Start All Services (Hardhat Node + Deploy Contracts + FastAPI + Vite UI)
```powershell
.\scripts\start.ps1
```
Then open `http://127.0.0.1:5173`.

### 3. Manual Commands
- **Smart contract tests:** `cd blockchain; npx hardhat test`
- **Backend tests:** `cd backend; python -m pytest -v`
- **Database migrations:** `cd backend; python -m alembic upgrade head`
- **Import synthetic dataset:** `python database/import_dataset.py`
- **Optional Docker services (PostgreSQL + Kubo IPFS + Hardhat):** `docker compose up -d`

---

## Development-Only Demo Accounts

Imported from `datasets/users.csv` by `database/import_dataset.py` (for local development & demonstration only — change passwords before any external deployment):

| User Code | Role | Email | Password |
|---|---|---|---|
| `U001` | Administrator | `demo.admin@example.test` | `Admin@Forensic2026!` |
| `U002` | Evidence Officer (Read-Only) | `demo.officer@example.test` | `Officer@Forensic2026!` |
| `U003` | Authorized Custodian | `custodian.one@example.test` | `Custodian1@Forensic2026!` |
| `U004` | Authorized Custodian | `custodian.two@example.test` | `Custodian2@Forensic2026!` |
| `U005` | Court Officer | `demo.court@example.test` | `Court@Forensic2026!` |

---

## Key Documentation

- [REQUIREMENTS.md](REQUIREMENTS.md) — Extracted requirements, source mapping, and recorded conflict resolutions
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) — Phase-by-phase development checklist
- [SECURITY.md](SECURITY.md) — Cryptographic design, RBAC enforcement, and key management
- [documentation/API_DOCUMENTATION.md](documentation/API_DOCUMENTATION.md) — REST API reference
- [TEST_REPORT.md](TEST_REPORT.md) — Automated and browser validation results

