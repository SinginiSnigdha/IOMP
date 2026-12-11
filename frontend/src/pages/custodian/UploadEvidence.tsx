import React, { useEffect, useState } from "react";
import { UploadCloud, CheckCircle2, Clock } from "lucide-react";
import { caseService, evidenceService } from "../../services/forensicServices";
import { useNotifications } from "../../context/NotificationContext";
import { getApiErrorMessage } from "../../services/api";
import type { CaseItem, EvidenceItem } from "../../types";
import { StatusBadge } from "../../components/common/StatusBadge";

interface PipelineStep {
  step: string;
  status: string;
  detail: string;
}

export const UploadEvidence: React.FC = () => {
  const { addToast } = useNotifications();
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [caseId, setCaseId] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Network Capture");
  const [description, setDescription] = useState("");
  const [collectionTime, setCollectionTime] = useState("");
  const [collectionLocation, setCollectionLocation] = useState("");
  const [sourceDevice, setSourceDevice] = useState("");
  const [additionalNotes, setAdditionalNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<{
    evidence: EvidenceItem;
    pipeline_steps: PipelineStep[];
    storage_mode: string;
  } | null>(null);

  useEffect(() => {
    caseService.list().then((items: CaseItem[]) => {
      setCases(items);
      if (items.length > 0) setCaseId(String(items[0].id));
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !caseId) {
      addToast({ type: "warning", title: "Missing Required Input", message: "Select a case and evidence file." });
      return;
    }
    setUploading(true);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("case_id", caseId);
      fd.append("title", title);
      fd.append("category", category);
      fd.append("description", description);
      if (collectionTime) fd.append("collection_time", collectionTime);
      if (collectionLocation) fd.append("collection_location", collectionLocation);
      if (sourceDevice) fd.append("source_device", sourceDevice);
      if (additionalNotes) fd.append("additional_notes", additionalNotes);
      fd.append("file", file);

      const res = await evidenceService.upload(fd);
      setResult(res);
      addToast({
        type: "success",
        title: `Evidence ${res.evidence.evidence_code} Registered`,
        message: "Hashed, encrypted with AES-256-GCM, stored in IPFS, and processed.",
      });
    } catch (err) {
      addToast({ type: "error", title: "Registration Failed", message: getApiErrorMessage(err) });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Upload &amp; Register Digital Evidence</h1>
        <p className="text-sm text-slate-500">
          Executes streaming SHA-256 → AES-256-GCM encryption → IPFS storage → Merkle root → Ethereum smart contract registration
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Case</label>
              <select
                required
                value={caseId}
                onChange={(e) => setCaseId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.case_code} — {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Evidence Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Network Capture">Network Capture (PCAP)</option>
                <option value="Disk Image">Disk Image</option>
                <option value="System Log">System Log</option>
                <option value="Email Record">Email Record</option>
                <option value="Video / CCTV">Video / CCTV</option>
                <option value="Document">Document (PDF / JSON / CSV)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Evidence Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Firewall PCAP Capture Segment 01"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Collection Date/Time</label>
              <input
                type="datetime-local"
                value={collectionTime}
                onChange={(e) => setCollectionTime(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Collection Location</label>
              <input
                type="text"
                value={collectionLocation}
                onChange={(e) => setCollectionLocation(e.target.value)}
                placeholder="e.g. Server Rack B2"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Source Device</label>
              <input
                type="text"
                value={sourceDevice}
                onChange={(e) => setSourceDevice(e.target.value)}
                placeholder="e.g. Gateway-01"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Additional Acquisition Notes</label>
            <input
              type="text"
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="border-2 border-dashed border-slate-300 rounded-xl p-5 text-center bg-slate-50">
            <UploadCloud className="w-7 h-7 text-[#2563EB] mx-auto mb-2" />
            <input
              type="file"
              required
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="text-xs text-slate-600"
            />
            {file && (
              <p className="mt-2 text-xs font-medium text-[#0F172A]">
                Selected: {file.name} ({file.size.toLocaleString()} bytes)
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
          >
            {uploading ? "Processing Pipeline (SHA-256 → AES-256 → IPFS → Blockchain)..." : "Register Evidence"}
          </button>
        </form>

        {/* Registration Pipeline Result Panel */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">Registration Progress &amp; Commitments</h2>
          {!result ? (
            <div className="text-xs text-slate-500 space-y-2.5">
              <p>Submit the form to execute the automated forensic pipeline:</p>
              <ol className="list-decimal pl-4 space-y-1">
                <li>File extension &amp; size validation</li>
                <li>Streaming SHA-256 fingerprint</li>
                <li>AES-256-GCM encryption + key wrap</li>
                <li>IPFS encrypted object CID generation</li>
                <li>Merkle tree root update</li>
                <li>Ethereum smart contract registration</li>
              </ol>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                {result.pipeline_steps.map((st, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                      <span className="flex items-center gap-1.5">
                        {st.status === "complete" ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                        )}
                        {st.step}
                      </span>
                      <StatusBadge value={st.status === "complete" ? "confirmed" : "pending"} />
                    </div>
                    <p className="font-mono text-[11px] text-slate-600 mt-1 break-all">{st.detail}</p>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs space-y-1">
                <p className="font-bold text-[#0F172A]">Evidence ID: {result.evidence.evidence_code}</p>
                <p className="font-mono break-all">SHA-256: {result.evidence.sha256_hash}</p>
                <p className="font-mono break-all">IPFS CID: {result.evidence.ipfs_cid}</p>
                <p className="font-mono break-all">
                  Blockchain TX: {result.evidence.blockchain_tx_hash || "Pending on-chain anchor"}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

