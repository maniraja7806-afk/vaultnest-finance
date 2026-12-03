import * as React from "react";
import { ShieldCheck } from "lucide-react";
import { useVaultStore } from "@/stores/useVaultStore";
import { AppShell } from "@/layouts/AppShell";
import { OnboardingPage } from "@/pages/OnboardingPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { AccountsPage } from "@/pages/AccountsPage";
import { AccountDetailsPage } from "@/pages/AccountDetailsPage";
import { TransactionsPage } from "@/pages/TransactionsPage";
import { TransactionFormPage } from "@/pages/TransactionFormPage";
import { IncomeExpensesPage } from "@/pages/IncomeExpensesPage";
import { CategoriesPage } from "@/pages/CategoriesPage";
import { BudgetsPage } from "@/pages/BudgetsPage";
import { GoalsPage } from "@/pages/GoalsPage";
import { SubscriptionsPage } from "@/pages/SubscriptionsPage";
import { BillsPage } from "@/pages/BillsPage";
import { DebtsPage } from "@/pages/DebtsPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { ImportPage } from "@/pages/ImportPage";
import { NotificationsPage } from "@/pages/NotificationsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { BackupPage } from "@/pages/BackupPage";
import { AboutPage } from "@/pages/AboutPage";

export function App() {
  const { initialized, activeScreen, initializeApp } = useVaultStore();
  const [initError, setInitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    initializeApp().catch((err) => {
      setInitError(String(err));
    });
  }, [initializeApp]);

  if (initError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070b14] p-6 text-center text-slate-200">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-[#101829] p-6 space-y-3">
          <h1 className="text-base font-bold text-rose-400">VaultNest Initialization Error</h1>
          <p className="text-xs text-slate-400 break-words">{initError}</p>
        </div>
      </div>
    );
  }

  if (!initialized) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#070b14] text-slate-200">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30 animate-pulse">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div className="text-sm font-semibold tracking-tight">Opening VaultNest...</div>
      </div>
    );
  }

  const renderScreen = () => {
    switch (activeScreen) {
      case "onboarding":
        return <OnboardingPage />;
      case "dashboard":
        return <DashboardPage />;
      case "accounts":
        return <AccountsPage />;
      case "account-details":
        return <AccountDetailsPage />;
      case "transactions":
        return <TransactionsPage />;
      case "transaction-form":
        return <TransactionFormPage />;
      case "income":
        return <IncomeExpensesPage kind="income" />;
      case "expenses":
        return <IncomeExpensesPage kind="expense" />;
      case "categories":
        return <CategoriesPage />;
      case "budgets":
        return <BudgetsPage />;
      case "goals":
        return <GoalsPage />;
      case "subscriptions":
        return <SubscriptionsPage />;
      case "bills":
        return <BillsPage />;
      case "debts":
        return <DebtsPage />;
      case "reports":
        return <ReportsPage />;
      case "import":
        return <ImportPage />;
      case "notifications":
        return <NotificationsPage />;
      case "settings":
        return <SettingsPage />;
      case "backup":
        return <BackupPage />;
      case "about":
        return <AboutPage />;
    }
  };

  return <AppShell>{renderScreen()}</AppShell>;
}

export default App;
