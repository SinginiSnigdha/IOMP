import React from "react";
import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { AuthLayout } from "../../layouts/AuthLayout";
import { useAuth } from "../../context/AuthContext";
import { roleHomeRoute } from "./Login";

export const AccessDenied: React.FC = () => {
  const { user } = useAuth();
  return (
    <AuthLayout title="Access Denied" subtitle="Role-based access control prevented this action.">
      <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-[#DC2626] flex items-start gap-2.5">
        <ShieldAlert className="w-5 h-5 shrink-0" />
        <div>
          <p className="font-semibold">403 — Unauthorized Role or Case Scope</p>
          <p className="mt-1">Your current role ({user?.role_name || "Guest"}) is not authorized for this resource.</p>
        </div>
      </div>
      <div className="mt-5 text-center">
        <Link
          to={user ? roleHomeRoute(user.role_name) : "/login"}
          className="inline-block px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold"
        >
          Return to Authorized Workspace
        </Link>
      </div>
    </AuthLayout>
  );
};

