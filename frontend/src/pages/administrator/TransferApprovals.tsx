import React, { useEffect, useState } from "react";
import { custodyService } from "../../services/forensicServices";
import { useNotifications } from "../../context/NotificationContext";
import { getApiErrorMessage } from "../../services/api";
import type { TransferItem } from "../../types";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton, EmptyState } from "../../components/common/LoadingSpinner";

export const TransferApprovals: React.FC = () => {
  const { addToast } = useNotifications();
  const [transfers, setTransfers] = useState<TransferItem[]>([]);
  const [remarks, setRemarks] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setTransfers(await custodyService.listTransfers());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAuthorize = async (t: TransferItem, approved: boolean) => {
    try {
      await custodyService.authorizeTransfer(t.id, {
        approved,
        remarks: remarks[t.id] || (approved ? "Authorized by Administrator" : "Rejected by Administrator"),
      });
      addToast({
        type: approved ? "success" : "info",
        title: approved ? "Transfer Authorized" : "Transfer Rejected",
        message: `${t.transfer_code} (${t.evidence_code}) updated.`,
      });
      await load();
    } catch (err) {
      addToast({ type: "error", title: "Authorization Failed", message: getApiErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Custody Transfer Approvals</h1>
        <p className="text-sm text-slate-500">Authorize or reject custodian-initiated custody transfer requests before recipient acceptance</p>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : transfers.length === 0 ? (
        <EmptyState title="No Custody Transfers" description="Transfer requests initiated by Authorized Custodians will appear here." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Transfer ID</th>
                  <th className="px-4 py-3">Evidence</th>
                  <th className="px-4 py-3">From → To</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Authorization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{t.transfer_code}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-mono font-semibold">{t.evidence_code}</span> ({t.case_code})
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {t.from_user_name} → <span className="font-semibold">{t.to_user_name}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{t.reason}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={t.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {t.status === "pending_admin" ? (
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Remarks"
                            value={remarks[t.id] || ""}
                            onChange={(e) => setRemarks({ ...remarks, [t.id]: e.target.value })}
                            className="w-32 px-2 py-1 text-xs border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => handleAuthorize(t, true)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
                          >
                            Authorize Transfer
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAuthorize(t, false)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#DC2626] text-white hover:bg-red-700"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Processed</span>
                      )}
                    </td>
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

