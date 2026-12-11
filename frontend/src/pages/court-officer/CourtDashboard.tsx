import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { dashboardService } from "../../services/forensicServices";
import { StatCard } from "../../components/common/StatCard";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton } from "../../components/common/LoadingSpinner";

interface CourtSummary {
  stats: {
    submitted_cases: number;
    verified_evidence: number;
    pending_verification: number;
    integrity_failures: number;
    completed_reports: number;
  };
  featured_verification: {
    evidence_id: number;
    evidence_code: string;
    registered_sha256: string;
    computed_sha256: string | null;
    outcome: string;
    summary_badge: string;
  } | null;
  recent_verifications: Array<{
    id: number;
    verification_code: string;
    evidence_code: string;
    outcome: string;
    summary_badge: string;
    verified_at: string;
  }>;
  health: {
    blockchain: { connected: boolean };
    ipfs: { connected: boolean; mode: string };
  };
}

export const CourtDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<CourtSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dashboardService
      .summary()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <LoadingSkeleton rows={5} />;
  const s = data.stats;
  const feat = data.featured_verification;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Court Officer Dashboard</h1>
        <p className="text-sm text-slate-500">
          Role-based secure access • Independent evidence integrity, custody &amp; blockchain verification
        </p>
      </div>

      {/* 4 top KPI cards matching mockup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Submitted cases" value={s.submitted_cases} />
        <StatCard label="Verified evidence" value={s.verified_evidence} accent="success" />
        <StatCard label="Pending verification" value={s.pending_verification} accent="warning" />
        <StatCard label="Integrity failures" value={s.integrity_failures} accent={s.integrity_failures > 0 ? "danger" : "default"} />
      </div>

      {/* Main mockup two-column block (clean spacing, zero label overlap) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Evidence verification portal</h2>
            {!feat ? (
              <p className="py-6 text-sm text-slate-500">No submitted evidence items available in your assigned cases.</p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 text-sm">
                <div className="py-3 grid grid-cols-12 items-center gap-3">
                  <span className="col-span-4 font-bold text-[#0F172A]">Evidence ID</span>
                  <span className="col-span-5 font-mono text-slate-800">{feat.evidence_code}</span>
                  <div className="col-span-3 text-right">
                    <StatusBadge value={feat.summary_badge} />
                  </div>
                </div>
                <div className="py-3 grid grid-cols-12 items-center gap-3">
                  <span className="col-span-4 font-bold text-[#0F172A]">Registered hash</span>
                  <span className="col-span-5 font-mono text-xs text-slate-700 truncate" title={feat.registered_sha256}>
                    {feat.registered_sha256.slice(0, 12)}...{feat.registered_sha256.slice(-8)}
                  </span>
                  <span className="col-span-3 text-right text-xs text-slate-500">SHA-256</span>
                </div>
                <div className="py-3 grid grid-cols-12 items-center gap-3">
                  <span className="col-span-4 font-bold text-[#0F172A]">Computed hash</span>
                  <span className="col-span-5 font-mono text-xs text-slate-700 truncate" title={feat.computed_sha256 || ""}>
                    {feat.computed_sha256
                      ? `${feat.computed_sha256.slice(0, 12)}...${feat.computed_sha256.slice(-8)}`
                      : "Pending verification"}
                  </span>
                  <div className="col-span-3 text-right">
                    {feat.computed_sha256 ? (
                      <StatusBadge value={feat.computed_sha256 === feat.registered_sha256 ? "Match" : "Hash Mismatch"} />
                    ) : (
                      <StatusBadge value="Pending" />
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate("/court/verify")}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Verify evidence
            </button>
            <button
              type="button"
              onClick={() => navigate("/court/reports")}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Download report
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">Status &amp; activity</h2>
          <ul className="space-y-3 text-sm text-slate-700">
            <li className="flex items-center justify-between">
              <span>• Hash comparison</span>
              <StatusBadge value="active" />
            </li>
            <li className="flex items-center justify-between">
              <span>• Blockchain record</span>
              <StatusBadge value={data.health.blockchain.connected ? "online" : "offline"} />
            </li>
            <li className="flex items-center justify-between">
              <span>• Custody history</span>
              <StatusBadge value="active" />
            </li>
            <li className="flex items-center justify-between">
              <span>• Custodian authorization</span>
              <StatusBadge value="active" />
            </li>
          </ul>
          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            Note: Technical evidence integrity verification does not independently establish legal admissibility.
          </p>
        </div>
      </div>

      {/* Recent Verifications */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#0F172A]">Recent Court Verifications</h2>
          <button type="button" onClick={() => navigate("/court/history")} className="text-xs font-semibold text-[#2563EB] hover:underline">
            View full history
          </button>
        </div>
        {data.recent_verifications.length === 0 ? (
          <p className="text-xs text-slate-500">No verification records yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {data.recent_verifications.map((v) => (
              <div key={v.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-mono font-semibold">{v.verification_code}</span> • {v.evidence_code} — {v.outcome}
                </div>
                <StatusBadge value={v.summary_badge} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

