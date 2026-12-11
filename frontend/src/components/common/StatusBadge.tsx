import React from "react";

const STATUS_STYLES: Record<string, string> = {
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  registered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  accepted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  VALID: "bg-emerald-50 text-[#16A34A] border-emerald-200",
  "Integrity Verified": "bg-emerald-50 text-[#16A34A] border-emerald-200",
  Verified: "bg-emerald-50 text-[#16A34A] border-emerald-200",
  Match: "bg-emerald-50 text-[#16A34A] border-emerald-200",
  online: "bg-emerald-50 text-[#16A34A] border-emerald-200",

  pending: "bg-amber-50 text-amber-700 border-amber-200",
  pending_admin: "bg-amber-50 text-amber-700 border-amber-200",
  authorized: "bg-blue-50 text-blue-700 border-blue-200",
  submitted: "bg-blue-50 text-blue-700 border-blue-200",
  INCONCLUSIVE: "bg-amber-50 text-[#F59E0B] border-amber-200",
  Pending: "bg-slate-100 text-slate-600 border-slate-200",
  local_test: "bg-slate-100 text-slate-700 border-slate-200",
  awaiting_blockchain: "bg-amber-50 text-amber-700 border-amber-200",
  local_ipfs_store: "bg-blue-50 text-blue-700 border-blue-200",

  rejected: "bg-red-50 text-[#DC2626] border-red-200",
  rejected_admin: "bg-red-50 text-[#DC2626] border-red-200",
  rejected_recipient: "bg-red-50 text-[#DC2626] border-red-200",
  suspended: "bg-red-50 text-[#DC2626] border-red-200",
  TAMPERED: "bg-red-50 text-[#DC2626] border-red-200",
  "Hash Mismatch": "bg-red-50 text-[#DC2626] border-red-200",
  "Custody Validation Failed": "bg-red-50 text-[#DC2626] border-red-200",
  offline: "bg-red-50 text-[#DC2626] border-red-200",
  denied: "bg-red-50 text-[#DC2626] border-red-200",
  critical: "bg-red-50 text-[#DC2626] border-red-200",
  high: "bg-amber-50 text-amber-700 border-amber-200",
  medium: "bg-blue-50 text-blue-700 border-blue-200",
  low: "bg-slate-100 text-slate-600 border-slate-200",
  closed: "bg-slate-100 text-slate-600 border-slate-200",
};

export const StatusBadge: React.FC<{ value: string; className?: string }> = ({ value, className = "" }) => {
  const style = STATUS_STYLES[value] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${style} ${className}`}
    >
      {value.replace(/_/g, " ")}
    </span>
  );
};

