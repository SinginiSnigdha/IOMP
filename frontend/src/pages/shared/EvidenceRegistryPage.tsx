import React, { useEffect, useState } from "react";
import { Eye, Search } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import { caseService, evidenceService } from "../../services/forensicServices";
import { getApiErrorMessage } from "../../services/api";
import type { CaseItem, EvidenceItem } from "../../types";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton, EmptyState } from "../../components/common/LoadingSpinner";
import { EvidenceDetailsModal } from "../../components/evidence/EvidenceDetailsModal";

export const EvidenceRegistryPage: React.FC<{ mineOnly?: boolean; title?: string }> = ({
  mineOnly = false,
  title,
}) => {
  const { user } = useAuth();
  const { addToast } = useNotifications();
  const isReadOnly = user?.role_name === "Evidence Officer";

  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [caseId, setCaseId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<EvidenceItem | null>(null);

  const pageSize = 10;

  const load = async (targetPage = page) => {
    setLoading(true);
    try {
      const [evRes, caseRes] = await Promise.all([
        evidenceService.list({
          case_id: caseId ? Number(caseId) : undefined,
          status: statusFilter || undefined,
          mine_only: mineOnly,
          q: q || undefined,
          page: targetPage,
          page_size: pageSize,
        }),
        caseService.list().catch(() => []),
      ]);
      setItems(evRes.items || []);
      setTotal(evRes.total || 0);
      setCases(caseRes);
    } catch (err) {
      addToast({ type: "error", title: "Failed to load evidence", message: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(1);
    setPage(1);
  }, [mineOnly, caseId, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            {title || (mineOnly ? "My Evidence in Custody" : "Evidence Registry")}
          </h1>
          <p className="text-sm text-slate-500">
            {isReadOnly
              ? "Read-only access • Inspect cryptographic fingerprints, IPFS CIDs, and custody status"
              : "Cryptographically hashed, AES-256-GCM encrypted, and IPFS-indexed evidence records"}
          </p>
        </div>
        {isReadOnly && (
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
            Read-Only Mode Enforced
          </span>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load(1)}
            placeholder="Search evidence ID, filename, SHA-256, or CID..."
            className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={caseId}
          onChange={(e) => setCaseId(e.target.value)}
          className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Authorized Cases</option>
          {cases.map((c) => (
            <option key={c.id} value={c.id}>
              {c.case_code} — {c.title}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          <option value="registered">Registered (On-Chain)</option>
          <option value="awaiting_blockchain">Awaiting Blockchain</option>
          <option value="local_test">Local Test Fixture</option>
        </select>
        <button
          type="button"
          onClick={() => load(1)}
          className="px-4 py-1.5 text-sm font-medium rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
        >
          Search / Filter
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No Evidence Records Found"
          description="Try clearing search filters or check assigned cases."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Evidence ID</th>
                  <th className="px-4 py-3">Case</th>
                  <th className="px-4 py-3">Title & File</th>
                  <th className="px-4 py-3">SHA-256 / CID</th>
                  <th className="px-4 py-3">Current Custodian</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono font-semibold text-[#0F172A]">
                      {ev.evidence_code}
                      {ev.is_synthetic && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          fixture
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-700">{ev.case_code}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0F172A]">{ev.title}</p>
                      <p className="text-xs text-slate-500">
                        {ev.original_filename} • {ev.file_size} B
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      <div>SHA: {ev.sha256_hash.slice(0, 14)}...</div>
                      <div className="text-slate-400">
                        CID: {ev.ipfs_cid ? `${ev.ipfs_cid.slice(0, 14)}...` : "none"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-[#0F172A]">{ev.current_custodian_name}</p>
                      <p className="text-slate-400">{ev.current_custodian_code}</p>
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <StatusBadge value={ev.status} />
                      {ev.latest_verification && (
                        <div>
                          <StatusBadge value={ev.latest_verification.summary_badge} />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelected(ev)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 hover:bg-slate-50"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing page {page} of {totalPages} ({total} total records)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  const p = page - 1;
                  setPage(p);
                  load(p);
                }}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => {
                  const p = page + 1;
                  setPage(p);
                  load(p);
                }}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      <EvidenceDetailsModal evidence={selected} onClose={() => setSelected(null)} />
    </div>
  );
};

