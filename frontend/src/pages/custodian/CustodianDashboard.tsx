import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Wallet } from "lucide-react";
import { dashboardService } from "../../services/forensicServices";
import { StatCard } from "../../components/common/StatCard";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton } from "../../components/common/LoadingSpinner";

interface CustodianSummary {
  stats: {
    evidence_in_custody: number;
    registered_evidence: number;
    incoming_transfers: number;
    outgoing_transfers: number;
    pending_transfer_approvals: number;
  };
  incoming_requests: Array<{
    id: number;
    transfer_code: string;
    evidence_code: string;
    evidence_title: string;
    from_user_name: string;
    status: string;
  }>;
  recent_transactions: Array<{
    tx_hash: string;
    contract: string;
    function: string;
    status: string;
    created_at: string;
  }>;
  wallet_address: string | null;
  health: {
    blockchain: { connected: boolean };
    ipfs: { connected: boolean; mode: string };
  };
}

export const CustodianDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<CustodianSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dashboardService
      .summary()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <LoadingSkeleton rows={5} />;
  const s = data.stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Authorized Custodian Dashboard</h1>
          <p className="text-sm text-slate-500">Role-based secure access • Evidence acquisition, encryption, IPFS &amp; custody transfers</p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs">
          <Wallet className="w-4 h-4 text-[#2563EB]" />
          <span className="text-slate-500">Wallet:</span>
          <span className="font-mono font-medium text-[#0F172A]">
            {data.wallet_address ? `${data.wallet_address.slice(0, 8)}...${data.wallet_address.slice(-4)}` : "Server Signer / Unlinked"}
          </span>
        </div>
      </div>

      {/* 4 top KPI cards matching mockup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Evidence in custody" value={s.evidence_in_custody} />
        <StatCard label="Registered evidence" value={s.registered_evidence} />
        <StatCard label="Incoming transfers" value={s.incoming_transfers} accent={s.incoming_transfers > 0 ? "blue" : "default"} />
        <StatCard label="Outgoing transfers" value={s.outgoing_transfers} sublabel={`${s.pending_transfer_approvals} awaiting admin`} />
      </div>

      {/* Main mockup two-column block */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Incoming custody requests</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {data.incoming_requests.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">No incoming custody transfers awaiting your acceptance.</p>
              ) : (
                data.incoming_requests.map((req) => (
                  <div key={req.id} className="py-3 flex flex-wrap items-center justify-between gap-4 text-sm">
                    <div>
                      <span className="font-mono font-bold text-[#0F172A] mr-3">{req.evidence_code}</span>
                      <span className="text-slate-700 font-medium">{req.evidence_title}</span>
                      <p className="text-xs text-slate-500 mt-0.5">From: {req.from_user_name} ({req.transfer_code})</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge value={req.status} />
                      <span className="text-xs text-slate-500">Awaiting acceptance</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate("/custodian/upload")}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Upload evidence
            </button>
            <button
              type="button"
              onClick={() => navigate("/custodian/incoming-transfers")}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Accept / reject
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">Status &amp; activity</h2>
          <ul className="space-y-3 text-sm text-slate-700">
            <li className="flex items-center justify-between">
              <span>• SHA-256 hash</span>
              <StatusBadge value="active" />
            </li>
            <li className="flex items-center justify-between">
              <span>• AES-256 encryption</span>
              <StatusBadge value="active" />
            </li>
            <li className="flex items-center justify-between">
              <span>• IPFS upload</span>
              <StatusBadge value={data.health.ipfs.connected ? "online" : data.health.ipfs.mode} />
            </li>
            <li className="flex items-center justify-between">
              <span>• Blockchain registration</span>
              <StatusBadge value={data.health.blockchain.connected ? "online" : "offline"} />
            </li>
          </ul>
          <div className="pt-3 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Recent Transactions</p>
            {data.recent_transactions.length === 0 ? (
              <p className="text-xs text-slate-400">No confirmed on-chain transactions yet.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {data.recent_transactions.map((tx) => (
                  <div key={tx.tx_hash} className="font-mono text-slate-600 truncate">
                    {tx.function}: {tx.tx_hash.slice(0, 16)}...
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

