import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  TrendingUp,
  TrendingDown,
  Tags,
  PieChart,
  Target,
  Repeat,
  Receipt,
  Scale,
  BarChart3,
  Upload,
  Bell,
  Settings,
  HardDriveDownload,
  Info,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useVaultStore, type ScreenId } from "@/stores/useVaultStore";

interface NavItem {
  id: ScreenId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function Sidebar() {
  const {
    activeScreen,
    navigate,
    sidebarCollapsed,
    setSidebarCollapsed,
    notifications,
    settings,
  } = useVaultStore();

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const groups: Array<{ title: string; items: NavItem[] }> = [
    {
      title: "Overview",
      items: [
        { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
        { id: "accounts", label: "Accounts", icon: Wallet },
        { id: "transactions", label: "Transactions", icon: ArrowLeftRight },
      ],
    },
    {
      title: "Cash Flow",
      items: [
        { id: "income", label: "Income", icon: TrendingUp },
        { id: "expenses", label: "Expenses", icon: TrendingDown },
        { id: "categories", label: "Categories", icon: Tags },
      ],
    },
    {
      title: "Planning",
      items: [
        { id: "budgets", label: "Budgets", icon: PieChart },
        { id: "goals", label: "Savings Goals", icon: Target },
        { id: "subscriptions", label: "Subscriptions", icon: Repeat },
        { id: "bills", label: "Bills & Reminders", icon: Receipt },
        { id: "debts", label: "Debt & Loans", icon: Scale },
      ],
    },
    {
      title: "Insights & Data",
      items: [
        { id: "reports", label: "Reports & Analytics", icon: BarChart3 },
        { id: "import", label: "Import CSV", icon: Upload },
        { id: "notifications", label: "Notifications", icon: Bell, badge: unreadCount },
      ],
    },
    {
      title: "System",
      items: [
        { id: "backup", label: "Backup & Restore", icon: HardDriveDownload },
        { id: "settings", label: "Settings", icon: Settings },
        { id: "about", label: "About VaultNest", icon: Info },
      ],
    },
  ];

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col border-r border-slate-800/80 bg-[var(--sidebar)] text-slate-200 transition-all duration-200 select-none",
        sidebarCollapsed ? "w-[72px]" : "w-64"
      )}
    >
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
        <button
          type="button"
          onClick={() => navigate("dashboard")}
          className="flex items-center gap-2.5 overflow-hidden text-left cursor-pointer"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <ShieldCheck className="h-5 w-5" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white">VaultNest</div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-emerald-400/90">
                Finance Suite
              </div>
            </div>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      {/* Primary Add Transaction CTA */}
      <div className="p-3">
        <button
          type="button"
          onClick={() => navigate("transaction-form", { editTx: null })}
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-semibold text-slate-950 shadow-sm shadow-emerald-950/40 hover:bg-emerald-400 transition-colors cursor-pointer",
            sidebarCollapsed ? "px-0" : "px-3"
          )}
          title="Add Transaction"
        >
          <Plus className="h-4 w-4 shrink-0" />
          {!sidebarCollapsed && <span>New Transaction</span>}
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {groups.map((group) => (
          <div key={group.title}>
            {!sidebarCollapsed && (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.title}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  activeScreen === item.id ||
                  (item.id === "accounts" && activeScreen === "account-details") ||
                  (item.id === "transactions" && activeScreen === "transaction-form");
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer",
                      isActive
                        ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/25"
                        : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!sidebarCollapsed && item.badge !== undefined && item.badge > 0 && (
                      <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Demo mode indicator */}
      {settings?.demoModeActive && (
        <div className="border-t border-slate-800/80 p-3">
          <button
            type="button"
            onClick={() => navigate("settings")}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 cursor-pointer"
            title="Demo mode active"
          >
            <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />
            {!sidebarCollapsed && <span>Demo Data Active</span>}
          </button>
        </div>
      )}
    </aside>
  );
}
