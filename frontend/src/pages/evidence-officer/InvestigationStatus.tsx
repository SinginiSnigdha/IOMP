import React, { useEffect, useState } from "react";
import { caseService, evidenceService } from "../../services/forensicServices";
import type { CaseItem, EvidenceItem } from "../../types";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton } from "../../components/common/LoadingSpinner";

export const InvestigationStatus: React.FC = () => {
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [evidences, setEvidences] = useState<EvidenceItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([caseService.list(), evidenceService.list({ page: 1, page_size: 100 })])
      .then(([c, e]) => {
        setCases(c);
        setEvidences(e.items || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Investigation Status (Read-Only)</h1>
        <p className="text-sm text-slate-500">Live progress across assigned cases, evidence integrity, and verification checks</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cases.map((c) => {
          const caseEv = evidences.filter((e) => e.case_id === c.id);
          const verified = caseEv.filter((e) => e.latest_verification?.summary_badge === "VALID").length;
          return (
            <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-sm text-[#0F172A]">{c.case_code}</span>
                <StatusBadge value={c.status} />
              </div>
              <h2 className="text-sm font-semibold text-[#0F172A]">{c.title}</h2>
              <div className="text-xs text-slate-600 space-y-1">
                <p>Evidence Items: <span className="font-semibold">{caseEv.length}</span></p>
                <p>Verified VALID: <span className="font-semibold text-[#16A34A]">{verified}</span></p>
                <p>Department: {c.department}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

