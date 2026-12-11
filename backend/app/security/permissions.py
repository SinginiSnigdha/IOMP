from __future__ import annotations

from typing import Dict, List, Set

ROLE_ADMINISTRATOR = "Administrator"
ROLE_EVIDENCE_OFFICER = "Evidence Officer"
ROLE_AUTHORIZED_CUSTODIAN = "Authorized Custodian"
ROLE_COURT_OFFICER = "Court Officer"

VALID_ROLES = [
    ROLE_ADMINISTRATOR,
    ROLE_EVIDENCE_OFFICER,
    ROLE_AUTHORIZED_CUSTODIAN,
    ROLE_COURT_OFFICER,
]

REQUESTABLE_ROLES = [
    ROLE_EVIDENCE_OFFICER,
    ROLE_AUTHORIZED_CUSTODIAN,
    ROLE_COURT_OFFICER,
]

# Authoritative matrix from Roles%20and%20Access%20Information.docx
ROLE_PERMISSIONS: Dict[str, Set[str]] = {
    ROLE_ADMINISTRATOR: {
        "dashboard:view",
        "evidence:view",
        "registration:approve",
        "role:assign",
        "user:manage",
        "case:create",
        "case:assign",
        "custody:view",
        "transfer:authorize",
        "report:generate",
        "audit:view",
        "system:monitor",
    },
    ROLE_EVIDENCE_OFFICER: {
        "dashboard:view",
        "evidence:view",
        "custody:view",
        # Strictly read-only: NO upload, modify, delete, transfer, approve, assign, or report mutation
    },
    ROLE_AUTHORIZED_CUSTODIAN: {
        "dashboard:view",
        "evidence:view",
        "evidence:upload",
        "evidence:access_bytes",
        "custody:view",
        "transfer:initiate",
        "transfer:accept",
        "report:generate",
    },
    ROLE_COURT_OFFICER: {
        "dashboard:view",
        "evidence:view",
        "evidence:access_bytes",
        "custody:view",
        "verification:execute",
        "report:generate",
    },
}

PERMISSION_DESCRIPTIONS: Dict[str, str] = {
    "dashboard:view": "Access role-specific dashboard",
    "evidence:view": "View authorized case evidence and metadata",
    "evidence:upload": "Upload and register new digital evidence",
    "evidence:access_bytes": "Retrieve and decrypt authorized evidence bytes",
    "registration:approve": "Approve or reject user registration requests",
    "role:assign": "Assign or update user roles",
    "user:manage": "Manage and suspend user accounts",
    "case:create": "Create and update investigation cases",
    "case:assign": "Assign authorized personnel to cases",
    "custody:view": "View chain of custody timelines",
    "transfer:initiate": "Request custody transfer for held evidence",
    "transfer:authorize": "Authorize or reject requested custody transfers",
    "transfer:accept": "Accept or reject incoming custody transfers",
    "verification:execute": "Verify hashes, Merkle proofs, custody, and blockchain records",
    "report:generate": "Generate and download authorized forensic reports",
    "audit:view": "View system-wide append-only audit logs and security alerts",
    "system:monitor": "Monitor blockchain, IPFS, database, and API health",
}


def has_permission(role_name: str, permission: str) -> bool:
    return permission in ROLE_PERMISSIONS.get(role_name, set())


def get_permissions_for_role(role_name: str) -> List[str]:
    return sorted(ROLE_PERMISSIONS.get(role_name, set()))

