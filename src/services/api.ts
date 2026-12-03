import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import type {
  Account,
  AnalyticsReport,
  AppNotification,
  ApplicationSettings,
  Bill,
  BillPayment,
  Budget,
  Category,
  DashboardSummary,
  Debt,
  DebtPayment,
  SavingsContribution,
  SavingsGoal,
  Subscription,
  Transaction,
  TransactionFilter,
  Transfer,
  UserProfile,
} from "@/types/finance";

export interface CsvImportRowInput {
  txDate: string;
  txType: string;
  description: string;
  amountMinor: number;
  accountId: string;
  categoryId: string | null;
  paymentMethod: string | null;
  notes: string | null;
}

export interface CsvPreviewRow {
  rowNumber: number;
  txDate: string;
  txType: string;
  description: string;
  amountMinor: number;
  isDuplicate: boolean;
  validationError: string | null;
}

export interface CsvImportResult {
  importedCount: number;
  skippedDuplicates: number;
}

export const isTauriRuntime = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const api = {
  // Accounts & Transfers
  listAccounts: (includeArchived = true) =>
    invoke<Account[]>("cmd_list_accounts", { includeArchived }),
  createAccount: (input: {
    name: string;
    accountType: string;
    currency: string;
    openingBalanceMinor: number;
    color: string;
    icon: string;
    notes: string | null;
  }) => invoke<Account>("cmd_create_account", { input }),
  updateAccount: (input: {
    id: string;
    name: string;
    accountType: string;
    color: string;
    icon: string;
    notes: string | null;
  }) => invoke<Account>("cmd_update_account", { input }),
  setAccountArchived: (id: string, archived: boolean) =>
    invoke<Account>("cmd_set_account_archived", { id, archived }),

  createTransfer: (input: {
    fromAccountId: string;
    toAccountId: string;
    amountMinor: number;
    txDate: string;
    description: string;
    notes: string | null;
  }) => invoke<Transfer>("cmd_create_transfer", { input }),
  listTransfers: () => invoke<Transfer[]>("cmd_list_transfers"),
  deleteTransfer: (id: string) => invoke<void>("cmd_delete_transfer", { id }),

  // Categories
  listCategories: (kind?: "income" | "expense") =>
    invoke<Category[]>("cmd_list_categories", { kind: kind ?? null }),
  createCategory: (input: { name: string; kind: string; color: string; icon: string }) =>
    invoke<Category>("cmd_create_category", { input }),
  deleteCategory: (id: string) => invoke<void>("cmd_delete_category", { id }),

  // Transactions
  listTransactions: (filter: TransactionFilter = {}) =>
    invoke<Transaction[]>("cmd_list_transactions", { filter }),
  createTransaction: (input: {
    txType: string;
    accountId: string;
    categoryId: string | null;
    amountMinor: number;
    txDate: string;
    description: string;
    notes: string | null;
    paymentMethod: string | null;
    tags: string[];
    isRecurring: boolean;
    recurrenceRule: string | null;
    attachmentPath: string | null;
  }) => invoke<Transaction>("cmd_create_transaction", { input }),
  updateTransaction: (input: {
    id: string;
    txType: string;
    accountId: string;
    categoryId: string | null;
    amountMinor: number;
    txDate: string;
    description: string;
    notes: string | null;
    paymentMethod: string | null;
    tags: string[];
    isRecurring: boolean;
    recurrenceRule: string | null;
  }) => invoke<Transaction>("cmd_update_transaction", { input }),
  deleteTransaction: (id: string) => invoke<void>("cmd_delete_transaction", { id }),
  bulkDeleteTransactions: (ids: string[]) =>
    invoke<number>("cmd_bulk_delete_transactions", { ids }),
  bulkUpdateCategory: (ids: string[], categoryId: string | null) =>
    invoke<number>("cmd_bulk_update_category", { ids, categoryId }),
  processRecurring: () => invoke<number>("cmd_process_recurring"),

  // Budgets
  listBudgets: () => invoke<Budget[]>("cmd_list_budgets"),
  createBudget: (input: {
    name: string;
    categoryId: string | null;
    periodType: string;
    startDate: string;
    endDate: string;
    allocatedMinor: number;
  }) => invoke<Budget>("cmd_create_budget", { input }),
  updateBudget: (
    id: string,
    input: {
      name: string;
      categoryId: string | null;
      periodType: string;
      startDate: string;
      endDate: string;
      allocatedMinor: number;
    }
  ) => invoke<Budget>("cmd_update_budget", { id, input }),
  deleteBudget: (id: string) => invoke<void>("cmd_delete_budget", { id }),

  // Savings Goals
  listGoals: () => invoke<SavingsGoal[]>("cmd_list_goals"),
  createGoal: (input: {
    name: string;
    goalType: string;
    targetMinor: number;
    targetDate: string | null;
    associatedAccountId: string | null;
    color: string;
    icon: string;
  }) => invoke<SavingsGoal>("cmd_create_goal", { input }),
  goalContribution: (input: {
    goalId: string;
    accountId: string | null;
    destinationAccountId: string | null;
    kind: "contribute" | "withdraw";
    amountMinor: number;
    contributionDate: string;
    note: string | null;
  }) => invoke<SavingsGoal>("cmd_goal_contribution", { input }),
  listGoalContributions: (goalId: string) =>
    invoke<SavingsContribution[]>("cmd_list_goal_contributions", { goalId }),
  deleteGoal: (id: string) => invoke<void>("cmd_delete_goal", { id }),

  // Subscriptions
  listSubscriptions: () => invoke<Subscription[]>("cmd_list_subscriptions"),
  createSubscription: (input: {
    name: string;
    provider: string;
    amountMinor: number;
    billingFrequency: string;
    nextPaymentDate: string;
    categoryId: string | null;
    accountId: string;
    status: string;
    notes: string | null;
  }) => invoke<Subscription>("cmd_create_subscription", { input }),
  updateSubscription: (
    id: string,
    input: {
      name: string;
      provider: string;
      amountMinor: number;
      billingFrequency: string;
      nextPaymentDate: string;
      categoryId: string | null;
      accountId: string;
      status: string;
      notes: string | null;
    }
  ) => invoke<Subscription>("cmd_update_subscription", { id, input }),
  deleteSubscription: (id: string) => invoke<void>("cmd_delete_subscription", { id }),
  renewSubscription: (id: string) => invoke<Subscription>("cmd_renew_subscription", { id }),

  // Bills
  listBills: () => invoke<Bill[]>("cmd_list_bills"),
  createBill: (input: {
    name: string;
    billType: string;
    amountMinor: number;
    dueDate: string;
    recurrence: string;
    accountId: string | null;
    categoryId: string | null;
    notes: string | null;
  }) => invoke<Bill>("cmd_create_bill", { input }),
  payBill: (input: {
    billId: string;
    accountId: string;
    amountMinor: number;
    paidDate: string;
    note: string | null;
  }) => invoke<Bill>("cmd_pay_bill", { input }),
  listBillPayments: (billId?: string) =>
    invoke<BillPayment[]>("cmd_list_bill_payments", { billId: billId ?? null }),
  deleteBill: (id: string) => invoke<void>("cmd_delete_bill", { id }),

  // Debts
  listDebts: () => invoke<Debt[]>("cmd_list_debts"),
  createDebt: (input: {
    name: string;
    debtType: string;
    counterparty: string;
    originalMinor: number;
    interestRateBps: number | null;
    startDate: string;
    dueDate: string | null;
    notes: string | null;
  }) => invoke<Debt>("cmd_create_debt", { input }),
  recordDebtPayment: (input: {
    debtId: string;
    accountId: string | null;
    amountMinor: number;
    paymentDate: string;
    note: string | null;
    reflectInAccount: boolean;
  }) => invoke<Debt>("cmd_record_debt_payment", { input }),
  listDebtPayments: (debtId: string) =>
    invoke<DebtPayment[]>("cmd_list_debt_payments", { debtId }),
  deleteDebt: (id: string) => invoke<void>("cmd_delete_debt", { id }),

  // Dashboard & Analytics
  getDashboardSummary: (startDate: string, endDate: string) =>
    invoke<DashboardSummary>("cmd_get_dashboard_summary", { startDate, endDate }),
  getAnalyticsReport: (startDate: string, endDate: string) =>
    invoke<AnalyticsReport>("cmd_get_analytics_report", { startDate, endDate }),

  // Notifications
  syncNotifications: () => invoke<AppNotification[]>("cmd_sync_notifications"),
  listNotifications: () => invoke<AppNotification[]>("cmd_list_notifications"),
  markNotificationRead: (id: string) => invoke<void>("cmd_mark_notification_read", { id }),
  markAllNotificationsRead: () => invoke<void>("cmd_mark_all_notifications_read"),
  clearReadNotifications: () => invoke<void>("cmd_clear_read_notifications"),

  // Settings & Security
  getSettings: () => invoke<ApplicationSettings>("cmd_get_settings"),
  updateSettings: (settings: ApplicationSettings) =>
    invoke<ApplicationSettings>("cmd_update_settings", { settings }),
  getUserProfile: () => invoke<UserProfile>("cmd_get_user_profile"),
  updateUserProfile: (name: string, email: string | null, avatarColor: string) =>
    invoke<UserProfile>("cmd_update_user_profile", { name, email, avatarColor }),
  setPin: (pin: string | null) => invoke<UserProfile>("cmd_set_pin", { pin }),
  verifyPin: (pin: string) => invoke<boolean>("cmd_verify_pin", { pin }),

  // Data IO & Demo
  exportCsv: (filter: TransactionFilter = {}) => invoke<string>("cmd_export_csv", { filter }),
  previewCsvImport: (rows: CsvImportRowInput[]) =>
    invoke<CsvPreviewRow[]>("cmd_preview_csv_import", { rows }),
  commitCsvImport: (rows: CsvImportRowInput[], skipDuplicates: boolean) =>
    invoke<CsvImportResult>("cmd_commit_csv_import", { rows, skipDuplicates }),
  exportJsonBackup: () => invoke<string>("cmd_export_json_backup"),
  saveJsonBackupToFile: (filePath: string) =>
    invoke<string>("cmd_save_json_backup_to_file", { filePath }),
  restoreJsonBackup: (jsonStr: string) => invoke<void>("cmd_restore_json_backup", { jsonStr }),
  runDbMaintenance: () => invoke<string>("cmd_run_db_maintenance"),
  seedDemoData: () => invoke<void>("cmd_seed_demo_data"),
  clearDemoData: () => invoke<void>("cmd_clear_demo_data"),
};

