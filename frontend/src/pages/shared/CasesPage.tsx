import React, { useEffect, useState } from "react";
import { Plus, Users, Eye } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import { caseService } from "../../services/forensicServices";
import { getApiErrorMessage } from "../../services/api";
import type { CaseItem } from "../../types";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton, EmptyState } from "../../components/common/LoadingSpinner";

export const CasesPage: React.FC<{ title?: string }> = ({ title = "Investigation Cases" }) => {
  const { user } = useAuth();
  const { addToast } = useNotifications();
  const isAdmin = user?.role_name === "Administrator";
  const isReadOnly = user?.role_name === "Evidence Officer";

  const [cases, setCases] = useState<CaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [selectedCase, setSelectedCase] = useState<CaseItem | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<CaseItem | null>(null);
  const [assignableUsers, setAssignableUsers] = useState<
    Array<{ id: number; user_code: string; full_name: string; role_name: string }>
  >([]);
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [newCase, setNewCase] = useState({
    title: "",
    description: "",
    category: "Cyber Incident",
    department: "Cyber Crime Unit",
    priority: "medium",
  });
  const [submitting, setSubmitting] = useState(false);

  const loadCases = async () => {
    setLoading(true);
    try {
      const items = await caseService.list({
        status: statusFilter || undefined,
        q: q || undefined,
      });
      setCases(items);
    } catch (err) {
      addToast({ type: "error", title: "Failed to load cases", message: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCases();
  }, [statusFilter]);

  const openCreateModal = async () => {
    setCreateOpen(true);
    if (isAdmin && assignableUsers.length === 0) {
      try {
        const users = await caseService.listAssignableUsers();
        setAssignableUsers(users);
      } catch {
        // ignore
      }
    }
  };

  const openAssignModal = async (c: CaseItem) => {
    setAssignTarget(c);
    setSelectedUserIds(c.assignments.map((a) => a.user_id));
    if (assignableUsers.length === 0) {
      try {
        const users = await caseService.listAssignableUsers();
        setAssignableUsers(users);
      } catch {
        // ignore
      }
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await caseService.create({ ...newCase, assigned_user_ids: selectedUserIds });
      addToast({ type: "success", title: "Case Created", message: `${newCase.title} created successfully.` });
      setCreateOpen(false);
      setNewCase({ title: "", description: "", category: "Cyber Incident", department: "Cyber Crime Unit", priority: "medium" });
      setSelectedUserIds([]);
      await loadCases();
    } catch (err) {
      addToast({ type: "error", title: "Creation Failed", message: getApiErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAssign = async () => {
    if (!assignTarget) return;
    setSubmitting(true);
    try {
      await caseService.assign(assignTarget.id, selectedUserIds);
      addToast({ type: "success", title: "Personnel Updated", message: `Updated assignments for ${assignTarget.case_code}` });
      setAssignTarget(null);
      await loadCases();
    } catch (err) {
      addToast({ type: "error", title: "Assignment Failed", message: getApiErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (c: CaseItem, status: string) => {
    try {
      await caseService.update(c.id, { status });
      addToast({ type: "success", title: "Case Updated", message: `${c.case_code} marked ${status}.` });
      await loadCases();
    } catch (err) {
      addToast({ type: "error", title: "Update Failed", message: getApiErrorMessage(err) });
    }
  };

  const toggleUser = (uid: number) => {
    setSelectedUserIds((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">{title}</h1>
          <p className="text-sm text-slate-500">
            {isReadOnly ? "Read-only access • Assigned investigation cases" : "Case-scoped forensic investigations"}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" /> Create Case
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3 items-center">
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && loadCases()}
          placeholder="Search case code or title..."
          className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg flex-1 min-w-[200px]"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="submitted">Submitted</option>
          <option value="closed">Closed</option>
        </select>
        <button
          type="button"
          onClick={loadCases}
          className="px-4 py-1.5 text-sm font-medium rounded-lg bg-[#0F172A] text-white hover:bg-slate-800"
        >
          Filter
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : cases.length === 0 ? (
        <EmptyState title="No Investigation Cases Found" description="No cases match your current filter or assignment scope." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Case ID</th>
                  <th className="px-4 py-3">Title & Department</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Evidence</th>
                  <th className="px-4 py-3">Assigned Personnel</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cases.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono font-semibold text-[#0F172A]">
                      {c.case_code}
                      {c.is_synthetic && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          fixture
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0F172A]">{c.title}</p>
                      <p className="text-xs text-slate-500">
                        {c.category} • {c.department}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={c.priority} />
                    </td>
                    <td className="px-4 py-3">
                      {isAdmin ? (
                        <select
                          value={c.status}
                          onChange={(e) => handleStatusChange(c, e.target.value)}
                          className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white"
                        >
                          <option value="active">active</option>
                          <option value="submitted">submitted</option>
                          <option value="closed">closed</option>
                        </select>
                      ) : (
                        <StatusBadge value={c.status} />
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{c.evidence_count}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{c.assignments.length} assigned</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => setSelectedCase(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 hover:bg-slate-50"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openAssignModal(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
                        >
                          <Users className="w-3.5 h-3.5" /> Assign
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Case Details Modal */}
      {selectedCase && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-lg font-bold text-[#0F172A]">
                  {selectedCase.case_code} — {selectedCase.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedCase.category} • {selectedCase.department}
                </p>
              </div>
              <StatusBadge value={selectedCase.status} />
            </div>
            <p className="text-sm text-slate-700">{selectedCase.description || "No additional description."}</p>
            <div>
              <h4 className="text-xs font-semibold uppercase text-slate-500 mb-2">Assigned Case Personnel</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {selectedCase.assignments.map((a) => (
                  <div key={a.user_id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <p className="font-semibold text-[#0F172A]">
                      {a.full_name} ({a.user_code})
                    </p>
                    <p className="text-slate-500">{a.role_name}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedCase(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F172A] text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Case Modal (Admin) */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0F172A]">Create Investigation Case</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Case Title</label>
              <input
                type="text"
                required
                value={newCase.title}
                onChange={(e) => setNewCase({ ...newCase, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <input
                  type="text"
                  value={newCase.category}
                  onChange={(e) => setNewCase({ ...newCase, category: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                <select
                  value={newCase.priority}
                  onChange={(e) => setNewCase({ ...newCase, priority: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
              <input
                type="text"
                value={newCase.department}
                onChange={(e) => setNewCase({ ...newCase, department: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={newCase.description}
                onChange={(e) => setNewCase({ ...newCase, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Personnel</label>
              <div className="max-h-32 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1">
                {assignableUsers.map((u) => (
                  <label key={u.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedUserIds.includes(u.id)}
                      onChange={() => toggleUser(u.id)}
                    />
                    <span className="font-medium">{u.full_name}</span>
                    <span className="text-slate-500">({u.role_name})</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] text-white"
              >
                {submitting ? "Creating..." : "Create Case"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Personnel Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0F172A]">Assign Personnel — {assignTarget.case_code}</h3>
            <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg p-3 space-y-2">
              {assignableUsers.map((u) => (
                <label key={u.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedUserIds.includes(u.id)}
                    onChange={() => toggleUser(u.id)}
                  />
                  <span className="font-medium">{u.full_name}</span>
                  <span className="text-slate-500">({u.role_name})</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAssign}
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] text-white"
              >
                {submitting ? "Saving..." : "Save Assignments"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

