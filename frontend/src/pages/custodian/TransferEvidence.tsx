import React, { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { caseService, custodyService, evidenceService } from "../../services/forensicServices";
import { useNotifications } from "../../context/NotificationContext";
import { getApiErrorMessage } from "../../services/api";
import type { EvidenceItem } from "../../types";

interface CustodianOption {
  id: number;
  user_code: string;
  full_name: string;
  email: string;
}

export const TransferEvidence: React.FC = () => {
  const { addToast } = useNotifications();
  const [myEvidence, setMyEvidence] = useState<EvidenceItem[]>([]);
  const [selectedEvId, setSelectedEvId] = useState("");
  const [custodians, setCustodians] = useState<CustodianOption[]>([]);
  const [toUserId, setToUserId] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    evidenceService.list({ mine_only: true, page: 1, page_size: 100 }).then((res) => {
      const items: EvidenceItem[] = res.items || [];
      setMyEvidence(items);
      if (items.length > 0) setSelectedEvId(String(items[0].id));
    });
  }, []);

  useEffect(() => {
    const ev = myEvidence.find((e) => String(e.id) === selectedEvId);
    if (!ev) {
      setCustodians([]);
      return;
    }
    caseService.listCaseCustodians(ev.case_id).then((list: CustodianOption[]) => {
      const eligible = list.filter((c) => c.id !== ev.current_custodian_id);
      setCustodians(eligible);
      setToUserId(eligible.length > 0 ? String(eligible[0].id) : "");
    });
  }, [selectedEvId, myEvidence]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvId || !toUserId) return;
    setSubmitting(true);
    try {
      const tr = await custodyService.requestTransfer({
        evidence_id: Number(selectedEvId),
        to_user_id: Number(toUserId),
        reason,
      });
      addToast({
        type: "success",
        title: `Transfer ${tr.transfer_code} Requested`,
        message: "Sent to Administrator for authorization.",
      });
      setReason("");
    } catch (err) {
      addToast({ type: "error", title: "Transfer Request Failed", message: getApiErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Request Custody Transfer</h1>
        <p className="text-sm text-slate-500">
          Current custody remains yours until Administrator authorizes and the receiving custodian accepts.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Evidence Currently in Your Custody</label>
          <select
            required
            value={selectedEvId}
            onChange={(e) => setSelectedEvId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {myEvidence.length === 0 ? (
              <option value="">No evidence currently held</option>
            ) : (
              myEvidence.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.evidence_code} — {ev.title} (Case {ev.case_code})
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Receiving Authorized Custodian (Case-Scoped)</label>
          <select
            required
            value={toUserId}
            onChange={(e) => setToUserId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {custodians.length === 0 ? (
              <option value="">No other eligible custodians assigned to this case</option>
            ) : (
              custodians.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.user_code})
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Transfer Reason / Forensic Purpose</label>
          <textarea
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Handing over disk image to Lab Custodian Two for malware artifact extraction"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !selectedEvId || !toUserId}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          {submitting ? "Submitting..." : "Request Transfer"}
        </button>
      </form>
    </div>
  );
};

