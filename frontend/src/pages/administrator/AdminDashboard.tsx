import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, Legend } from "recharts";
import { dashboardService } from "../../services/forensicServices";
import { StatCard } from "../../components/common/StatCard";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton } from "../../components/common/LoadingSpinner";

const CHART_COLORS = ["#0F172A", "#2563EB", "#16A34A", "#F59E0B"];

interface AdminSummary {
  stats: {
    total_users: number;
    active_users: number;
    pending_registrations: number;
    total_cases: number;
    active_cases: number;
    registered_evidence: number;
    pending_transfers: number;
    integrity_failures: number;
    failed_logins: number;
    unresolved_alerts: number;
  };
  charts: {
    role_distribution: Array<{ name: string; value: number }>;
    evidence_by_category: Array<{ category: string; count: number }>;
  };
  recent_registrations: Array<{
    id: number;
    request_code: string;
    full_name: string;
    requested_role: string;
    status: string;
  }>;
  pending_transfer_requests: Array<{
    id: number;
    transfer_code: string;
    evidence_code: string;
    from_user: string;
    to_user: string;
    status: string;
  }>;
  recent_cases: Array<{
    id: number;
    case_code: string;
    title: string;
    status: string;
    priority: string;
  }>;
  recent_activity: Array<{
    id: number;
    action: string;
    actor_email: string;
    resource: string;
    status: string;
    created_at: string;
  }>;
  health: {
    blockchain: { connected: boolean; status: string; block_number: number | null };
    ipfs: { connected: boolean; mode: string };
    database: { status: string };
    api: { status: string };
  };
}

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<AdminSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dashboardService
      .summary()
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <LoadingSkeleton rows={5} />;

  const s = data.stats;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Administrator Dashboard</h1>
        <p className="text-sm text-slate-500">Role-based secure access • Live system governance and oversight</p>
      </div>

      {/* Primary KPI row matching mockup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total users" value={s.total_users} sublabel={`${s.active_users} active`} />
        <StatCard
          label="Pending registrations"
          value={s.pending_registrations}
          accent={s.pending_registrations > 0 ? "warning" : "default"}
          sublabel="Awaiting review"
        />
        <StatCard label="Active cases" value={s.active_cases} sublabel={`${s.total_cases} total cases`} />
        <StatCard
          label="Pending transfers"
          value={s.pending_transfers}
          accent={s.pending_transfers > 0 ? "blue" : "default"}
          sublabel={`${s.registered_evidence} registered evidence`}
        />
      </div>

      {/* Secondary KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Registered evidence" value={s.registered_evidence} />
        <StatCard label="Integrity failures" value={s.integrity_failures} accent={s.integrity_failures > 0 ? "danger" : "success"} />
        <StatCard label="Failed login attempts" value={s.failed_logins} accent={s.failed_logins > 0 ? "warning" : "default"} />
        <StatCard label="Security alerts" value={s.unresolved_alerts} accent={s.unresolved_alerts > 0 ? "danger" : "default"} />
      </div>

      {/* Main mockup two-column block */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Registration requests</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {data.recent_registrations.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">No registration requests submitted yet.</p>
              ) : (
                data.recent_registrations.map((r) => (
                  <div key={r.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <span className="font-mono font-bold text-[#0F172A] w-24">{r.request_code}</span>
                    <span className="flex-1 text-slate-700 font-medium">
                      {r.full_name} — {r.requested_role}
                    </span>
                    <StatusBadge value={r.status} />
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate("/admin/registrations")}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Review requests
            </button>
            <button
              type="button"
              onClick={() => navigate("/admin/transfers")}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Authorize transfer
            </button>
          </div>
        </div>

        {/* Status & Activity Panel */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">Status &amp; activity</h2>
          <ul className="space-y-3 text-sm text-slate-700">
            <li className="flex items-center justify-between">
              <span>• Blockchain network</span>
              <StatusBadge value={data.health.blockchain.connected ? "online" : "offline"} />
            </li>
            <li className="flex items-center justify-between">
              <span>• IPFS storage</span>
              <StatusBadge value={data.health.ipfs.connected ? "online" : data.health.ipfs.mode} />
            </li>
            <li className="flex items-center justify-between">
              <span>• Database</span>
              <StatusBadge value={data.health.database.status} />
            </li>
            <li className="flex items-center justify-between">
              <span>• Authentication server</span>
              <StatusBadge value={data.health.api.status} />
            </li>
          </ul>
          <div className="pt-3 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Recent Audit Events</p>
            <div className="space-y-2 text-xs">
              {data.recent_activity.slice(0, 4).map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2">
                  <span className="truncate text-slate-700 font-medium">{a.action}</span>
                  <StatusBadge value={a.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Analytics & Operational Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-sm font-bold text-[#0F172A] mb-4">Role Distribution</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height={224}>
              <PieChart>
                <Pie
                  data={data.charts.role_distribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  outerRadius={68}
                  isAnimationActive={false}
                  label
                >
                  {data.charts.role_distribution.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-sm font-bold text-[#0F172A] mb-4">Evidence Records by Category</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height={224}>
              <BarChart data={data.charts.evidence_by_category}>
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" barSize={56} radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Pending Custody Transfers & Recent Cases */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#0F172A]">Pending Custody Transfer Authorizations</h2>
            <button type="button" onClick={() => navigate("/admin/transfers")} className="text-xs font-semibold text-[#2563EB] hover:underline">
              Manage all
            </button>
          </div>
          {data.pending_transfer_requests.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No custody transfers currently awaiting Administrator authorization.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {data.pending_transfer_requests.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-mono font-semibold">{t.transfer_code}</span> • {t.evidence_code} ({t.from_user} → {t.to_user})
                  </div>
                  <StatusBadge value={t.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#0F172A]">Recent Investigation Cases</h2>
            <button type="button" onClick={() => navigate("/admin/cases")} className="text-xs font-semibold text-[#2563EB] hover:underline">
              View all
            </button>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {data.recent_cases.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-mono font-semibold">{c.case_code}</span> — {c.title}
                </div>
                <StatusBadge value={c.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
