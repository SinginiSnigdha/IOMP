import React, { useEffect, useState } from "react";
import { Blocks } from "lucide-react";
import { evidenceService, verificationService } from "../../services/forensicServices";
import type { EvidenceItem } from "../../types";
import { StatusBadge } from "../../components/common/StatusBadge";

export const BlockchainVerification: React.FC = () => {
  const [evidences, setEvidences] = useState<EvidenceItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [bcData, setBcData] = useState<{
    evidence_code: string;
    db_tx_hash: string | null;
    db_confirmed: boolean;
    onchain: Record<string, unknown>;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    evidenceService.list({ page: 1, page_size: 100 }).then((res) => {
      const list = res.items || [];
      setEvidences(list);
      if (list.length > 0) setSelectedId(String(list[0].id));
    });
  }, []);

  const checkOnChain = async () => {
    if (!selectedId) return;
    setLoading(true);
    try {
      setBcData(await verificationService.blockchainCheck(Number(selectedId)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Blockchain Commitment Verification</h1>
        <p className="text-sm text-slate-500">Query Ethereum smart contract EvidenceRegistry.sol directly to inspect immutable commitments</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap gap-3 items-center">
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="flex-1 min-w-[260px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          {evidences.map((e) => (
            <option key={e.id} value={e.id}>
              {e.evidence_code} — {e.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={checkOnChain}
          disabled={loading || !selectedId}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold"
        >
          <Blocks className="w-4 h-4" /> {loading ? "Querying..." : "Verify Blockchain Record"}
        </button>
      </div>

      {bcData && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F172A]">{bcData.evidence_code} On-Chain State</h2>
            <StatusBadge value={bcData.onchain.exists ? "confirmed" : "offline"} />
          </div>
          <p>Recorded Transaction Hash: <span className="font-mono break-all">{bcData.db_tx_hash || "Not anchored"}</span></p>
          <pre className="bg-slate-50 border border-slate-200 rounded-lg p-4 overflow-x-auto font-mono text-[11px]">
            {JSON.stringify(bcData.onchain, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};

