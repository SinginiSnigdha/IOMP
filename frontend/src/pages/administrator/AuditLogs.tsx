import React, { useEffect, useState } from "react";
import { adminService } from "../../services/forensicServices";
import { useNotifications } from "../../context/NotificationContext";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton } from "../../components/common/LoadingSpinner";

interface AuditEntry {
  id: number;
  actor_email: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string;
  status: string;
  ip_address: string;
  details: string;
  created_at: string;
}

interface SecurityAlertItem {
  id: number;
  alert_type: string;
  severity: string;
  title: string;
  description: string;
  resolved: boolean;
  created_at: string;
}

export const AuditLogs: React.FC = () => {
  const { addToast } = useNotifications();
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlertItem[]>([]);
  const [failedLogins, setFailedLogins] = useState<
    Array<{ id: number; identifier: string; ip_address: string; reason: string; attempted_at: string }>
  >([]);
  const [actionFilter, setActionFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [logRes, secRes] = await Promise.all([
        adminService.getAuditLogs({ action: actionFilter || undefined }),
        adminService.getSecurityAlerts(),
      ]);
      setLogs(logRes);
      setAlerts(secRes.alerts || []);
      setFailedLogins(secRes.failed_logins || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleResolve = async (id: number) => {
    await adminService.resolveAlert(id);
    addToast({ type: "success", title: "Alert Resolved" });
    await load();
  };

  if (loading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Audit Logs &amp; Security Monitoring</h1>
        <p className="text-sm text-slate-500">Append-only operational audit trail, security alerts, and authentication anomalies</p>
      </div>

      {alerts.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F172A]">Security Alerts</h2>
          <div className="space-y-2">
            {alerts.map((a) => (
              <div key={a.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusBadge value={a.severity} />
                    <span className="font-semibold text-[#0F172A]">{a.title}</span>
                  </div>
                  <p className="text-slate-600 mt-1">{a.description}</p>
                </div>
                {!a.resolved ? (
                  <button
                    type="button"
                    onClick={() => handleResolve(a.id)}
                    className="px-3 py-1 rounded-lg bg-[#0F172A] text-white font-medium shrink-0"
                  >
                    Resolve
                  </button>
                ) : (
                  <StatusBadge value="confirmed" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex gap-3 items-center">
        <input
          type="text"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          placeholder="Filter by action (e.g. UNAUTHORIZED, EVIDENCE, TRANSFER)..."
          className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
        />
        <button type="button" onClick={load} className="px-4 py-1.5 text-sm font-semibold rounded-lg bg-[#2563EB] text-white">
          Filter
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="px-4 py-2.5">
                    <span className="font-medium text-[#0F172A]">{l.actor_email || "system"}</span>
                    <span className="block text-[11px] text-slate-400">{l.actor_role}</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold">{l.action}</td>
                  <td className="px-4 py-2.5 font-mono">
                    {l.resource_type}:{l.resource_id}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge value={l.status} />
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 max-w-xs truncate" title={l.details}>
                    {l.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {failedLogins.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#0F172A] mb-3">Recent Failed Login Attempts</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {failedLogins.map((f) => (
              <div key={f.id} className="py-2 flex justify-between">
                <span>
                  <span className="font-mono font-semibold">{f.identifier}</span> ({f.ip_address}) — {f.reason}
                </span>
                <span className="text-slate-400">{new Date(f.attempted_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

