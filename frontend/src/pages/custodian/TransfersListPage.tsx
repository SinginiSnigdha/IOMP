import React, { useEffect, useState } from "react";
import { custodyService } from "../../services/forensicServices";
import { useNotifications } from "../../context/NotificationContext";
import { getApiErrorMessage } from "../../services/api";
import type { TransferItem } from "../../types";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton, EmptyState } from "../../components/common/LoadingSpinner";

export const TransfersListPage: React.FC<{ direction: "incoming" | "outgoing" }> = ({ direction }) => {
  const { addToast } = useNotifications();
  const [items, setItems] = useState<TransferItem[]>([]);
  const [remarks, setRemarks] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setItems(await custodyService.listTransfers({ direction }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [direction]);

  const handleRespond = async (t: TransferItem, accept: boolean) => {
    try {
      await custodyService.respondTransfer(t.id, {
        accept,
        remarks: remarks[t.id] || (accept ? "Custody accepted and verified" : "Custody declined by recipient"),
      });
      addToast({
        type: accept ? "success" : "warning",
        title: accept ? "Custody Accepted" : "Transfer Rejected",
        message: `${t.evidence_code} (${t.transfer_code}) updated.`,
      });
      await load();
    } catch (err) {
      addToast({ type: "error", title: "Action Failed", message: getApiErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">
          {direction === "incoming" ? "Incoming Custody Transfers" : "Outgoing Custody Transfers"}
        </h1>
        <p className="text-sm text-slate-500">
          {direction === "incoming"
            ? "Accept or reject Administrator-authorized transfers assigned to you"
            : "Track outgoing transfer requests, Administrator authorization, and recipient acceptance"}
        </p>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          title={`No ${direction} transfers`}
          description={`No ${direction} custody transfer requests recorded.`}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Transfer ID</th>
                  <th className="px-4 py-3">Evidence</th>
                  <th className="px-4 py-3">From / To</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  {direction === "incoming" && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((t) => (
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
                    {direction === "incoming" && (
                      <td className="px-4 py-3 text-right">
                        {t.status === "authorized" ? (
                          <div className="inline-flex items-center gap-2">
                            <input
                              type="text"
                              placeholder="Remarks"
                              value={remarks[t.id] || ""}
                              onChange={(e) => setRemarks({ ...remarks, [t.id]: e.target.value })}
                              className="w-28 px-2 py-1 text-xs border border-slate-300 rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() => handleRespond(t, true)}
                              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#16A34A] text-white hover:bg-emerald-700"
                            >
                              Accept Transfer
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRespond(t, false)}
                              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#DC2626] text-white hover:bg-red-700"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {t.status === "pending_admin" ? "Awaiting Admin" : "Completed"}
                          </span>
                        )}
                      </td>
                    )}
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

