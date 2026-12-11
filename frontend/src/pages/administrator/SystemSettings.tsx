import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { adminService } from "../../services/forensicServices";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingSkeleton } from "../../components/common/LoadingSpinner";

interface HealthData {
  api: { status: string; service: string };
  database: { status: string; engine: string };
  blockchain: {
    connected: boolean;
    rpc_url: string;
    chain_id: number;
    block_number: number | null;
    contracts_deployed: boolean;
    contracts: Record<string, string>;
    status: string;
  };
  ipfs: { connected: boolean; mode: string; version: string; endpoint: string };
}

export const SystemSettings: React.FC = () => {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setHealth(await adminService.getSystemHealth());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading || !health) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">System Settings &amp; Infrastructure Health</h1>
          <p className="text-sm text-slate-500">Live diagnostics for Blockchain node, deployed smart contracts, IPFS, Database, and API</p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Status
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-bold text-[#0F172A]">Ethereum / Hardhat Blockchain</h2>
            <StatusBadge value={health.blockchain.connected ? "online" : "offline"} />
          </div>
          <p>RPC Endpoint: <span className="font-mono">{health.blockchain.rpc_url}</span></p>
          <p>Chain ID: <span className="font-mono">{health.blockchain.chain_id}</span></p>
          <p>Current Block: <span className="font-mono">{health.blockchain.block_number ?? "Unavailable"}</span></p>
          <p>Status: <span className="font-medium">{health.blockchain.status}</span></p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-bold text-[#0F172A]">IPFS Encrypted Storage</h2>
            <StatusBadge value={health.ipfs.connected ? "online" : health.ipfs.mode} />
          </div>
          <p>Kubo API Endpoint: <span className="font-mono">{health.ipfs.endpoint}</span></p>
          <p>Active Mode: <span className="font-mono">{health.ipfs.mode}</span></p>
          <p>Details: <span className="text-slate-600">{health.ipfs.version}</span></p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-bold text-[#0F172A]">Database &amp; Backend API</h2>
            <StatusBadge value={health.database.status} />
          </div>
          <p>API Service: <span className="font-medium">{health.api.service}</span></p>
          <p>Database Driver: <span className="font-mono">{health.database.engine}</span></p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
          <h2 className="text-sm font-bold text-[#0F172A]">Deployed Smart Contracts</h2>
          {Object.keys(health.blockchain.contracts || {}).length === 0 ? (
            <p className="text-slate-500">No contract deployment manifest found yet.</p>
          ) : (
            Object.entries(health.blockchain.contracts).map(([name, addr]) => (
              <div key={name} className="flex justify-between gap-2">
                <span className="font-semibold text-slate-700">{name}</span>
                <span className="font-mono text-slate-500 truncate">{addr}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

