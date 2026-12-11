import React, { useState } from "react";
import { Wallet, Shield } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import { StatusBadge } from "../../components/common/StatusBadge";
import { authService } from "../../services/forensicServices";
import { getApiErrorMessage } from "../../services/api";

export const Profile: React.FC = () => {
  const { user, connectMetaMask, refreshUser } = useAuth();
  const { addToast } = useNotifications();
  const [manualWallet, setManualWallet] = useState(user?.wallet_address || "");
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const handleMetaMask = async () => {
    try {
      const addr = await connectMetaMask();
      if (addr) {
        setManualWallet(addr);
        addToast({ type: "success", title: "Wallet Connected", message: addr });
      } else {
        addToast({ type: "warning", title: "MetaMask Not Found", message: "Enter a Hardhat/Ethereum address manually below." });
      }
    } catch (err) {
      addToast({ type: "error", title: "Wallet Connection Failed", message: getApiErrorMessage(err) });
    }
  };

  const handleSaveWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authService.updateWallet(manualWallet);
      await refreshUser();
      addToast({ type: "success", title: "Wallet Updated", message: "Wallet address linked to your account." });
    } catch (err) {
      addToast({ type: "error", title: "Update Failed", message: getApiErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">My Profile</h1>
        <p className="text-sm text-slate-500">Account identity, assigned role permissions, and blockchain wallet link</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F172A]">Identity Details</h2>
            <StatusBadge value={user.status} />
          </div>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500">User Code</p>
              <p className="font-semibold font-mono">{user.user_code}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Assigned Role</p>
              <p className="font-semibold">{user.role_name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Full Name</p>
              <p className="font-medium">{user.full_name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Official Email</p>
              <p className="font-medium">{user.email}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Department</p>
              <p className="font-medium">{user.department || "-"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Employee ID</p>
              <p className="font-medium">{user.employee_id || "-"}</p>
            </div>
          </div>

          <form onSubmit={handleSaveWallet} className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Linked Ethereum Wallet</label>
              <button
                type="button"
                onClick={handleMetaMask}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
              >
                <Wallet className="w-3.5 h-3.5" /> Connect MetaMask
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualWallet}
                onChange={(e) => setManualWallet(e.target.value)}
                placeholder="0x..."
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
              >
                {saving ? "Saving..." : "Save Wallet"}
              </button>
            </div>
          </form>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#0F172A]">Active Role Permissions</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {user.permissions.map((perm) => (
              <span
                key={perm}
                className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-mono text-xs border border-slate-200"
              >
                {perm}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

