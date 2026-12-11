import React from "react";
import { ShieldCheck, Clock, Blocks } from "lucide-react";
import type { CustodyEventItem } from "../../types";
import { StatusBadge } from "../common/StatusBadge";

export const CustodyTimeline: React.FC<{ events: CustodyEventItem[] }> = ({ events }) => {
  if (events.length === 0) {
    return <p className="text-sm text-slate-500 py-4">No custody events recorded yet.</p>;
  }

  return (
    <div className="relative pl-6 space-y-5 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
      {events.map((ev) => (
        <div key={ev.id} className="relative bg-white border border-slate-200 rounded-xl p-4">
          <span
            className={`absolute -left-[22px] top-4 w-4 h-4 rounded-full border-2 border-white ${
              ev.is_blockchain_event ? "bg-[#2563EB]" : "bg-slate-400"
            }`}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-semibold text-slate-500">{ev.event_code}</span>
              <span className="text-sm font-semibold text-[#0F172A]">{ev.event_type.replace(/_/g, " ")}</span>
              <StatusBadge value={ev.authorization_status} />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="w-3.5 h-3.5" />
              {new Date(ev.event_timestamp).toLocaleString()}
            </div>
          </div>

          <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600">
            <div>
              <span className="font-medium text-slate-500">Actor:</span> {ev.actor_name || "-"} ({ev.actor_role})
            </div>
            <div>
              <span className="font-medium text-slate-500">Previous Custodian:</span>{" "}
              {ev.previous_custodian_name || "-"}
            </div>
            <div>
              <span className="font-medium text-slate-500">New Custodian:</span> {ev.new_custodian_name || "-"}
            </div>
          </div>

          {ev.remarks && <p className="mt-2 text-xs text-slate-700 bg-slate-50 rounded-lg px-3 py-2">{ev.remarks}</p>}

          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-slate-600">
              {ev.is_blockchain_event ? (
                <>
                  <Blocks className="w-3.5 h-3.5 text-[#2563EB]" /> On-Chain Confirmed
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-400" /> {ev.blockchain_status} event
                </>
              )}
            </span>
            {ev.blockchain_tx_hash && (
              <span className="font-mono text-slate-500 truncate max-w-md" title={ev.blockchain_tx_hash}>
                TX: {ev.blockchain_tx_hash}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