export async function pickAttachmentFile(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    multiple: false,
    title: "Select Receipt or Document",
    filters: [
      { name: "Documents & Images", extensions: ["png", "jpg", "jpeg", "webp", "pdf", "txt"] },
    ],
  });
  return typeof selected === "string" ? selected : null;
}

export async function pickTextFile(
  title: string,
  extensions: string[]
): Promise<{ name: string; content: string } | null> {
  if (isTauriRuntime()) {
    const selected = await open({
      multiple: false,
      title,
      filters: [{ name: "Supported Files", extensions }],
    });
    if (typeof selected === "string") {
      const content = await readTextFile(selected);
      const name = selected.split(/[\\/]/).pop() ?? "file";
      return { name, content };
    }
    return null;
  }
  return null;
}

export async function saveTextWithDialog(
  defaultFileName: string,
  content: string,
  filterName: string,
  extensions: string[]
): Promise<boolean> {
  if (isTauriRuntime()) {
    const target = await save({
      defaultPath: defaultFileName,
      filters: [{ name: filterName, extensions }],
    });
    if (!target) return false;
    await writeTextFile(target, content);
    return true;
  }
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = defaultFileName;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function saveBinaryWithDialog(
  defaultFileName: string,
  bytes: Uint8Array,
  filterName: string,
  extensions: string[]
): Promise<boolean> {
  if (isTauriRuntime()) {
    const target = await save({
      defaultPath: defaultFileName,
      filters: [{ name: filterName, extensions }],
    });
    if (!target) return false;
    await writeFile(target, bytes);
    return true;
  }
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = defaultFileName;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function triggerDesktopNotification(title: string, body: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    let granted = await isPermissionGranted();
    if (!granted) {
      const perm = await requestPermission();
      granted = perm === "granted";
    }
    if (granted) {
      sendNotification({ title, body });
    }
  } catch {
    // Graceful no-op if OS notification service is unavailable
  }
}
