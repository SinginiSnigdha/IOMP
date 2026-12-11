import React, { useEffect, useState } from "react";
import { ShieldCheck, FileDown, AlertTriangle } from "lucide-react";
import { caseService, evidenceService, reportService, verificationService } from "../../services/forensicServices";
import { useNotifications } from "../../context/NotificationContext";
import { getApiErrorMessage } from "../../services/api";
import type { CaseItem, EvidenceItem, VerificationItem } from "../../types";
import { StatusBadge } from "../../components/common/StatusBadge";

interface VerificationResponse {
  verification: VerificationItem;
  checks: {
    ipfs: { available: boolean; mode?: string; cid?: string; error?: string };
    hash: { registered: string; computed: string | null; match: boolean };
    custody: { valid: boolean; detail: string };
    merkle: { valid: boolean; batch_code?: string; merkle_root?: string; leaf_hash?: string; proof?: string[]; error?: string };
    blockchain: { available: boolean; exists: boolean; hash_match: boolean; error?: string };
  };
  legal_disclaimer: string;
}

export const EvidenceVerification: React.FC = () => {
  const { addToast } = useNotifications();
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState("");
  const [evidences, setEvidences] = useState<EvidenceItem[]>([]);
  const [selectedEvId, setSelectedEvId] = useState("");
  const [notes, setNotes] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<VerificationResponse | null>(null);

  useEffect(() => {
    caseService.list().then((items: CaseItem[]) => {
      setCases(items);
    });
    evidenceService.list({ page: 1, page_size: 100 }).then((res) => {
      const list = res.items || [];
      setEvidences(list);
      if (list.length > 0) setSelectedEvId(String(list[0].id));
    });
  }, []);

  useEffect(() => {
    evidenceService
      .list({ case_id: selectedCaseId ? Number(selectedCaseId) : undefined, page: 1, page_size: 100 })
      .then((res) => {
        const list = res.items || [];
        setEvidences(list);
        setSelectedEvId(list.length > 0 ? String(list[0].id) : "");
      });
  }, [selectedCaseId]);

  const handleVerify = async () => {
    if (!selectedEvId) return;
    setRunning(true);
    try {
      const res = await verificationService.verifyEvidence(Number(selectedEvId), notes || undefined);
      setResult(res);
      addToast({
        type: res.verification.summary_badge === "VALID" ? "success" : res.verification.summary_badge === "TAMPERED" ? "error" : "warning",
        title: `Verification: ${res.verification.outcome}`,
        message: `Badge: ${res.verification.summary_badge}`,
      });
    } catch (err) {
      addToast({ type: "error", title: "Verification Failed", message: getApiErrorMessage(err) });
    } finally {
      setRunning(false);
    }
  };

  const handleGenerateCourtReport = async () => {
    if (!result) return;
    try {
      const rep = await reportService.generate({
        report_type: "Court Verification Report",
        evidence_id: result.verification.evidence_id,
      });
      await reportService.download(rep.id, rep.report_code);
      addToast({ type: "success", title: "Court Report Downloaded", message: `${rep.report_code}.pdf` });
    } catch (err) {
      addToast({ type: "error", title: "Report Generation Failed", message: getApiErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Evidence Integrity &amp; Custody Verification Portal</h1>
        <p className="text-sm text-slate-500">
          Retrieves encrypted artifact from IPFS, decrypts via authorized key wrap, recomputes SHA-256, and validates custody, Merkle proof &amp; blockchain record
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Filter by Submitted Case</label>
          <select
            value={selectedCaseId}
            onChange={(e) => setSelectedCaseId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Authorized Cases</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.case_code} — {c.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Select Evidence Record</label>
          <select
            value={selectedEvId}
            onChange={(e) => setSelectedEvId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {evidences.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.evidence_code} — {ev.title} ({ev.original_filename})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={running || !selectedEvId}
          onClick={handleVerify}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          <ShieldCheck className="w-4 h-4" />
          {running ? "Executing Cryptographic Checks..." : "Verify Evidence"}
        </button>

        <div className="md:col-span-3">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional judicial inspection remarks..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {result && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-slate-500">{result.verification.verification_code}</p>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Outcome: {result.verification.outcome}
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge value={result.verification.summary_badge} className="text-sm px-3 py-1" />
                <button
                  type="button"
                  onClick={handleGenerateCourtReport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800"
                >
                  <FileDown className="w-4 h-4" /> Download Court Report PDF
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between font-semibold">
                  <span>1. SHA-256 Hash Comparison</span>
                  <StatusBadge value={result.checks.hash.match ? "Match" : "Hash Mismatch"} />
                </div>
                <div>
                  <span className="text-slate-500 block">Registered SHA-256:</span>
                  <span className="font-mono break-all">{result.checks.hash.registered}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Computed SHA-256 (Decrypted Bytes):</span>
                  <span className="font-mono break-all">{result.checks.hash.computed || "Unavailable"}</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between font-semibold">
                  <span>2. IPFS &amp; AES-256-GCM Decryption</span>
                  <StatusBadge value={result.checks.ipfs.available ? "confirmed" : "offline"} />
                </div>
                <p>CID: <span className="font-mono break-all">{result.checks.ipfs.cid || "-"}</span></p>
                <p>Storage Mode: <span className="font-mono">{result.checks.ipfs.mode || result.checks.ipfs.error}</span></p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between font-semibold">
                  <span>3. Chain of Custody Validation</span>
                  <StatusBadge value={result.checks.custody.valid ? "VALID" : "Custody Validation Failed"} />
                </div>
                <p className="text-slate-700">{result.checks.custody.detail}</p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between font-semibold">
                  <span>4. Merkle Proof &amp; Blockchain Record</span>
                  <StatusBadge value={result.checks.merkle.valid && result.checks.blockchain.hash_match ? "VALID" : "INCONCLUSIVE"} />
                </div>
                <p>Merkle Proof Valid: <span className="font-semibold">{String(result.checks.merkle.valid)}</span></p>
                <p>Blockchain Online &amp; Anchored: <span className="font-semibold">{String(result.checks.blockchain.available && result.checks.blockchain.exists)}</span></p>
                {result.checks.blockchain.error && <p className="text-amber-700">{result.checks.blockchain.error}</p>}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-slate-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
              <span>
                <strong>Legal Distinction:</strong> {result.legal_disclaimer}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

