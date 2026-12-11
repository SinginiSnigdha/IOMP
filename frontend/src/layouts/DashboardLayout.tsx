import React, { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Search,
  Shield,
  User as UserIcon,
  Clock,
  CheckCheck,
  HelpCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { dashboardService } from "../services/forensicServices";
import { ToastContainer } from "../components/common/ToastContainer";

export interface NavItem {
  label: string;
  path: string;
}

const NAV_BY_ROLE: Record<string, NavItem[]> = {
  Administrator: [
    { label: "Overview", path: "/admin" },
    { label: "User Management", path: "/admin/users" },
    { label: "Registration Requests", path: "/admin/registrations" },
    { label: "Role Management", path: "/admin/roles" },
    { label: "Case Management", path: "/admin/cases" },
    { label: "Evidence Registry", path: "/admin/evidence" },
    { label: "Chain of Custody", path: "/admin/custody" },
    { label: "Transfer Approvals", path: "/admin/transfers" },
    { label: "Audit Logs", path: "/admin/audit-logs" },
    { label: "Reports", path: "/admin/reports" },
    { label: "System Settings", path: "/admin/settings" },
  ],
  "Evidence Officer": [
    { label: "Overview", path: "/officer" },
    { label: "Assigned Cases", path: "/officer/cases" },
    { label: "Evidence Registry", path: "/officer/evidence" },
    { label: "Chain of Custody", path: "/officer/custody" },
    { label: "Investigation Status", path: "/officer/status" },
    { label: "Notifications", path: "/notifications" },
    { label: "My Profile", path: "/profile" },
  ],
  "Authorized Custodian": [
    { label: "Overview", path: "/custodian" },
    { label: "Assigned Cases", path: "/custodian/cases" },
    { label: "Upload Evidence", path: "/custodian/upload" },
    { label: "My Evidence", path: "/custodian/evidence" },
    { label: "Chain of Custody", path: "/custodian/custody" },
    { label: "Transfer Evidence", path: "/custodian/transfer" },
    { label: "Incoming Transfers", path: "/custodian/incoming-transfers" },
    { label: "Outgoing Transfers", path: "/custodian/outgoing-transfers" },
    { label: "Evidence Reports", path: "/custodian/reports" },
    { label: "Notifications", path: "/notifications" },
    { label: "My Profile", path: "/profile" },
  ],
  "Court Officer": [
    { label: "Overview", path: "/court" },
    { label: "Submitted Cases", path: "/court/cases" },
    { label: "Evidence Verification", path: "/court/verify" },
    { label: "Chain of Custody", path: "/court/custody" },
    { label: "Blockchain Verification", path: "/court/blockchain" },
    { label: "Verification History", path: "/court/history" },
    { label: "Court Reports", path: "/court/reports" },
    { label: "Notifications", path: "/notifications" },
    { label: "My Profile", path: "/profile" },
  ],
};

export const DashboardLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, sessionSecondsLeft } = useAuth();
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{
    cases: Array<{ id: number; case_code: string; title: string }>;
    evidence: Array<{ id: number; evidence_code: string; title: string }>;
  } | null>(null);

  const navItems = useMemo(() => NAV_BY_ROLE[user?.role_name || ""] || [], [user?.role_name]);

  const currentLabel = useMemo(() => {
    const exact = navItems.find((item) => item.path === location.pathname);
    if (exact) return exact.label;
    if (location.pathname === "/profile") return "My Profile";
    if (location.pathname === "/notifications") return "Notifications";
    if (location.pathname === "/help") return "Help & Support";
    return "Overview";
  }, [navItems, location.pathname]);

  const handleSearch = async (val: string) => {
    setSearchQuery(val);
    if (val.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await dashboardService.search(val.trim());
      setSearchResults(res);
    } catch {
      setSearchResults(null);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate("/login");
  };

  const formatSession = (secs: number | null) => {
    if (secs === null) return "";
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Sidebar (#0F172A, 260px expanded) */}
      <aside
        className={`${
          collapsed ? "w-[72px]" : "w-[260px]"
        } bg-[#0F172A] text-slate-200 flex flex-col shrink-0 transition-all duration-200 border-r border-slate-800`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80">
          {!collapsed ? (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-wide text-white truncate">FORENSIC LEDGER</div>
              <div className="text-[10px] font-medium tracking-widest text-slate-400 uppercase">
                SECURE WORKSPACE
              </div>
            </div>
          ) : (
            <Shield className="w-5 h-5 text-[#2563EB] mx-auto" />
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-[#2563EB] text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                }`}
              >
                {collapsed ? (
                  <span className="mx-auto text-xs font-bold">{item.label.slice(0, 2).toUpperCase()}</span>
                ) : (
                  <span className="truncate">{item.label}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800/80 space-y-1">
          {!collapsed && (
            <Link
              to="/help"
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] text-slate-400 hover:text-white hover:bg-slate-800/70"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Help & Documentation</span>
            </Link>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:text-white hover:bg-slate-800/70"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar (64px) */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-sm font-medium text-[#0F172A] whitespace-nowrap">
              Workspace / <span className="text-slate-500">{currentLabel}</span>
            </span>
          </div>

          {/* Global Search */}
          <div className="relative hidden md:block w-60 lg:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              onBlur={() => setTimeout(() => setSearchResults(null), 200)}
              placeholder="Search authorized cases, evidence, hashes..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
            {searchResults && (searchResults.cases.length > 0 || searchResults.evidence.length > 0) && (
              <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-40 p-2 text-xs max-h-72 overflow-y-auto">
                {searchResults.cases.length > 0 && (
                  <div className="mb-2">
                    <p className="px-2 py-1 text-[10px] font-semibold uppercase text-slate-400">Cases</p>
                    {searchResults.cases.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={() => {
                          setSearchResults(null);
                          setSearchQuery("");
                          navigate(
                            user?.role_name === "Administrator"
                              ? "/admin/cases"
                              : user?.role_name === "Evidence Officer"
                              ? "/officer/cases"
                              : user?.role_name === "Court Officer"
                              ? "/court/cases"
                              : "/custodian/cases"
                          );
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-50 flex justify-between"
                      >
                        <span className="font-semibold">{c.case_code}</span>
                        <span className="text-slate-500 truncate ml-2">{c.title}</span>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.evidence.length > 0 && (
                  <div>
                    <p className="px-2 py-1 text-[10px] font-semibold uppercase text-slate-400">Evidence</p>
                    {searchResults.evidence.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onMouseDown={() => {
                          setSearchResults(null);
                          setSearchQuery("");
                          navigate(
                            user?.role_name === "Administrator"
                              ? "/admin/evidence"
                              : user?.role_name === "Evidence Officer"
                              ? "/officer/evidence"
                              : user?.role_name === "Court Officer"
                              ? "/court/verify"
                              : "/custodian/evidence"
                          );
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-50 flex justify-between"
                      >
                        <span className="font-semibold">{e.evidence_code}</span>
                        <span className="text-slate-500 truncate ml-2">{e.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            {sessionSecondsLeft !== null && (
              <span
                className="hidden sm:inline-flex items-center gap-1 text-xs text-slate-500 tabular-nums"
                title="Session expiry countdown"
              >
                <Clock className="w-3.5 h-3.5" />
                {formatSession(sessionSecondsLeft)}
              </span>
            )}

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-[#0F172A]"
              >
                <Bell className="w-4 h-4" />
                <span className="hidden sm:inline">Notifications</span>
                {unreadCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#2563EB] text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0F172A]">Notifications</span>
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-[11px] text-[#2563EB] hover:underline inline-flex items-center gap-1"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">No notifications yet.</p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => markRead(n.id)}
                          className={`w-full text-left px-4 py-2.5 hover:bg-slate-50 ${
                            !n.is_read ? "bg-blue-50/40" : ""
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#0F172A]">{n.title}</p>
                          <p className="text-[11px] text-slate-600 mt-0.5">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2 border-t border-slate-100 text-center">
                    <Link
                      to="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-medium text-[#2563EB] hover:underline"
                    >
                      View all notifications
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <span className="text-slate-300">|</span>

            {/* Role & Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 text-sm font-medium text-[#0F172A] hover:text-[#2563EB]"
              >
                <span>{user?.role_name}</span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-xl z-40 p-2 text-xs">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="font-semibold text-[#0F172A]">{user?.full_name}</p>
                    <p className="text-slate-500">{user?.email}</p>
                    <p className="mt-1 inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                      {user?.user_code} • {user?.role_name}
                    </p>
                  </div>
                  <Link
                    to="/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 mt-1"
                  >
                    <UserIcon className="w-3.5 h-3.5" /> My Profile & Wallet
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-red-50 text-[#DC2626]"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-7 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      <ToastContainer />
    </div>
  );
};
