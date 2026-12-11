# API Documentation — Forensic Ledger

**Base URL:** `http://127.0.0.1:8000/api/v1`  
**Interactive OpenAPI/Swagger UI:** `http://127.0.0.1:8000/docs`

## Authentication (`/auth`)
- `POST /auth/login` — Authenticate using email, `user_code`, or `employee_id` + password. Returns JWT `access_token` and user permissions.
- `POST /auth/register` — Submit new personnel registration (`Evidence Officer`, `Authorized Custodian`, or `Court Officer`). Enters `pending` status.
- `POST /auth/forgot-password` — Generate time-limited password reset token.
- `POST /auth/reset-password` — Reset password using token.
- `GET /auth/me` — Retrieve authenticated user profile & permissions.
- `PUT /auth/me/wallet` — Link MetaMask/Ethereum address to profile.
- `POST /auth/logout` — Audit-logged sign out.

## Administration (`/admin`, Administrator only)
- `GET /admin/registrations` — List pending/reviewed registration requests.
- `POST /admin/registrations/{id}/review` — Approve (with role assignment) or reject registration.
- `GET /admin/users` — List all users.
- `PATCH /admin/users/{id}/role` — Update assigned role.
- `PATCH /admin/users/{id}/status` — Approve or suspend user account.
- `GET /admin/roles` — Retrieve 4-role RBAC matrix and active user counts.
- `GET /admin/audit-logs` — Query append-only audit trail.
- `GET /admin/security-alerts` — View security alerts and failed login attempts.
- `PATCH /admin/security-alerts/{id}/resolve` — Mark alert resolved.
- `GET /admin/system-health` — Live status of API, Database, Blockchain RPC, and IPFS.

## Cases (`/cases`)
- `GET /cases` — List cases (all for Admin; assigned cases only for other roles).
- `POST /cases` — Create case & assign personnel (Admin only).
- `GET /cases/{id}` — Case details & evidence list (case-scoped).
- `PATCH /cases/{id}` — Update case status/priority (Admin only).
- `POST /cases/{id}/assign` — Update assigned personnel (Admin only).
- `GET /cases/{id}/custodians` — Eligible active Authorized Custodians assigned to case.

## Evidence (`/evidence`)
- `GET /evidence` — Search, filter, and paginate case-scoped evidence.
- `POST /evidence/upload` — Multipart upload executing SHA-256 -> AES-256-GCM -> IPFS -> Merkle -> Blockchain (Authorized Custodian only).
- `GET /evidence/{id}` — Evidence metadata, hashes, CID, and verification summary.
- `GET /evidence/{id}/download` — Decrypt and download original bytes (Authorized Custodian / Court Officer only, case-scoped).
- `GET /evidence/{id}/merkle-proof` — Deterministic Merkle proof and local/on-chain verification status.

## Chain of Custody & Transfers (`/custody`, `/transfers`)
- `GET /custody/evidence/{evidence_id}` — Append-only chronological timeline.
- `GET /custody/all` — Case-scoped custody event feed.
- `GET /transfers` — List transfers (`direction=incoming|outgoing|mine`).
- `POST /transfers/request` — Initiate transfer from current custodian (Authorized Custodian only).
- `POST /transfers/{id}/authorize` — Approve or reject requested transfer (Administrator only).
- `POST /transfers/{id}/respond` — Accept or reject authorized incoming transfer (Designated receiving Custodian only).

## Court Verification (`/verification`)
- `POST /verification/evidence/{evidence_id}` — Run real IPFS fetch, AES-256-GCM decrypt, SHA-256 recompute, custody check, Merkle proof, and blockchain verification (Court Officer only).
- `GET /verification/history` — Case-scoped verification history.
- `GET /verification/blockchain/{evidence_id}` — Direct smart contract commitment lookup.

## Reports, Notifications & Dashboard
- `GET /reports`, `POST /reports/generate`, `GET /reports/{id}/download` — Role-scoped PDF report generation and download.
- `GET /notifications`, `PATCH /notifications/{id}/read`, `POST /notifications/read-all` — Notification center.
- `GET /dashboard/summary` — Role-specific live database KPIs and charts.
- `GET /search?q=...` — Global authorized search across cases and evidence.

