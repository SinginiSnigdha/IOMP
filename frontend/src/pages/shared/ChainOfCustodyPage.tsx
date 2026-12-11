import React, { useEffect, useState } from "react";
import { custodyService, evidenceService } from "../../services/forensicServices";
import type { CustodyEventItem, EvidenceItem } from "../../types";
import { CustodyTimeline } from "../../components/custody/CustodyTimeline";
import { LoadingSkeleton } from "../../components/common/LoadingSpinner";

export const ChainOfCustodyPage: React.FC = () => {
  const [evidences, setEvidences] = useState<EvidenceItem[]>([]);
  const [selectedEvId, setSelectedEvId] = useState<string>("");
  const [events, setEvents] = useState<CustodyEventItem[]>([]);
  const [currentCustodian, setCurrentCustodian] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    evidenceService
      .list({ page: 1, page_size: 100 })
      .then((res) => {
        const list = res.items || [];
        setEvidences(list);
        if (list.length > 0) {
          setSelectedEvId(String(list[0].id));
        } else {
          setLoading(false);
        }
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedEvId) return;
    setLoading(true);
    custodyService
      .getTimeline(Number(selectedEvId))
      .then((res) => {
        setEvents(res.events || []);
        setCurrentCustodian(`${res.current_custodian_name || "-"} (${res.current_custodian_code || ""})`);
      })
      .finally(() => setLoading(false));
  }, [selectedEvId]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Chain of Custody Timeline</h1>
        <p className="text-sm text-slate-500">
          Append-only chronological record distinguishing on-chain confirmed events from operational audit events
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-[260px]">
          <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">Select Evidence:</label>
          <select
            value={selectedEvId}
            onChange={(e) => setSelectedEvId(e.target.value)}
            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {evidences.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.evidence_code} — {ev.title} ({ev.case_code})
              </option>
            ))}
          </select>
        </div>

        {currentCustodian && (
          <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <span className="text-slate-500">Current Custodian: </span>
            <span className="font-semibold text-[#0F172A]">{currentCustodian}</span>
          </div>
        )}
      </div>

      {loading ? <LoadingSkeleton rows={4} /> : <CustodyTimeline events={events} />}
    </div>
  );
};

