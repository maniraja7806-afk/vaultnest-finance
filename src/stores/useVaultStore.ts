import { create } from "zustand";
import { api, triggerDesktopNotification } from "@/services/api";
import type {
  Account,
  AppNotification,
  ApplicationSettings,
  Bill,
  Budget,
  Category,
  DashboardSummary,
  DateRangePreset,
  Debt,
  SavingsGoal,
  Subscription,
  Transaction,
  Transfer,
  UserProfile,
} from "@/types/finance";
import { resolveDatePreset } from "@/utils/date";

export type ScreenId =
  | "onboarding"
  | "dashboard"
  | "accounts"
  | "account-details"
  | "transactions"
  | "transaction-form"
  | "income"
  | "expenses"
  | "categories"
  | "budgets"
  | "goals"
  | "subscriptions"
  | "bills"
  | "debts"
  | "reports"
  | "import"
  | "notifications"
  | "settings"
  | "backup"
  | "about";

interface VaultStore {
  initialized: boolean;
  loading: boolean;
  isLocked: boolean;
  activeScreen: ScreenId;
  selectedAccountId: string | null;
  editingTransaction: Transaction | null;
  sidebarCollapsed: boolean;
  globalSearch: string;
  datePreset: DateRangePreset;
  customStartDate: string;
  customEndDate: string;

  userProfile: UserProfile | null;
  settings: ApplicationSettings | null;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  transfers: Transfer[];
  budgets: Budget[];
  goals: SavingsGoal[];
  subscriptions: Subscription[];
  bills: Bill[];
  debts: Debt[];
  notifications: AppNotification[];
  dashboard: DashboardSummary | null;

  initializeApp: () => Promise<void>;
  refreshAll: () => Promise<void>;
  refreshDashboard: () => Promise<void>;
  navigate: (screen: ScreenId, opts?: { accountId?: string; editTx?: Transaction | null }) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setGlobalSearch: (q: string) => void;
  setDateRange: (preset: DateRangePreset, customStart?: string, customEnd?: string) => Promise<void>;
  setLocked: (locked: boolean) => void;
  updateSettingsState: (next: ApplicationSettings) => Promise<void>;
}

const DEFAULT_RANGE = resolveDatePreset("this_month");

export const useVaultStore = create<VaultStore>((set, get) => ({
  initialized: false,
  loading: false,
  isLocked: false,
  activeScreen: "dashboard",
  selectedAccountId: null,
  editingTransaction: null,
  sidebarCollapsed: false,
  globalSearch: "",
  datePreset: "this_month",
  customStartDate: DEFAULT_RANGE.startDate,
  customEndDate: DEFAULT_RANGE.endDate,

  userProfile: null,
  settings: null,
  accounts: [],
  categories: [],
  transactions: [],
  transfers: [],
  budgets: [],
  goals: [],
  subscriptions: [],
  bills: [],
  debts: [],
  notifications: [],
  dashboard: null,

  initializeApp: async () => {
    set({ loading: true });
    try {
      const [settings, userProfile] = await Promise.all([
        api.getSettings(),
        api.getUserProfile(),
      ]);

      applyThemeClass(settings.theme);

      // Process due recurring transactions & sync alerts on startup
      await api.processRecurring();
      const notifs = await api.syncNotifications();

      const startScreen: ScreenId = settings.onboardingCompleted ? "dashboard" : "onboarding";
      set({
        settings,
        userProfile,
        notifications: notifs,
        isLocked: userProfile.hasPin,
        activeScreen: startScreen,
      });

      await get().refreshAll();

      if (settings.desktopNotifications) {
        const critical = notifs.filter((n) => !n.isRead && (n.severity === "critical" || n.severity === "warning"));
        if (critical.length > 0) {
          await triggerDesktopNotification(
            `VaultNest: ${critical.length} financial alert(s)`,
            critical[0].message
          );
        }
      }
    } finally {
      set({ initialized: true, loading: false });
    }
  },

  refreshAll: async () => {
    const { datePreset, customStartDate, customEndDate } = get();
    const range = resolveDatePreset(datePreset, customStartDate, customEndDate);
    const [
      accounts,
      categories,
      transactions,
      transfers,
      budgets,
      goals,
      subscriptions,
      bills,
      debts,
      notifications,
      dashboard,
      settings,
      userProfile,
    ] = await Promise.all([
      api.listAccounts(true),
      api.listCategories(),
      api.listTransactions({ limit: 500, sortBy: "newest" }),
      api.listTransfers(),
      api.listBudgets(),
      api.listGoals(),
      api.listSubscriptions(),
      api.listBills(),
      api.listDebts(),
      api.listNotifications(),
      api.getDashboardSummary(range.startDate, range.endDate),
      api.getSettings(),
      api.getUserProfile(),
    ]);

    applyThemeClass(settings.theme);
    set({
      accounts,
      categories,
      transactions,
      transfers,
      budgets,
      goals,
      subscriptions,
      bills,
      debts,
      notifications,
      dashboard,
      settings,
      userProfile,
    });
  },

  refreshDashboard: async () => {
    const { datePreset, customStartDate, customEndDate } = get();
    const range = resolveDatePreset(datePreset, customStartDate, customEndDate);
    const dashboard = await api.getDashboardSummary(range.startDate, range.endDate);
    set({ dashboard });
  },

  navigate: (screen, opts) => {
    set((s) => ({
      activeScreen: screen,
      selectedAccountId: opts?.accountId !== undefined ? opts.accountId : s.selectedAccountId,
      editingTransaction: opts?.editTx !== undefined ? opts.editTx : screen === "transaction-form" ? s.editingTransaction : null,
    }));
  },

  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),

  setGlobalSearch: (q) => set({ globalSearch: q }),

  setDateRange: async (preset, customStart, customEnd) => {
    const resolved = resolveDatePreset(preset, customStart, customEnd);
    set({
      datePreset: preset,
      customStartDate: resolved.startDate,
      customEndDate: resolved.endDate,
    });
    await get().refreshDashboard();
  },

  setLocked: (locked) => set({ isLocked: locked }),

  updateSettingsState: async (next) => {
    const saved = await api.updateSettings(next);
    applyThemeClass(saved.theme);
    set({ settings: saved });
  },
}));

function applyThemeClass(theme: string) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "light") {
    root.classList.remove("dark");
    root.classList.add("light");
  } else {
    root.classList.remove("light");
    root.classList.add("dark");
  }
}
