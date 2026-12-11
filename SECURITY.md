# SECURITY.md — Forensic Ledger Security Architecture

**Application:** Forensic Ledger — An Intelligent Blockchain-Based Framework for Secure Digital Forensics Investigation

---

## 1. Authentication & Credential Security
- **Password Hashing:** `bcrypt` with per-password random 12-round salt (`backend/app/security/password_hashing.py`). Plaintext passwords are never stored or logged.
- **JWT Sessions:** Signed HS256 JWT tokens (`backend/app/security/jwt_handler.py`) with unique `jti`, `iat`, `exp` (60 min standard, 24h optional Remember Me), and automatic frontend session-expiry countdown & logout on 401.
- **Rate Limiting:** Sliding-window rate limiter (`backend/app/middleware/rate_limiter.py`) limits failed login attempts to 10 per 5 minutes per IP/identifier and triggers a `RATE_LIMIT_EXCEEDED` `SecurityAlert` for Administrator review.
- **Registration Approval:** Self-registered accounts start in `pending` status with `role_name="Pending"`. Attempting to self-request `Administrator` is rejected (`400 Bad Request`). Accounts remain blocked from login until Administrator approval.

## 2. Role-Based Access Control (RBAC) & Case Scoping
Permissions are enforced independently at four layers:
1. **Frontend Guards:** `ProtectedRoute` and role-specific sidebar/component rendering.
2. **Backend API Dependencies:** `require_roles(...)` and `require_permission(...)` (`backend/app/middleware/rbac.py`).
3. **Database Query Scoping:** `assert_case_access(db, user, case_id)` prevents IDOR across cases; non-administrators only view cases explicitly assigned via `case_assignments`.
4. **Smart Contracts:** `ForensicAccessControl.sol`, `EvidenceRegistry.sol`, `ChainOfCustody.sol`, and `MerkleVerification.sol` validate `msg.sender` role membership on-chain.

**Evidence Officer Read-Only Enforcement:** Evidence Officer holds only `dashboard:view`, `evidence:view`, and `custody:view`. All upload, modification, transfer, approval, and report generation endpoints return `403 Forbidden` and write an append-only `UNAUTHORIZED_PERMISSION_ACCESS` audit entry.

## 3. Cryptographic Evidence Pipeline & Key Management
- **Untrusted Input Handling:** Uploaded files are streamed to temporary storage, validated by extension allowlist and size limit (`file_validation.py`), never executed, and served back with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **SHA-256 Integrity:** Computed via 1 MB streaming chunks over original plaintext bytes before encryption.
- **AES-256-GCM Authenticated Encryption:** Every evidence item receives a unique random 256-bit Data Encryption Key (DEK) and unique 96-bit base nonce (`encryption.py`). Large files are encrypted in 4 MB authenticated GCM frames with incrementing chunk nonces and AAD bound to `evidence_code:chunk_index`.
- **Envelope Key Wrapping:** Each DEK is wrapped using AES-256-GCM under the server Master Key (`EVIDENCE_MASTER_KEY` environment variable) with AAD `forensic-ledger:dek:{evidence_code}`. Keys are never stored on-chain, in IPFS, or exposed to the frontend.

## 4. Merkle Tree Hashing Convention
- **Leaf Hash:** `SHA-256(utf8(f"{evidence_code}:{sha256_hex.lower()}:{ipfs_cid}"))`
- **Ordering:** Leaves are deterministically sorted lexicographically by `evidence_code`.
- **Internal Nodes:** Sorted-pair `SHA-256(min(a, b) || max(a, b))`, matching `MerkleVerification.sol` (`verifyProof`). Odd levels duplicate the final node.

## 5. Audit Logging & HTTP Security Headers
- All logins, failed logins, unauthorized access attempts, evidence uploads, decryptions, transfers, verifications, and report exports are written to `audit_logs`.
- HTTP responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin`.

