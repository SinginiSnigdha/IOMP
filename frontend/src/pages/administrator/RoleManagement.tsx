import React, { useEffect, useState } from "react";
import { Shield } from "lucide-react";
import { adminService } from "../../services/forensicServices";
import { LoadingSkeleton } from "../../components/common/LoadingSpinner";
import { StatusBadge } from "../../components/common/StatusBadge";

interface RoleSummary {
  id: number;
  name: string;
  description: string;
  is_read_only: boolean;
  user_count: number;
  permissions: string[];
}

export const RoleManagement: React.FC = () => {
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminService
      .listRoles()
      .then(setRoles)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Role Management &amp; RBAC Matrix</h1>
        <p className="text-sm text-slate-500">
          Authoritative four-role security policy enforced across frontend, backend APIs, database scope, and smart contracts
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {roles.map((r) => (
          <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#2563EB]" />
                <h2 className="text-base font-bold text-[#0F172A]">{r.name}</h2>
              </div>
              <div className="flex items-center gap-2">
                {r.is_read_only && <StatusBadge value="Read-Only" />}
                <span className="text-xs font-semibold text-slate-500">{r.user_count} active users</span>
              </div>
            </div>
            <p className="text-xs text-slate-600">{r.description}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {r.permissions.map((p) => (
                <span key={p} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] border border-slate-200">
                  {p}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

