import React from "react";
import { CheckCheck, Bell } from "lucide-react";
import { useNotifications } from "../../context/NotificationContext";
import { StatusBadge } from "../../components/common/StatusBadge";

export const NotificationsPage: React.FC = () => {
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Notifications</h1>
          <p className="text-sm text-slate-500">Unread alerts: {unreadCount}</p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
          >
            <CheckCheck className="w-4 h-4" /> Mark All Read
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {notifications.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No notifications recorded for your account yet.
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 ${!n.is_read ? "bg-blue-50/40" : ""}`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#0F172A]">{n.title}</span>
                  <StatusBadge value={n.severity === "error" ? "TAMPERED" : n.severity === "success" ? "confirmed" : "pending"} />
                  {!n.is_read && <span className="text-[10px] font-bold uppercase text-[#2563EB]">Unread</span>}
                </div>
                <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                <p className="text-[11px] text-slate-400 mt-1">{new Date(n.created_at).toLocaleString()}</p>
              </div>
              {!n.is_read && (
                <button
                  type="button"
                  onClick={() => markRead(n.id)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 hover:bg-slate-50 shrink-0"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

