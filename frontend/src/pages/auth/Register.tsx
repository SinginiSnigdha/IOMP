import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, Wallet } from "lucide-react";
import { AuthLayout } from "../../layouts/AuthLayout";
import { authService } from "../../services/forensicServices";
import { useAuth } from "../../context/AuthContext";
import { getApiErrorMessage } from "../../services/api";

export const Register: React.FC = () => {
  const navigate = useNavigate();
  const { connectMetaMask } = useAuth();

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone_number: "",
    department: "",
    employee_id: "",
    requested_role: "Evidence Officer",
    supporting_doc_name: "",
    wallet_address: "",
    password: "",
    confirm_password: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleWallet = async () => {
    try {
      const addr = await connectMetaMask();
      if (addr) setForm((f) => ({ ...f, wallet_address: addr }));
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirm_password) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await authService.register({
        ...form,
        wallet_address: form.wallet_address || undefined,
        supporting_doc_name: form.supporting_doc_name || undefined,
      });
      navigate("/pending-approval", { state: res });
    } catch (err) {
      setError(getApiErrorMessage(err, "Registration submission failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Request Forensic Workspace Access"
      subtitle="All new registrations enter Pending Approval until verified and assigned by an Administrator."
    >
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Official Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
            <input
              type="text"
              required
              value={form.phone_number}
              onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Employee / Officer ID</label>
            <input
              type="text"
              required
              value={form.employee_id}
              onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
              placeholder="e.g. EMP-2026-041"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Organization / Department</label>
            <input
              type="text"
              required
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              placeholder="e.g. Cyber Crime Unit"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Requested Role</label>
            <select
              value={form.requested_role}
              onChange={(e) => setForm({ ...form, requested_role: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#2563EB]"
            >
              <option value="Evidence Officer">Evidence Officer (Read-Only)</option>
              <option value="Authorized Custodian">Authorized Custodian</option>
              <option value="Court Officer">Court Officer</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Supporting ID Document Reference
            </label>
            <input
              type="text"
              value={form.supporting_doc_name}
              onChange={(e) => setForm({ ...form, supporting_doc_name: e.target.value })}
              placeholder="e.g. Badge-ID-scan.pdf"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Wallet Address (Optional)</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={form.wallet_address}
                onChange={(e) => setForm({ ...form, wallet_address: e.target.value })}
                placeholder="0x..."
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="button"
                onClick={handleWallet}
                className="px-2.5 py-2 border border-slate-300 rounded-lg hover:bg-slate-50"
                title="Connect MetaMask"
              >
                <Wallet className="w-4 h-4 text-[#2563EB]" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.confirm_password}
              onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
        >
          {submitting ? "Submitting Request..." : "Submit Registration"}
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between text-xs">
        <span className="text-slate-500">Already have an approved account?</span>
        <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
          Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
};

