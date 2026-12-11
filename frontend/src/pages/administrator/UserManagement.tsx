import React, { useEffect, useState } from "react";
import { adminService } from "../../services/forensicServices";
import { useNotifications } from "../../context/NotificationContext";
import { getApiErrorMessage } from "../../services/api";
import type { User } from "../../types";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton } from "../../components/common/LoadingSpinner";

const ROLES = ["Administrator", "Evidence Officer", "Authorized Custodian", "Court Officer"];

export const UserManagement: React.FC = () => {
  const { addToast } = useNotifications();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setUsers(await adminService.listUsers());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRoleChange = async (u: User, role: string) => {
    try {
      await adminService.assignRole(u.id, role);
      addToast({ type: "success", title: "Role Assigned", message: `${u.full_name} is now ${role}.` });
      await load();
    } catch (err) {
      addToast({ type: "error", title: "Role Update Failed", message: getApiErrorMessage(err) });
    }
  };

  const handleToggleSuspend = async (u: User) => {
    const nextStatus = u.status === "suspended" ? "approved" : "suspended";
    try {
      await adminService.updateUserStatus(u.id, {
        status: nextStatus,
        is_active: nextStatus === "approved",
        reason: nextStatus === "suspended" ? "Suspended by Administrator" : "Reactivated by Administrator",
      });
      addToast({ type: "success", title: "Account Updated", message: `${u.user_code} is now ${nextStatus}.` });
      await load();
    } catch (err) {
      addToast({ type: "error", title: "Status Update Failed", message: getApiErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">User Management</h1>
        <p className="text-sm text-slate-500">Manage authorized personnel, role assignments, and account status</p>
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">User Code</th>
                  <th className="px-4 py-3">Name &amp; Email</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Role Assignment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Account Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{u.user_code}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0F172A]">{u.full_name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{u.department || "-"}</td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role_name}
                        disabled={u.status === "pending" || u.status === "rejected"}
                        onChange={(e) => handleRoleChange(u, e.target.value)}
                        className="text-xs border border-slate-300 rounded-lg px-2 py-1 bg-white disabled:opacity-50"
                      >
                        {!ROLES.includes(u.role_name) && <option value={u.role_name}>{u.role_name}</option>}
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={u.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.status === "approved" || u.status === "suspended" ? (
                        <button
                          type="button"
                          onClick={() => handleToggleSuspend(u)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                            u.status === "suspended"
                              ? "bg-[#16A34A] text-white hover:bg-emerald-700"
                              : "bg-red-50 text-[#DC2626] border border-red-200 hover:bg-red-100"
                          }`}
                        >
                          {u.status === "suspended" ? "Reactivate" : "Suspend User"}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Pending Review</span>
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

