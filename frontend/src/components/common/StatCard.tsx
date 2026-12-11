import React from "react";

interface StatCardProps {
  label: string;
  value: number | string;
  sublabel?: string;
  accent?: "default" | "success" | "warning" | "danger" | "blue";
}

export const StatCard: React.FC<StatCardProps> = ({ label, value, sublabel, accent = "default" }) => {
  const numColor =
    accent === "danger"
      ? "text-[#DC2626]"
      : accent === "success"
      ? "text-[#16A34A]"
      : accent === "warning"
      ? "text-[#F59E0B]"
      : accent === "blue"
      ? "text-[#2563EB]"
      : "text-[#0F172A]";

  const formatted = typeof value === "number" && value < 10 ? `0${value}` : String(value);

  return (
    <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
      <p className={`mt-2 text-3xl font-bold tracking-tight tabular-nums ${numColor}`}>{formatted}</p>
      {sublabel && <p className="mt-1 text-xs text-slate-400 truncate">{sublabel}</p>}
    </div>
  );
};

