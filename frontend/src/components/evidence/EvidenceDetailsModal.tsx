import React, { useEffect, useState } from "react";
import { X, Download, Shield, FileText } from "lucide-react";
import { custodyService, evidenceService } from "../../services/forensicServices";
import type { CustodyEventItem, EvidenceItem } from "../../types";
import { StatusBadge } from "../common/StatusBadge";
import { CustodyTimeline } from "../custody/CustodyTimeline";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import { getApiErrorMessage } from "../../services/api";

interface Props {
  evidence: EvidenceItem | null;
  onClose: () => void;
}

export const EvidenceDetailsModal: React.FC<Props> = ({ evidence, onClose }) => {
  const { user } = useAuth();
  const { addToast } = useNotifications();
  const [events, setEvents] = useState<CustodyEventItem[]>([]);
  const [merkle, setMerkle] = useState<{
    batch_code: string;
    merkle_root: string;
    leaf_hash: string;
    proof: string[];
    local_verified: boolean;
    onchain_verified: boolean | null;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const canDownload = user?.role_name === "Authorized Custodian" || user?.role_name === "Court Officer";

  useEffect(() => {
    if (!evidence) return;
    setLoading(true);
    Promise.all([
      custodyService.getTimeline(evidence.id).catch(() => ({ events: [] })),
      evidenceService.getMerkleProof(evidence.id).catch(() => null),
    ])
      .then(([timelineRes, merkleRes]) => {
        setEvents(timelineRes.events || []);
        setMerkle(merkleRes);
      })
      .finally(() => setLoading(false));
  }, [evidence]);

  if (!evidence) return null;

  const handleDownload = async () => {
    try {
      await evidenceService.downloadDecrypted(evidence.id, evidence.original_filename);
      addToast({ type: "success", title: "Evidence Decrypted", message: `Downloaded ${evidence.original_filename}` });
    } catch (err) {
      addToast({ type: "error", title: "Download Failed", message: getApiErrorMessage(err) });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-[#2563EB]" />
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">
                {evidence.evidence_code} — {evidence.title}
              </h3>
              <p className="text-xs text-slate-500">
                Case {evidence.case_code} • {evidence.original_filename} ({evidence.file_size} bytes)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canDownload && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
              >
                <Download className="w-3.5 h-3.5" /> Decrypt & Download
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
              <h4 className="font-semibold text-sm text-[#0F172A] mb-2">Cryptographic & Storage Commitments</h4>
              <div>
                <span className="text-slate-500 block">SHA-256 Hash</span>
                <span className="font-mono text-[#0F172A] break-all">{evidence.sha256_hash}</span>
              </div>
              <div>
                <span className="text-slate-500 block">IPFS Content Identifier (CID)</span>
                <span className="font-mono text-[#0F172A] break-all">{evidence.ipfs_cid || "Not assigned"}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Blockchain Transaction</span>
                <span className="font-mono text-[#0F172A] break-all">
                  {evidence.blockchain_tx_hash || "Not anchored on-chain"}
                </span>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <StatusBadge value={evidence.status} />
                <StatusBadge value={evidence.storage_mode} />
                <span className="text-slate-500">{evidence.encryption_algorithm}</span>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
              <h4 className="font-semibold text-sm text-[#0F172A] mb-2">Acquisition & Custody Metadata</h4>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-500 block">Current Custodian</span>
                  <span className="font-medium text-[#0F172A]">
                    {evidence.current_custodian_name} ({evidence.current_custodian_code})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Registered By</span>
                  <span className="font-medium text-[#0F172A]">{evidence.registered_by_name || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Source Device</span>
                  <span className="font-medium text-[#0F172A]">{evidence.metadata?.source_device || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Collection Location</span>
                  <span className="font-medium text-[#0F172A]">{evidence.metadata?.collection_location || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Collection Time</span>
                  <span className="font-medium text-[#0F172A]">{evidence.metadata?.collection_time || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Collector</span>
                  <span className="font-medium text-[#0F172A]">{evidence.metadata?.collector_name || "-"}</span>
                </div>
              </div>
              {evidence.description && (
                <p className="text-slate-600 pt-1">{evidence.description}</p>
              )}
            </div>
          </div>

          {merkle && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm text-[#0F172A] flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#2563EB]" /> Merkle Tree Proof ({merkle.batch_code})
                </h4>
                <StatusBadge value={merkle.local_verified ? "VALID" : "TAMPERED"} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-500 block">Merkle Root</span>
                  <span className="font-mono break-all text-[#0F172A]">{merkle.merkle_root}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Leaf Hash</span>
                  <span className="font-mono break-all text-[#0F172A]">{merkle.leaf_hash}</span>
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Sibling Proof Path ({merkle.proof.length} hashes)</span>
                <div className="font-mono text-[11px] bg-slate-50 p-2 rounded-lg space-y-1 max-h-24 overflow-y-auto">
                  {merkle.proof.length === 0 ? (
                    <span className="text-slate-400">Single-leaf batch (root equals leaf)</span>
                  ) : (
                    merkle.proof.map((p, idx) => <div key={idx}>{p}</div>)
                  )}
                </div>
              </div>
            </div>
          )}

          <div>
            <h4 className="text-sm font-semibold text-[#0F172A] mb-3">Chain of Custody Timeline</h4>
            {loading ? <p className="text-xs text-slate-500">Loading timeline...</p> : <CustodyTimeline events={events} />}
          </div>
        </div>
      </div>
    </div>
  );
};

