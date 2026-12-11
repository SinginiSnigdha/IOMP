import React from "react";
import { ShieldCheck } from "lucide-react";

export const AuthLayout: React.FC<{ children: React.ReactNode; title: string; subtitle: string }> = ({
  children,
  title,
  subtitle,
}) => {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#0F172A] text-white shadow-sm mb-3">
          <ShieldCheck className="w-7 h-7 text-[#2563EB]" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">FORENSIC LEDGER</h1>
        <p className="text-xs font-medium tracking-wider uppercase text-slate-500 mt-1">
          Secure Digital Forensics Investigation Framework
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-lg">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="text-lg font-bold text-[#0F172A]">{title}</h2>
            <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
          </div>
          {children}
        </div>
        <p className="mt-4 text-center text-xs text-slate-400">
          SHA-256 • AES-256-GCM • IPFS • Ethereum Smart Contracts • Role-Based Access Control
        </p>
      </div>
    </div>
  );
};

