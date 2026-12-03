use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserProfile {
    pub id: String,
    pub name: String,
    pub email: Option<String>,
    pub avatar_color: String,
    pub has_pin: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: String,
    pub name: String,
    pub account_type: String,
    pub currency: String,
    pub opening_balance_minor: i64,
    pub current_balance_minor: i64,
    pub color: String,
    pub icon: String,
    pub is_archived: bool,
    pub is_demo: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateAccountInput {
    pub name: String,
    pub account_type: String,
    pub currency: String,
    pub opening_balance_minor: i64,
    pub color: String,
    pub icon: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAccountInput {
    pub id: String,
    pub name: String,
    pub account_type: String,
    pub color: String,
    pub icon: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub color: String,
    pub icon: String,
    pub is_default: bool,
    pub is_demo: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateCategoryInput {
    pub name: String,
    pub kind: String,
    pub color: String,
    pub icon: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Attachment {
    pub id: String,
    pub transaction_id: String,
    pub file_name: String,
    pub stored_path: String,
    pub mime_type: String,
    pub size_bytes: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transaction {
    pub id: String,
    pub tx_type: String,
    pub account_id: String,
    pub account_name: Option<String>,
    pub category_id: Option<String>,
    pub category_name: Option<String>,
    pub category_color: Option<String>,
    pub transfer_id: Option<String>,
    pub amount_minor: i64,
    pub currency: String,
    pub tx_date: String,
    pub description: String,
    pub notes: Option<String>,
    pub payment_method: Option<String>,
    pub tags: Vec<String>,
    pub is_recurring: bool,
    pub recurrence_rule: Option<String>,
    pub next_recurrence_date: Option<String>,
    pub source_ref_type: Option<String>,
    pub source_ref_id: Option<String>,
    pub is_demo: bool,
    pub attachments: Vec<Attachment>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTransactionInput {
    pub tx_type: String,
    pub account_id: String,
    pub category_id: Option<String>,
    pub amount_minor: i64,
    pub tx_date: String,
    pub description: String,
    pub notes: Option<String>,
    pub payment_method: Option<String>,
    pub tags: Vec<String>,
    pub is_recurring: bool,
    pub recurrence_rule: Option<String>,
    pub attachment_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTransactionInput {
    pub id: String,
    pub tx_type: String,
    pub account_id: String,
    pub category_id: Option<String>,
    pub amount_minor: i64,
    pub tx_date: String,
    pub description: String,
    pub notes: Option<String>,
    pub payment_method: Option<String>,
    pub tags: Vec<String>,
    pub is_recurring: bool,
    pub recurrence_rule: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransactionFilter {
    pub search: Option<String>,
    pub tx_type: Option<String>,
    pub category_id: Option<String>,
    pub account_id: Option<String>,
    pub min_amount_minor: Option<i64>,
    pub max_amount_minor: Option<i64>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub payment_method: Option<String>,
    pub tag: Option<String>,
    pub sort_by: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transfer {
    pub id: String,
    pub from_account_id: String,
    pub from_account_name: Option<String>,
    pub to_account_id: String,
    pub to_account_name: Option<String>,
    pub amount_minor: i64,
    pub tx_date: String,
    pub description: String,
    pub notes: Option<String>,
    pub is_demo: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTransferInput {
    pub from_account_id: String,
    pub to_account_id: String,
    pub amount_minor: i64,
    pub tx_date: String,
    pub description: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Budget {
    pub id: String,
    pub name: String,
    pub category_id: Option<String>,
    pub category_name: Option<String>,
    pub category_color: Option<String>,
    pub period_type: String,
    pub start_date: String,
    pub end_date: String,
    pub allocated_minor: i64,
    pub spent_minor: i64,
    pub remaining_minor: i64,
    pub percent_consumed: f64,
    pub alert_70_sent: bool,
    pub alert_90_sent: bool,
    pub alert_100_sent: bool,
    pub is_active: bool,
    pub is_demo: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateBudgetInput {
    pub name: String,
    pub category_id: Option<String>,
    pub period_type: String,
    pub start_date: String,
    pub end_date: String,
    pub allocated_minor: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavingsGoal {
    pub id: String,
    pub name: String,
    pub goal_type: String,
    pub target_minor: i64,
    pub current_saved_minor: i64,
    pub target_date: Option<String>,
    pub associated_account_id: Option<String>,
    pub associated_account_name: Option<String>,
    pub color: String,
    pub icon: String,
    pub status: String,
    pub percent_complete: f64,
    pub is_demo: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateGoalInput {
    pub name: String,
    pub goal_type: String,
    pub target_minor: i64,
    pub target_date: Option<String>,
    pub associated_account_id: Option<String>,
    pub color: String,
    pub icon: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoalContributionInput {
    pub goal_id: String,
    pub account_id: Option<String>,
    pub destination_account_id: Option<String>,
    pub kind: String,
    pub amount_minor: i64,
    pub contribution_date: String,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavingsContribution {
    pub id: String,
    pub goal_id: String,
    pub account_id: Option<String>,
    pub account_name: Option<String>,
    pub destination_account_id: Option<String>,
    pub destination_account_name: Option<String>,
    pub kind: String,
    pub amount_minor: i64,
    pub contribution_date: String,
    pub note: Option<String>,
    pub transfer_id: Option<String>,
    pub is_demo: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Subscription {
    pub id: String,
    pub name: String,
    pub provider: String,
    pub amount_minor: i64,
    pub billing_frequency: String,
    pub next_payment_date: String,
    pub category_id: Option<String>,
    pub category_name: Option<String>,
    pub account_id: String,
    pub account_name: Option<String>,
    pub status: String,
    pub notes: Option<String>,
    pub is_demo: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSubscriptionInput {
    pub name: String,
    pub provider: String,
    pub amount_minor: i64,
    pub billing_frequency: String,
    pub next_payment_date: String,
    pub category_id: Option<String>,
    pub account_id: String,
    pub status: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bill {
    pub id: String,
    pub name: String,
    pub bill_type: String,
    pub amount_minor: i64,
    pub due_date: String,
    pub recurrence: String,
    pub status: String,
    pub account_id: Option<String>,
    pub account_name: Option<String>,
    pub category_id: Option<String>,
    pub category_name: Option<String>,
    pub notes: Option<String>,
    pub is_demo: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateBillInput {
    pub name: String,
    pub bill_type: String,
    pub amount_minor: i64,
    pub due_date: String,
    pub recurrence: String,
    pub account_id: Option<String>,
    pub category_id: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BillPayment {
    pub id: String,
    pub bill_id: String,
    pub account_id: String,
    pub account_name: Option<String>,
    pub transaction_id: Option<String>,
    pub amount_minor: i64,
    pub paid_date: String,
    pub note: Option<String>,
    pub is_demo: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PayBillInput {
    pub bill_id: String,
    pub account_id: String,
    pub amount_minor: i64,
    pub paid_date: String,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Debt {
    pub id: String,
    pub name: String,
    pub debt_type: String,
    pub counterparty: String,
    pub original_minor: i64,
    pub remaining_minor: i64,
    pub interest_rate_bps: Option<i64>,
    pub start_date: String,
    pub due_date: Option<String>,
    pub status: String,
    pub notes: Option<String>,
    pub is_demo: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateDebtInput {
    pub name: String,
    pub debt_type: String,
    pub counterparty: String,
    pub original_minor: i64,
    pub interest_rate_bps: Option<i64>,
    pub start_date: String,
    pub due_date: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DebtPayment {
    pub id: String,
    pub debt_id: String,
    pub account_id: Option<String>,
    pub account_name: Option<String>,
    pub transaction_id: Option<String>,
    pub amount_minor: i64,
    pub payment_date: String,
    pub note: Option<String>,
    pub reflect_in_account: bool,
    pub is_demo: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordDebtPaymentInput {
    pub debt_id: String,
    pub account_id: Option<String>,
    pub amount_minor: i64,
    pub payment_date: String,
    pub note: Option<String>,
    pub reflect_in_account: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppNotification {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub message: String,
    pub severity: String,
    pub ref_type: Option<String>,
    pub ref_id: Option<String>,
    pub is_read: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplicationSettings {
    pub currency: String,
    pub date_format: String,
    pub number_format: String,
    pub theme: String,
    pub language: String,
    pub default_account_id: Option<String>,
    pub onboarding_completed: bool,
    pub demo_mode_active: bool,
    pub notify_bills: bool,
    pub notify_subscriptions: bool,
    pub notify_budgets: bool,
    pub notify_goals: bool,
    pub desktop_notifications: bool,
    pub bill_reminder_days: i64,
    pub auto_lock_minutes: i64,
    pub backup_directory: String,
    pub auto_backup_enabled: bool,
    pub last_backup_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExpenseSlice {
    pub category_id: Option<String>,
    pub category_name: String,
    pub color: String,
    pub amount_minor: i64,
    pub percent: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthlyPoint {
    pub month: String,
    pub label: String,
    pub income_minor: i64,
    pub expense_minor: i64,
    pub savings_minor: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountBalancePoint {
    pub id: String,
    pub name: String,
    pub account_type: String,
    pub color: String,
    pub balance_minor: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardSummary {
    pub total_balance_minor: i64,
    pub total_income_minor: i64,
    pub total_expenses_minor: i64,
    pub savings_amount_minor: i64,
    pub savings_rate_percent: f64,
    pub budget_allocated_minor: i64,
    pub budget_spent_minor: i64,
    pub budget_utilization_percent: f64,
    pub upcoming_bills: Vec<Bill>,
    pub recent_transactions: Vec<Transaction>,
    pub expense_distribution: Vec<ExpenseSlice>,
    pub monthly_series: Vec<MonthlyPoint>,
    pub account_balances: Vec<AccountBalancePoint>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryAnalytics {
    pub category_id: Option<String>,
    pub category_name: String,
    pub color: String,
    pub amount_minor: i64,
    pub percent: f64,
    pub tx_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountAnalytics {
    pub account_id: String,
    pub account_name: String,
    pub account_type: String,
    pub balance_minor: i64,
    pub income_minor: i64,
    pub expense_minor: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthlyTrendPoint {
    pub month: String,
    pub label: String,
    pub income_minor: i64,
    pub expense_minor: i64,
    pub net_minor: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PeriodComparison {
    pub current_expense_minor: i64,
    pub previous_expense_minor: i64,
    pub expense_change_percent: f64,
    pub current_income_minor: i64,
    pub previous_income_minor: i64,
    pub income_change_percent: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsReport {
    pub start_date: String,
    pub end_date: String,
    pub total_income_minor: i64,
    pub total_expense_minor: i64,
    pub net_cash_flow_minor: i64,
    pub savings_rate_percent: f64,
    pub monthly_trends: Vec<MonthlyTrendPoint>,
    pub category_breakdown: Vec<CategoryAnalytics>,
    pub account_breakdown: Vec<AccountAnalytics>,
    pub subscription_monthly_minor: i64,
    pub subscription_yearly_minor: i64,
    pub budget_performance: Vec<Budget>,
    pub period_comparison: PeriodComparison,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CsvImportRow {
    pub tx_date: String,
    pub tx_type: String,
    pub description: String,
    pub amount_minor: i64,
    pub account_id: String,
    pub category_id: Option<String>,
    pub payment_method: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CsvPreviewRow {
    pub row_number: usize,
    pub tx_date: String,
    pub tx_type: String,
    pub description: String,
    pub amount_minor: i64,
    pub is_duplicate: bool,
    pub validation_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CsvImportResult {
    pub imported_count: usize,
    pub skipped_duplicates: usize,
}
