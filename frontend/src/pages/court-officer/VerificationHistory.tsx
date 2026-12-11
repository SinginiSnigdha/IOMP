import React, { useEffect, useState } from "react";
import { verificationService } from "../../services/forensicServices";
import type { VerificationItem } from "../../types";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton, EmptyState } from "../../components/common/LoadingSpinner";

export const VerificationHistory: React.FC = () => {
  const [items, setItems] = useState<VerificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    verificationService
      .history()
      .then(setItems)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Verification History</h1>
        <p className="text-sm text-slate-500">Immutable record of executed hash, Merkle proof, custody, and blockchain checks</p>
      </div>

      {items.length === 0 ? (
        <EmptyState title="No Verifications Recorded" description="Execute an evidence verification to record results here." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Evidence</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Checks (Hash / BC / Merkle / Custody)</th>
                  <th className="px-4 py-3">Officer</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{v.verification_code}</td>
                    <td className="px-4 py-3 font-mono">
                      {v.evidence_code} ({v.case_code})
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <StatusBadge value={v.summary_badge} />
                      <div className="text-slate-600">{v.outcome}</div>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      H:{v.hash_match ? "✓" : "✗"} • BC:{v.blockchain_verified ? "✓" : "✗"} • M:{v.merkle_valid ? "✓" : "✗"} • C:
                      {v.custody_valid ? "✓" : "✗"}
                    </td>
                    <td className="px-4 py-3">{v.officer_name}</td>
                    <td className="px-4 py-3 text-slate-500">{new Date(v.verified_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

