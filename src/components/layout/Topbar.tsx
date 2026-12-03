import { Bell, Lock, Moon, Search, Settings, Sun } from "lucide-react";
import { useVaultStore } from "@/stores/useVaultStore";
import { CURRENCIES } from "@/utils/currency";
import type { CurrencyCode } from "@/types/finance";
import { toastSuccess } from "@/components/ui/ToastContainer";

export function Topbar() {
  const {
    globalSearch,
    setGlobalSearch,
    navigate,
    notifications,
    settings,
    updateSettingsState,
    userProfile,
    setLocked,
    refreshAll,
  } = useVaultStore();

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleCurrencyChange = async (code: CurrencyCode) => {
    if (!settings) return;
    await updateSettingsState({ ...settings, currency: code });
    await refreshAll();
    toastSuccess("Currency updated", `Display currency set to ${code}.`);
  };

  const handleThemeToggle = async () => {
    if (!settings) return;
    const nextTheme = settings.theme === "dark" ? "light" : "dark";
    await updateSettingsState({ ...settings, theme: nextTheme });
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      navigate("transactions");
    }
  };

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--background-elevated)] px-6">
      {/* Global search */}
      <div className="relative flex-1 max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--foreground-subtle)]" />
        <input
          type="search"
          value={globalSearch}
          onChange={(e) => setGlobalSearch(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Search transactions, categories, accounts... (Enter)"
          aria-label="Global transaction search"
          className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] pl-9 pr-3 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-subtle)] focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        />
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2.5">
        {settings && (
          <select
            aria-label="Currency selector"
            value={settings.currency}
            onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs font-medium text-[var(--foreground)] focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            {Object.values(CURRENCIES).map((c) => (
              <option key={c.code} value={c.code}>
                {c.symbol} {c.code}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={handleThemeToggle}
          title={settings?.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          aria-label="Toggle color theme"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground-muted)] hover:bg-[var(--card-hover)] hover:text-[var(--foreground)] cursor-pointer"
        >
          {settings?.theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => navigate("notifications")}
          aria-label="Notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground-muted)] hover:bg-[var(--card-hover)] hover:text-[var(--foreground)] cursor-pointer"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-slate-950">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        {userProfile?.hasPin && (
          <button
            type="button"
            onClick={() => setLocked(true)}
            title="Lock VaultNest"
            aria-label="Lock VaultNest"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground-muted)] hover:bg-[var(--card-hover)] hover:text-amber-400 cursor-pointer"
          >
            <Lock className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => navigate("settings")}
          className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs hover:bg-[var(--card-hover)] cursor-pointer"
        >
          <span
            className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
            style={{ backgroundColor: userProfile?.avatarColor ?? "#10b981" }}
          >
            {(userProfile?.name ?? "V").slice(0, 1).toUpperCase()}
          </span>
          <span className="hidden sm:inline font-medium text-[var(--foreground)] max-w-[110px] truncate">
            {userProfile?.name ?? "VaultNest"}
          </span>
          <Settings className="h-3.5 w-3.5 text-[var(--foreground-subtle)]" />
        </button>
      </div>
    </header>
  );
}
