import React, { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { AuthLayout } from "../../layouts/AuthLayout";
import { authService } from "../../services/forensicServices";

export const ForgotPassword: React.FC = () => {
  const [email, setEmail] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await authService.forgotPassword(email);
      setSentMessage(res.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Password Recovery" subtitle="Request a credential reset for your Forensic Ledger account.">
      {sentMessage ? (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 space-y-2">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" /> Request Recorded
          </div>
          <p>{sentMessage}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Registered Official Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@agency.gov"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
          >
            {loading ? "Submitting..." : "Request Password Reset"}
          </button>
        </form>
      )}
      <div className="mt-5 pt-4 border-t border-slate-200 text-center text-xs">
        <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
          Return to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
};

