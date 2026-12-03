import * as React from "react";
import { Bell, CheckCheck, RefreshCw, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import { formatDisplayDate } from "@/utils/date";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function NotificationsPage() {
  const { notifications, settings, refreshAll } = useVaultStore();
  const [filter, setFilter] = React.useState<"all" | "unread">("all");
  const dateFmt = settings?.dateFormat ?? "DD MMM YYYY";

  const visible =
    filter === "unread" ? notifications.filter((n) => !n.isRead) : notifications;

  const handleSync = async () => {
    try {
      await api.syncNotifications();
      await refreshAll();
      toastSuccess("Alerts refreshed", "Checked bills, subscriptions, and budget thresholds.");
    } catch (err) {
      toastError("Sync failed", String(err));
    }
  };

  const handleMarkRead = async (id: string) => {
    await api.markNotificationRead(id);
    await refreshAll();
  };

  const handleMarkAll = async () => {
    await api.markAllNotificationsRead();
    await refreshAll();
    toastSuccess("All notifications marked as read");
  };

  const handleClearRead = async () => {
    await api.clearReadNotifications();
    await refreshAll();
    toastSuccess("Cleared read notifications");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Notifications Center</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Alerts for upcoming & overdue bills, subscription renewals, budget thresholds, and savings milestones
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleSync}>
            <RefreshCw className="h-3.5 w-3.5" /> Check Alerts
          </Button>
          <Button variant="secondary" size="sm" onClick={handleMarkAll}>
            <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
          </Button>
          <Button variant="ghost" size="sm" onClick={handleClearRead}>
            <Trash2 className="h-3.5 w-3.5" /> Clear Read
          </Button>
        </div>
      </div>

      <div className="flex gap-2">
        {(["all", "unread"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
              filter === f
                ? "bg-emerald-500 text-slate-950 font-semibold"
                : "border border-[var(--border)] bg-[var(--card)] text-[var(--foreground-muted)]"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="All caught up"
          description="No notifications match your current filter."
        />
      ) : (
        <div className="space-y-2.5">
          {visible.map((n) => (
            <Card
              key={n.id}
              className={`flex items-start justify-between gap-4 p-4 ${
                n.isRead ? "opacity-70" : "border-emerald-500/30"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      n.severity === "critical"
                        ? "danger"
                        : n.severity === "warning"
                        ? "warning"
                        : n.severity === "success"
                        ? "emerald"
                        : "info"
                    }
                  >
                    {n.kind.replace("_", " ")}
                  </Badge>
                  <span className="text-sm font-semibold text-[var(--foreground)]">{n.title}</span>
                  {!n.isRead && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
                </div>
                <p className="text-xs text-[var(--foreground-muted)]">{n.message}</p>
                <div className="text-[10px] text-[var(--foreground-subtle)]">
                  {formatDisplayDate(n.createdAt.slice(0, 10), dateFmt)}
                </div>
              </div>
              {!n.isRead && (
                <Button size="sm" variant="outline" onClick={() => handleMarkRead(n.id)}>
                  Mark Read
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
