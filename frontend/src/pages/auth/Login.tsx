import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Wallet, AlertCircle, Clock, ChevronDown, ChevronUp } from "lucide-react";
import { AuthLayout } from "../../layouts/AuthLayout";
import { useAuth } from "../../context/AuthContext";
import { getApiErrorMessage } from "../../services/api";

export function roleHomeRoute(role: string): string {
  switch (role) {
    case "Administrator":
      return "/admin";
    case "Evidence Officer":
      return "/officer";
    case "Authorized Custodian":
      return "/custodian";
    case "Court Officer":
      return "/court";
    default:
      return "/access-denied";
  }
}

const DEMO_ACCOUNTS = [
  { label: "Administrator", id: "demo.admin@example.test", pass: "Admin@Forensic2026!" },
  { label: "Evidence Officer (Read-Only)", id: "demo.officer@example.test", pass: "Officer@Forensic2026!" },
  { label: "Authorized Custodian 1", id: "custodian.one@example.test", pass: "Custodian1@Forensic2026!" },
  { label: "Authorized Custodian 2", id: "custodian.two@example.test", pass: "Custodian2@Forensic2026!" },
  { label: "Court Officer", id: "demo.court@example.test", pass: "Court@Forensic2026!" },
];

export const Login: React.FC = () => {
  const { login, connectMetaMask } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [walletAddress, setWalletAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const handleConnectWallet = async () => {
    try {
      const addr = await connectMetaMask();
      if (addr) setWalletAddress(addr);
      else setError("MetaMask extension not detected in this browser. You may still sign in with email and password.");
    } catch {
      setError("MetaMask connection was cancelled.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPendingNotice(null);
    setSubmitting(true);
    try {
      const user = await login(identifier.trim(), password, rememberMe, walletAddress || undefined);
      navigate(roleHomeRoute(user.role_name), { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(err, "Authentication failed.");
      if (msg.startsWith("ACCOUNT_PENDING:")) {
        setPendingNotice(msg.replace("ACCOUNT_PENDING:", "").trim());
      } else {
        setError(msg.replace(/^ACCOUNT_(REJECTED|SUSPENDED):/, "").trim());
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in to workspace"
      subtitle="Authenticate with your official credentials to access your role-scoped forensic workspace."
    >
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {pendingNotice && (
        <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
          <Clock className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" />
          <div>
            <p className="font-semibold">Account Status: Pending Approval</p>
            <p className="mt-0.5">{pendingNotice}</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Official Email or Officer ID
          </label>
          <input
            type="text"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="e.g. demo.admin@example.test or U001"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-slate-700">Password</label>
            <Link to="/forgot-password" className="text-xs text-[#2563EB] hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3 py-2 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-slate-300 text-[#2563EB]"
            />
            Remember session (24h)
          </label>

          <button
            type="button"
            onClick={handleConnectWallet}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            <Wallet className="w-3.5 h-3.5 text-[#2563EB]" />
            {walletAddress ? `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}` : "Connect MetaMask"}
          </button>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
        >
          {submitting ? "Authenticating..." : "Sign In"}
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between text-xs">
        <span className="text-slate-500">New forensic personnel?</span>
        <Link to="/register" className="font-semibold text-[#2563EB] hover:underline">
          Submit Registration Request
        </Link>
      </div>

      {/* Development-only quick fill helper */}
      <div className="mt-4 border border-slate-200 rounded-lg bg-slate-50">
        <button
          type="button"
          onClick={() => setShowDemo((s) => !s)}
          className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold text-slate-600"
        >
          <span>Development Demo Accounts (Local Testing Only)</span>
          {showDemo ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
        {showDemo && (
          <div className="px-3 pb-3 space-y-1.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => {
                  setIdentifier(acc.id);
                  setPassword(acc.pass);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded bg-white border border-slate-200 hover:border-[#2563EB] text-[11px] flex justify-between"
              >
                <span className="font-medium text-[#0F172A]">{acc.label}</span>
                <span className="font-mono text-slate-500">{acc.id}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </AuthLayout>
  );
};

