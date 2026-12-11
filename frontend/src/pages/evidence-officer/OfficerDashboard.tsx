import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from "recharts";
import { dashboardService } from "../../services/forensicServices";
import { StatCard } from "../../components/common/StatCard";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton } from "../../components/common/LoadingSpinner";

interface OfficerSummary {
  read_only: boolean;
  stats: {
    assigned_cases: number;
    visible_evidence: number;
    verified_evidence: number;
    pending_verification: number;
    recent_custody_activities: number;
  };
  evidence_preview: Array<{
    id: number;
    evidence_code: string;
    title: string;
    file_type: string;
    status: string;
    current_custodian: string;
  }>;
  recent_activity: Array<{
    id: number;
    event_type: string;
    evidence_code: string;
    actor_name: string;
    timestamp: string;
  }>;
  charts: {
    evidence_by_type: Array<{ type: string; count: number }>;
  };
}

export const OfficerDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<OfficerSummary | null>(null);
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
          <h1 className="text-2xl font-bold text-[#0F172A]">Evidence Officer Dashboard</h1>
          <p className="text-sm text-slate-500">Read-only access</p>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
          Strictly Read-Only Mode • No Mutation Controls Exposed
        </span>
      </div>

      {/* 4 top KPI cards matching mockup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Assigned cases" value={s.assigned_cases} />
        <StatCard label="Visible evidence" value={s.visible_evidence} />
        <StatCard label="Verified evidence" value={s.verified_evidence} accent="success" />
        <StatCard label="Pending verification" value={s.pending_verification} accent="warning" />
      </div>

      {/* Main mockup two-column block */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Evidence registry</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {data.evidence_preview.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">No evidence in your assigned cases yet.</p>
              ) : (
                data.evidence_preview.slice(0, 4).map((ev) => (
                  <div key={ev.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <span className="font-mono font-bold text-[#0F172A] w-20">{ev.evidence_code}</span>
                    <span className="flex-1 text-slate-700 font-medium truncate">
                      {ev.title} <span className="text-xs text-slate-400">({ev.file_type})</span>
                    </span>
                    <StatusBadge value={ev.status} />
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate("/officer/evidence")}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              View details
            </button>
            <button
              type="button"
              onClick={() => navigate("/officer/evidence")}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Search / filter
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">Status &amp; activity</h2>
          {data.recent_activity.length === 0 ? (
            <p className="text-xs text-slate-500">No recent custody updates.</p>
          ) : (
            <ul className="space-y-3 text-sm text-slate-700">
              {data.recent_activity.slice(0, 5).map((act) => (
                <li key={act.id} className="text-xs">
                  <span className="font-semibold text-[#0F172A]">• {act.event_type.replace(/_/g, " ")}</span>
                  <span className="block text-slate-500 pl-3">
                    {act.evidence_code} • {act.actor_name}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Evidence Type Distribution */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-sm font-bold text-[#0F172A] mb-4">Evidence Type Distribution</h2>
        <div className="h-48">
          <ResponsiveContainer width="100%" height={192}>
            <BarChart data={data.charts.evidence_by_type}>
              <XAxis dataKey="type" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#2563EB" barSize={56} radius={[6, 6, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
