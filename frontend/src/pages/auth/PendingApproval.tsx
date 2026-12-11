import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Clock } from "lucide-react";
import { AuthLayout } from "../../layouts/AuthLayout";

export const PendingApproval: React.FC = () => {
  const location = useLocation();
  const state = (location.state || {}) as { request_code?: string; user_code?: string };

  return (
    <AuthLayout
      title="Registration Pending Approval"
      subtitle="Your request has been logged and queued for Administrator review."
    >
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 space-y-2">
        <div className="flex items-center gap-2 font-semibold">
          <Clock className="w-5 h-5 text-[#F59E0B]" /> Status: Pending Administrator Approval
        </div>
        <p className="text-xs leading-relaxed">
          For security compliance, self-registered accounts remain blocked until an Administrator verifies your
          identity and assigns your authorized role.
        </p>
        {state.request_code && (
          <p className="text-xs font-mono bg-white/70 px-2.5 py-1.5 rounded border border-amber-200">
            Request ID: {state.request_code} • User Code: {state.user_code}
          </p>
        )}
      </div>

      <div className="mt-6 text-center">
        <Link
          to="/login"
          className="inline-block px-5 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-blue-700"
        >
          Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
};

