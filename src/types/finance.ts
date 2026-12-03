export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP" | "JPY" | "AUD" | "CAD" | "SGD" | "AED";

export type AccountType =
  | "cash_wallet"
  | "savings"
  | "current"
  | "bank"
  | "credit_card"
  | "digital_wallet"
  | "custom";

export type TransactionType = "income" | "expense" | "transfer_out" | "transfer_in";
export type CategoryKind = "income" | "expense";
export type PaymentMethod =
  | "cash"
  | "upi"
  | "debit_card"
  | "credit_card"
  | "bank_transfer"
  | "net_banking"
  | "wallet"
  | "other";

export type RecurrenceRule = "daily" | "weekly" | "monthly" | "quarterly" | "yearly";
export type DateRangePreset =
  | "today"
  | "this_week"
  | "this_month"
  | "last_month"
  | "last_3_months"
  | "this_year"
  | "custom";

export interface UserProfile {
  id: string;
  name: string;
  email: string | null;
  avatarColor: string;
  hasPin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Account {
  id: string;
  name: string;
  accountType: AccountType;
  currency: string;
  openingBalanceMinor: number;
  currentBalanceMinor: number;
  color: string;
  icon: string;
  isArchived: boolean;
  isDemo: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  isDefault: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface Attachment {
  id: string;
  transactionId: string;
  fileName: string;
  storedPath: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface Transaction {
  id: string;
  txType: TransactionType;
  accountId: string;
  accountName?: string;
  categoryId: string | null;
  categoryName?: string | null;
  categoryColor?: string | null;
  transferId: string | null;
  amountMinor: number;
  currency: string;
  txDate: string;
  description: string;
  notes: string | null;
  paymentMethod: PaymentMethod | null;
  tags: string[];
  isRecurring: boolean;
  recurrenceRule: RecurrenceRule | null;
  nextRecurrenceDate: string | null;
  sourceRefType: string | null;
  sourceRefId: string | null;
  isDemo: boolean;
  attachments?: Attachment[];
  createdAt: string;
  updatedAt: string;
}

export interface Transfer {
  id: string;
  fromAccountId: string;
  fromAccountName?: string;
  toAccountId: string;
  toAccountName?: string;
  amountMinor: number;
  txDate: string;
  description: string;
  notes: string | null;
  isDemo: boolean;
  createdAt: string;
}

export interface Budget {
  id: string;
  name: string;
  categoryId: string | null;
  categoryName?: string | null;
  categoryColor?: string | null;
  periodType: "monthly" | "weekly" | "custom";
  startDate: string;
  endDate: string;
  allocatedMinor: number;
  spentMinor: number;
  remainingMinor: number;
  percentConsumed: number;
  alert70Sent: boolean;
  alert90Sent: boolean;
  alert100Sent: boolean;
  isActive: boolean;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  goalType: "laptop" | "college_fees" | "emergency_fund" | "vehicle" | "vacation" | "personal" | "other";
  targetMinor: number;
  currentSavedMinor: number;
  targetDate: string | null;
  associatedAccountId: string | null;
  associatedAccountName?: string | null;
  color: string;
  icon: string;
  status: "active" | "completed" | "paused";
  percentComplete: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SavingsContribution {
  id: string;
  goalId: string;
  accountId: string | null;
  accountName?: string | null;
  destinationAccountId: string | null;
  destinationAccountName?: string | null;
  kind: "contribute" | "withdraw";
  amountMinor: number;
  contributionDate: string;
  note: string | null;
  transferId: string | null;
  isDemo: boolean;
  createdAt: string;
}

export interface Subscription {
  id: string;
  name: string;
  provider: string;
  amountMinor: number;
  billingFrequency: "weekly" | "monthly" | "quarterly" | "yearly";
  nextPaymentDate: string;
  categoryId: string | null;
  categoryName?: string | null;
  accountId: string;
  accountName?: string | null;
  status: "active" | "paused" | "cancelled";
  notes: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Bill {
  id: string;
  name: string;
  billType: "electricity" | "water" | "internet" | "rent" | "mobile" | "loan" | "insurance" | "custom";
  amountMinor: number;
  dueDate: string;
  recurrence: "once" | "weekly" | "monthly" | "quarterly" | "yearly";
  status: "unpaid" | "paid" | "overdue";
  accountId: string | null;
  accountName?: string | null;
  categoryId: string | null;
  categoryName?: string | null;
  notes: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BillPayment {
  id: string;
  billId: string;
  accountId: string;
  accountName?: string | null;
  transactionId: string | null;
  amountMinor: number;
  paidDate: string;
  note: string | null;
  isDemo: boolean;
  createdAt: string;
}

export interface Debt {
  id: string;
  name: string;
  debtType: "borrowed" | "lent" | "personal_loan" | "education_loan" | "credit_card";
  counterparty: string;
  originalMinor: number;
  remainingMinor: number;
  interestRateBps: number | null;
  startDate: string;
  dueDate: string | null;
  status: "active" | "settled";
  notes: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  accountId: string | null;
  accountName?: string | null;
  transactionId: string | null;
  amountMinor: number;
  paymentDate: string;
  note: string | null;
  reflectInAccount: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  kind: "bill_upcoming" | "bill_overdue" | "subscription_renewal" | "budget_threshold" | "goal_milestone" | "system";
  title: string;
  message: string;
  severity: "info" | "warning" | "critical" | "success";
  refType: string | null;
  refId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ApplicationSettings {
  currency: CurrencyCode;
  dateFormat: "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD" | "DD MMM YYYY";
  numberFormat: "indian" | "international";
  theme: "dark" | "light";
  language: string;
  defaultAccountId: string | null;
  onboardingCompleted: boolean;
  demoModeActive: boolean;
  notifyBills: boolean;
  notifySubscriptions: boolean;
  notifyBudgets: boolean;
  notifyGoals: boolean;
  desktopNotifications: boolean;
  billReminderDays: number;
  autoLockMinutes: number;
  backupDirectory: string;
  autoBackupEnabled: boolean;
  lastBackupAt: string | null;
}

export interface DashboardSummary {
  totalBalanceMinor: number;
  totalIncomeMinor: number;
  totalExpensesMinor: number;
  savingsAmountMinor: number;
  savingsRatePercent: number;
  budgetAllocatedMinor: number;
  budgetSpentMinor: number;
  budgetUtilizationPercent: number;
  upcomingBills: Bill[];
  recentTransactions: Transaction[];
  expenseDistribution: Array<{
    categoryId: string | null;
    categoryName: string;
    color: string;
    amountMinor: number;
    percent: number;
  }>;
  monthlySeries: Array<{
    month: string;
    label: string;
    incomeMinor: number;
    expenseMinor: number;
    savingsMinor: number;
  }>;
  accountBalances: Array<{
    id: string;
    name: string;
    accountType: string;
    color: string;
    balanceMinor: number;
  }>;
}

export interface TransactionFilter {
  search?: string;
  txType?: TransactionType | "all";
  categoryId?: string | "all";
  accountId?: string | "all";
  minAmountMinor?: number;
  maxAmountMinor?: number;
  startDate?: string;
  endDate?: string;
  paymentMethod?: PaymentMethod | "all";
  tag?: string;
  sortBy?: "newest" | "oldest" | "highest" | "lowest";
  limit?: number;
  offset?: number;
}

export interface AnalyticsReport {
  startDate: string;
  endDate: string;
  totalIncomeMinor: number;
  totalExpenseMinor: number;
  netCashFlowMinor: number;
  savingsRatePercent: number;
  monthlyTrends: Array<{
    month: string;
    label: string;
    incomeMinor: number;
    expenseMinor: number;
    netMinor: number;
  }>;
  categoryBreakdown: Array<{
    categoryId: string | null;
    categoryName: string;
    color: string;
    amountMinor: number;
    percent: number;
    txCount: number;
  }>;
  accountBreakdown: Array<{
    accountId: string;
    accountName: string;
    accountType: string;
    balanceMinor: number;
    incomeMinor: number;
    expenseMinor: number;
  }>;
  subscriptionMonthlyMinor: number;
  subscriptionYearlyMinor: number;
  budgetPerformance: Budget[];
  periodComparison: {
    currentExpenseMinor: number;
    previousExpenseMinor: number;
    expenseChangePercent: number;
    currentIncomeMinor: number;
    previousIncomeMinor: number;
    incomeChangePercent: number;
  };
}
