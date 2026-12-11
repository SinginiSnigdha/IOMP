import React, { useEffect, useState } from "react";
import { adminService } from "../../services/forensicServices";
import { useNotifications } from "../../context/NotificationContext";
import { getApiErrorMessage } from "../../services/api";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton, EmptyState } from "../../components/common/LoadingSpinner";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";

interface RegItem {
  id: number;
  request_code: string;
  user_code: string;
  full_name: string;
  email: string;
  phone_number: string;
  department: string;
  employee_id: string;
  requested_role: string;
  assigned_role: string | null;
  supporting_doc_name: string | null;
  wallet_address: string | null;
  status: string;
  created_at: string;
}

const ASSIGNABLE_ROLES = ["Evidence Officer", "Authorized Custodian", "Court Officer", "Administrator"];

export const RegistrationRequests: React.FC = () => {
  const { addToast } = useNotifications();
  const [items, setItems] = useState<RegItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleSelections, setRoleSelections] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [confirmAction, setConfirmAction] = useState<{ item: RegItem; approved: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list: RegItem[] = await adminService.listRegistrations();
      setItems(list);
      const defaults: Record<number, string> = {};
      list.forEach((r) => {
        defaults[r.id] = r.assigned_role || r.requested_role;
      });
      setRoleSelections(defaults);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const executeReview = async () => {
    if (!confirmAction) return;
    const { item, approved } = confirmAction;
    setSubmitting(true);
    try {
      await adminService.reviewRegistration(item.id, {
        approved,
        assigned_role: approved ? roleSelections[item.id] : undefined,
        review_notes: notes[item.id] || (approved ? "Identity verified and approved" : "Rejected during review"),
      });
      addToast({
        type: approved ? "success" : "info",
        title: approved ? "Registration Approved" : "Registration Rejected",
        message: `${item.full_name} (${item.request_code}) updated.`,
      });
      setConfirmAction(null);
      await load();
    } catch (err) {
      addToast({ type: "error", title: "Review Failed", message: getApiErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Registration Requests</h1>
        <p className="text-sm text-slate-500">Verify applicant identity, approve or reject access, and assign authorized roles</p>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState title="No Registration Requests" description="All personnel registration requests will appear here for Administrator review." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Request ID</th>
                  <th className="px-4 py-3">Applicant</th>
                  <th className="px-4 py-3">Department &amp; ID</th>
                  <th className="px-4 py-3">Requested Role</th>
                  <th className="px-4 py-3">Assigned Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{r.request_code}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0F172A]">{r.full_name}</p>
                      <p className="text-xs text-slate-500">{r.email}</p>
                      {r.supporting_doc_name && <p className="text-[11px] text-slate-400">Doc: {r.supporting_doc_name}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p>{r.department}</p>
                      <p className="font-mono text-slate-500">{r.employee_id}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">{r.requested_role}</td>
                    <td className="px-4 py-3">
                      {r.status === "pending" ? (
                        <select
                          value={roleSelections[r.id] || r.requested_role}
                          onChange={(e) => setRoleSelections({ ...roleSelections, [r.id]: e.target.value })}
                          className="text-xs border border-slate-300 rounded-lg px-2 py-1 bg-white"
                        >
                          {ASSIGNABLE_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs font-medium">{r.assigned_role || "-"}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={r.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {r.status === "pending" ? (
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Review notes"
                            value={notes[r.id] || ""}
                            onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
                            className="w-32 px-2 py-1 text-xs border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ item: r, approved: true })}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#16A34A] text-white hover:bg-emerald-700"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ item: r, approved: false })}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#DC2626] text-white hover:bg-red-700"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Reviewed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.approved ? "Approve Registration & Assign Role" : "Reject Registration Request"}
        description={
          confirmAction?.approved
            ? `Approve ${confirmAction.item.full_name} and grant role '${roleSelections[confirmAction.item.id]}'?`
            : `Reject registration request ${confirmAction?.item.request_code} for ${confirmAction?.item.full_name}?`
        }
        confirmLabel={confirmAction?.approved ? "Approve & Assign" : "Reject Request"}
        danger={!confirmAction?.approved}
        loading={submitting}
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeReview}
      />
    </div>
  );
};

