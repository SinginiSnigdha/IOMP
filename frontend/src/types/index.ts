export type RoleName =
  | "Administrator"
  | "Evidence Officer"
  | "Authorized Custodian"
  | "Court Officer";

export interface User {
  id: number;
  user_code: string;
  full_name: string;
  email: string;
  phone_number?: string | null;
  department?: string | null;
  employee_id?: string | null;
  role_name: RoleName | string;
  status: "pending" | "approved" | "rejected" | "suspended";
  is_active: boolean;
  wallet_address?: string | null;
  permissions: string[];
  last_login_at?: string | null;
  created_at?: string;
}

export interface CaseItem {
  id: number;
  case_code: string;
  title: string;
  description: string;
  category: string;
  department: string;
  priority: string;
  status: string;
  is_synthetic: boolean;
  evidence_count: number;
  assignments: Array<{
    user_id: number;
    user_code: string;
    full_name: string;
    email: string;
    role_name: string;
  }>;
  created_at: string;
  updated_at: string;
}

export interface EvidenceItem {
  id: number;
  evidence_code: string;
  case_id: number;
  case_code: string | null;
  case_title: string | null;
  title: string;
  description: string;
  category: string;
  original_filename: string;
  file_type: string;
  file_size: number;
  sha256_hash: string;
  ipfs_cid: string | null;
  merkle_root: string | null;
  merkle_batch_id: string | null;
  blockchain_tx_hash: string | null;
  blockchain_confirmed: boolean;
  status: string;
  is_synthetic: boolean;
  registered_by_name: string | null;
  registered_by_code: string | null;
  current_custodian_id: number;
  current_custodian_name: string | null;
  current_custodian_code: string | null;
  encryption_algorithm: string;
  storage_mode: string;
  latest_verification?: {
    verification_code: string;
    outcome: string;
    summary_badge: string;
    verified_at: string;
  } | null;
  metadata?: {
    collection_time?: string | null;
    collection_location?: string | null;
    source_device?: string | null;
    collector_name?: string | null;
    mime_type?: string | null;
    additional_notes?: string | null;
  };
  created_at: string;
}

export interface CustodyEventItem {
  id: number;
  event_code: string;
  evidence_id: number;
  evidence_code: string | null;
  case_id: number | null;
  event_type: string;
  previous_custodian_name: string | null;
  previous_custodian_code: string | null;
  new_custodian_name: string | null;
  new_custodian_code: string | null;
  actor_name: string | null;
  actor_code: string | null;
  actor_role: string;
  remarks: string;
  authorization_status: string;
  is_blockchain_event: boolean;
  blockchain_tx_hash: string | null;
  blockchain_status: string;
  event_timestamp: string;
}

export interface TransferItem {
  id: number;
  transfer_code: string;
  evidence_id: number;
  evidence_code: string | null;
  evidence_title: string | null;
  case_id: number | null;
  case_code: string | null;
  from_user_id: number;
  from_user_name: string | null;
  from_user_code: string | null;
  to_user_id: number;
  to_user_name: string | null;
  to_user_code: string | null;
  approved_by_name: string | null;
  reason: string;
  status: string;
  onchain_transfer_id: number | null;
  request_tx_hash: string | null;
  authorize_tx_hash: string | null;
  accept_tx_hash: string | null;
  admin_remarks: string | null;
  recipient_remarks: string | null;
  created_at: string;
  authorized_at: string | null;
  completed_at: string | null;
}

export interface VerificationItem {
  id: number;
  verification_code: string;
  evidence_id: number;
  evidence_code: string | null;
  evidence_title: string | null;
  case_id: number | null;
  case_code: string | null;
  officer_name: string | null;
  officer_code: string | null;
  registered_sha256: string;
  computed_sha256: string | null;
  hash_match: boolean;
  blockchain_verified: boolean;
  custody_valid: boolean;
  merkle_valid: boolean;
  ipfs_available: boolean;
  outcome: string;
  summary_badge: "VALID" | "TAMPERED" | "INCONCLUSIVE" | string;
  notes: string | null;
  blockchain_tx_hash: string | null;
  merkle_proof?: {
    batch_code: string;
    merkle_root: string;
    leaf_hash: string;
    proof: string[];
    onchain_verified: boolean | null;
  } | null;
  is_synthetic: boolean;
  verified_at: string;
}

export interface NotificationItem {
  id: number;
  event_type: string;
  title: string;
  message: string;
  severity: "info" | "success" | "warning" | "error";
  link_url?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ReportItem {
  id: number;
  report_code: string;
  report_type: string;
  title: string;
  case_id: number | null;
  evidence_id: number | null;
  allowed_roles: string[];
  sha256_hash: string;
  created_at: string;
}

