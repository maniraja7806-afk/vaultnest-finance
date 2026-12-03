import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useVaultStore } from "@/stores/useVaultStore";
import { DashboardPage } from "@/pages/DashboardPage";
import { AccountsPage } from "@/pages/AccountsPage";
import { BudgetsPage } from "@/pages/BudgetsPage";
import { Sidebar } from "@/components/layout/Sidebar";
import { PinLockScreen } from "@/components/security/PinLockScreen";
import { api } from "@/services/api";

vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div style={{ width: 500, height: 300 }}>{children}</div>
    ),
  };
});

describe("VaultNest UI integration tests", () => {
  beforeEach(() => {
    useVaultStore.setState({
      initialized: true,
      isLocked: false,
      activeScreen: "dashboard",
      sidebarCollapsed: false,
      globalSearch: "",
      datePreset: "this_month",
      customStartDate: "2026-12-01",
      customEndDate: "2026-12-31",
      settings: {
        currency: "INR",
        dateFormat: "DD MMM YYYY",
        numberFormat: "indian",
        theme: "dark",
        language: "en",
        defaultAccountId: "acc-1",
        onboardingCompleted: true,
        demoModeActive: false,
        notifyBills: true,
        notifySubscriptions: true,
        notifyBudgets: true,
        notifyGoals: true,
        desktopNotifications: true,
        billReminderDays: 5,
        autoLockMinutes: 0,
        backupDirectory: "",
        autoBackupEnabled: false,
        lastBackupAt: null,
      },
      userProfile: {
        id: "default-user",
        name: "Aarav",
        email: null,
        avatarColor: "#10b981",
        hasPin: false,
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
      accounts: [
        {
          id: "acc-1",
          name: "HDFC Savings",
          accountType: "savings",
          currency: "INR",
          openingBalanceMinor: 10000000,
          currentBalanceMinor: 14500000,
          color: "#10b981",
          icon: "landmark",
          isArchived: false,
          isDemo: false,
          notes: null,
          createdAt: "2026-12-01T00:00:00Z",
          updatedAt: "2026-12-01T00:00:00Z",
        },
      ],
      categories: [
        {
          id: "cat-exp-food",
          name: "Food",
          kind: "expense",
          color: "#f97316",
          icon: "utensils",
          isDefault: true,
          isDemo: false,
          createdAt: "2026-12-01T00:00:00Z",
        },
      ],
      budgets: [
        {
          id: "b-1",
          name: "Food Budget",
          categoryId: "cat-exp-food",
          categoryName: "Food",
          categoryColor: "#f97316",
          periodType: "monthly",
          startDate: "2026-12-01",
          endDate: "2026-12-31",
          allocatedMinor: 1000000,
          spentMinor: 750000,
          remainingMinor: 250000,
          percentConsumed: 75.0,
          alert70Sent: true,
          alert90Sent: false,
          alert100Sent: false,
          isActive: true,
          isDemo: false,
          createdAt: "2026-12-01T00:00:00Z",
          updatedAt: "2026-12-01T00:00:00Z",
        },
      ],
      notifications: [],
      dashboard: {
        totalBalanceMinor: 14500000,
        totalIncomeMinor: 8500000,
        totalExpensesMinor: 2000000,
        savingsAmountMinor: 6500000,
        savingsRatePercent: 76.5,
        budgetAllocatedMinor: 1000000,
        budgetSpentMinor: 750000,
        budgetUtilizationPercent: 75.0,
        upcomingBills: [],
        recentTransactions: [
          {
            id: "tx-1",
            txType: "expense",
            accountId: "acc-1",
            accountName: "HDFC Savings",
            categoryId: "cat-exp-food",
            categoryName: "Food",
            categoryColor: "#f97316",
            transferId: null,
            amountMinor: 250000,
            currency: "INR",
            txDate: "2026-12-03",
            description: "Fresh Market",
            notes: null,
            paymentMethod: "upi",
            tags: ["groceries"],
            isRecurring: false,
            recurrenceRule: null,
            nextRecurrenceDate: null,
            sourceRefType: "manual",
            sourceRefId: null,
            isDemo: false,
            attachments: [],
            createdAt: "2026-12-03T00:00:00Z",
            updatedAt: "2026-12-03T00:00:00Z",
          },
        ],
        expenseDistribution: [
          {
            categoryId: "cat-exp-food",
            categoryName: "Food",
            color: "#f97316",
            amountMinor: 2000000,
            percent: 100,
          },
        ],
        monthlySeries: [
          {
            month: "2026-12",
            label: "Dec 2026",
            incomeMinor: 8500000,
            expenseMinor: 2000000,
            savingsMinor: 6500000,
          },
        ],
        accountBalances: [
          {
            id: "acc-1",
            name: "HDFC Savings",
            accountType: "savings",
            color: "#10b981",
            balanceMinor: 14500000,
          },
        ],
      },
    });
  });

  it("renders Dashboard with calculated INR KPIs and recent transaction", () => {
    render(<DashboardPage />);
    expect(screen.getByText("Financial Overview")).toBeInTheDocument();
    expect(screen.getAllByText("₹1,45,000.00").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("₹85,000.00")).toBeInTheDocument();
    expect(screen.getByText("₹20,000.00")).toBeInTheDocument();
    expect(screen.getByText("Fresh Market")).toBeInTheDocument();
  });

  it("renders Accounts page and opens Create Account modal", () => {
    render(<AccountsPage />);
    expect(screen.getByText("HDFC Savings")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Add Account/i }));
    expect(screen.getByRole("heading", { name: "Create Account" })).toBeInTheDocument();
  });

  it("renders Budgets page with 70%+ threshold badge", () => {
    render(<BudgetsPage />);
    expect(screen.getByText("Food Budget")).toBeInTheDocument();
    expect(screen.getByText(/70%\+ Alert/i)).toBeInTheDocument();
  });

  it("navigates across screens via Sidebar", () => {
    render(<Sidebar />);
    fireEvent.click(screen.getByRole("button", { name: "Savings Goals" }));
    expect(useVaultStore.getState().activeScreen).toBe("goals");
    fireEvent.click(screen.getByRole("button", { name: "Bills & Reminders" }));
    expect(useVaultStore.getState().activeScreen).toBe("bills");
  });

  it("verifies PIN unlock flow via PinLockScreen", async () => {
    const spy = vi.spyOn(api, "verifyPin").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    useVaultStore.setState({ isLocked: true });
    render(<PinLockScreen />);

    const input = screen.getByLabelText("Application PIN");
    fireEvent.change(input, { target: { value: "0000" } });
    fireEvent.click(screen.getByRole("button", { name: /Unlock VaultNest/i }));
    expect(await screen.findByText(/Incorrect PIN/i)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "2468" } });
    fireEvent.click(screen.getByRole("button", { name: /Unlock VaultNest/i }));
    await vi.waitFor(() => {
      expect(useVaultStore.getState().isLocked).toBe(false);
    });
    spy.mockRestore();
  });
});
