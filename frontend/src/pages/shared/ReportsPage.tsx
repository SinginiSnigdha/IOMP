import React, { useEffect, useState } from "react";
import { Download, FilePlus } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import { caseService, evidenceService, reportService } from "../../services/forensicServices";
import { getApiErrorMessage } from "../../services/api";
import type { CaseItem, EvidenceItem, ReportItem } from "../../types";
import { LoadingSkeleton, EmptyState } from "../../components/common/LoadingSpinner";

export const ReportsPage: React.FC<{ title?: string }> = ({ title = "Forensic Reports" }) => {
  const { user } = useAuth();
  const { addToast } = useNotifications();
  const isAdmin = user?.role_name === "Administrator";
  const isCourt = user?.role_name === "Court Officer";

  const allowedTypes = isAdmin
    ? [
        "Evidence Registration Report",
        "Chain of Custody Report",
        "Case Summary Report",
        "Evidence Integrity Verification Report",
        "Court Verification Report",
        "Administrative Audit Report",
      ]
    : isCourt
    ? [
        "Court Verification Report",
        "Evidence Integrity Verification Report",
        "Chain of Custody Report",
        "Case Summary Report",
      ]
    : ["Evidence Registration Report", "Chain of Custody Report", "Case Summary Report"];

  const [reports, setReports] = useState<ReportItem[]>([]);
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [evidences, setEvidences] = useState<EvidenceItem[]>([]);
  const [reportType, setReportType] = useState(allowedTypes[0]);
  const [caseId, setCaseId] = useState("");
  const [evidenceId, setEvidenceId] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [repList, caseList, evRes] = await Promise.all([
        reportService.list(),
        caseService.list().catch(() => []),
        evidenceService.list({ page: 1, page_size: 100 }).catch(() => ({ items: [] })),
      ]);
      setReports(repList);
      setCases(caseList);
      setEvidences(evRes.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const rep = await reportService.generate({
        report_type: reportType,
        case_id: caseId ? Number(caseId) : undefined,
        evidence_id: evidenceId ? Number(evidenceId) : undefined,
      });
      addToast({ type: "success", title: "PDF Report Generated", message: `${rep.report_code} is ready for download.` });
      await load();
    } catch (err) {
      addToast({ type: "error", title: "Generation Failed", message: getApiErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">{title}</h1>
        <p className="text-sm text-slate-500">Generate and export SHA-256 fingerprinted PDF forensic reports</p>
      </div>

      <form onSubmit={handleGenerate} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {allowedTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Case (Optional)</label>
          <select
            value={caseId}
            onChange={(e) => setCaseId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All / System-wide</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.case_code} — {c.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Evidence Item (Optional)</label>
          <select
            value={evidenceId}
            onChange={(e) => setEvidenceId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">None (Case/System level)</option>
            {evidences.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.evidence_code} — {ev.title}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60"
        >
          <FilePlus className="w-4 h-4" />
          {generating ? "Generating PDF..." : "Generate Report"}
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : reports.length === 0 ? (
        <EmptyState title="No Reports Generated Yet" description="Use the form above to generate an official PDF forensic report." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Report ID</th>
                <th className="px-4 py-3">Type & Title</th>
                <th className="px-4 py-3">PDF SHA-256</th>
                <th className="px-4 py-3">Generated</th>
                <th className="px-4 py-3 text-right">Export</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono font-semibold">{r.report_code}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#0F172A]">{r.title}</p>
                    <p className="text-xs text-slate-500">{r.report_type}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{r.sha256_hash.slice(0, 20)}...</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => reportService.download(r.id, r.report_code)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F172A] text-white hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" /> Download PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

