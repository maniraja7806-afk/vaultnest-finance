use tauri::State;

use crate::db::DbState;
use crate::error::AppResult;
use crate::models::{
    Account, AnalyticsReport, AppNotification, ApplicationSettings, Bill, BillPayment, Budget,
    Category, CreateAccountInput, CreateBillInput, CreateBudgetInput, CreateCategoryInput,
    CreateDebtInput, CreateGoalInput, CreateSubscriptionInput, CreateTransactionInput,
    CreateTransferInput, CsvImportResult, CsvImportRow, CsvPreviewRow, DashboardSummary, Debt,
    DebtPayment, GoalContributionInput, PayBillInput, RecordDebtPaymentInput, SavingsContribution,
    SavingsGoal, Subscription, Transaction, TransactionFilter, Transfer, UpdateAccountInput,
    UpdateTransactionInput, UserProfile,
};
use crate::services::{accounts, analytics, data_io, planning, transactions};

#[tauri::command]
pub fn cmd_list_accounts(state: State<'_, DbState>, include_archived: bool) -> AppResult<Vec<Account>> {
    let conn = state.conn.lock().unwrap();
    accounts::list_accounts(&conn, include_archived)
}

#[tauri::command]
pub fn cmd_create_account(state: State<'_, DbState>, input: CreateAccountInput) -> AppResult<Account> {
    let conn = state.conn.lock().unwrap();
    accounts::create_account(&conn, input, false)
}

#[tauri::command]
pub fn cmd_update_account(state: State<'_, DbState>, input: UpdateAccountInput) -> AppResult<Account> {
    let conn = state.conn.lock().unwrap();
    accounts::update_account(&conn, input)
}

#[tauri::command]
pub fn cmd_set_account_archived(state: State<'_, DbState>, id: String, archived: bool) -> AppResult<Account> {
    let conn = state.conn.lock().unwrap();
    accounts::set_account_archived(&conn, &id, archived)
}

#[tauri::command]
pub fn cmd_list_categories(state: State<'_, DbState>, kind: Option<String>) -> AppResult<Vec<Category>> {
    let conn = state.conn.lock().unwrap();
    accounts::list_categories(&conn, kind.as_deref())
}

#[tauri::command]
pub fn cmd_create_category(state: State<'_, DbState>, input: CreateCategoryInput) -> AppResult<Category> {
    let conn = state.conn.lock().unwrap();
    accounts::create_category(&conn, input)
}

#[tauri::command]
pub fn cmd_delete_category(state: State<'_, DbState>, id: String) -> AppResult<()> {
    let conn = state.conn.lock().unwrap();
    accounts::delete_category(&conn, &id)
}

#[tauri::command]
pub fn cmd_create_transfer(state: State<'_, DbState>, input: CreateTransferInput) -> AppResult<Transfer> {
    let mut conn = state.conn.lock().unwrap();
    accounts::create_transfer(&mut conn, input, false)
}

#[tauri::command]
pub fn cmd_list_transfers(state: State<'_, DbState>) -> AppResult<Vec<Transfer>> {
    let conn = state.conn.lock().unwrap();
    accounts::list_transfers(&conn)
}

#[tauri::command]
pub fn cmd_delete_transfer(state: State<'_, DbState>, id: String) -> AppResult<()> {
    let mut conn = state.conn.lock().unwrap();
    accounts::delete_transfer(&mut conn, &id)
}

#[tauri::command]
pub fn cmd_list_transactions(state: State<'_, DbState>, filter: TransactionFilter) -> AppResult<Vec<Transaction>> {
    let conn = state.conn.lock().unwrap();
    transactions::list_transactions(&conn, filter)
}

#[tauri::command]
pub fn cmd_create_transaction(state: State<'_, DbState>, input: CreateTransactionInput) -> AppResult<Transaction> {
    let mut conn = state.conn.lock().unwrap();
    transactions::create_transaction(&mut conn, &state.app_dir, input, Some("manual"), None, false)
}

#[tauri::command]
pub fn cmd_update_transaction(state: State<'_, DbState>, input: UpdateTransactionInput) -> AppResult<Transaction> {
    let mut conn = state.conn.lock().unwrap();
    transactions::update_transaction(&mut conn, input)
}

#[tauri::command]
pub fn cmd_delete_transaction(state: State<'_, DbState>, id: String) -> AppResult<()> {
    let mut conn = state.conn.lock().unwrap();
    transactions::delete_transaction(&mut conn, &id)
}

#[tauri::command]
pub fn cmd_bulk_delete_transactions(state: State<'_, DbState>, ids: Vec<String>) -> AppResult<usize> {
    let mut conn = state.conn.lock().unwrap();
    transactions::bulk_delete_transactions(&mut conn, &ids)
}

#[tauri::command]
pub fn cmd_bulk_update_category(
    state: State<'_, DbState>,
    ids: Vec<String>,
    category_id: Option<String>,
) -> AppResult<usize> {
    let conn = state.conn.lock().unwrap();
    transactions::bulk_update_category(&conn, &ids, category_id.as_deref())
}

#[tauri::command]
pub fn cmd_process_recurring(state: State<'_, DbState>) -> AppResult<usize> {
    let mut conn = state.conn.lock().unwrap();
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
    transactions::process_due_recurring_transactions(&mut conn, &today, &state.app_dir)
}

#[tauri::command]
pub fn cmd_list_budgets(state: State<'_, DbState>) -> AppResult<Vec<Budget>> {
    let conn = state.conn.lock().unwrap();
    planning::list_budgets(&conn)
}

#[tauri::command]
pub fn cmd_create_budget(state: State<'_, DbState>, input: CreateBudgetInput) -> AppResult<Budget> {
    let conn = state.conn.lock().unwrap();
    planning::create_budget(&conn, input, false)
}

#[tauri::command]
pub fn cmd_update_budget(state: State<'_, DbState>, id: String, input: CreateBudgetInput) -> AppResult<Budget> {
    let conn = state.conn.lock().unwrap();
    planning::update_budget(&conn, &id, input)
}

#[tauri::command]
pub fn cmd_delete_budget(state: State<'_, DbState>, id: String) -> AppResult<()> {
    let conn = state.conn.lock().unwrap();
    planning::delete_budget(&conn, &id)
}

#[tauri::command]
pub fn cmd_list_goals(state: State<'_, DbState>) -> AppResult<Vec<SavingsGoal>> {
    let conn = state.conn.lock().unwrap();
    planning::list_savings_goals(&conn)
}

#[tauri::command]
pub fn cmd_create_goal(state: State<'_, DbState>, input: CreateGoalInput) -> AppResult<SavingsGoal> {
    let conn = state.conn.lock().unwrap();
    planning::create_savings_goal(&conn, input, false)
}

#[tauri::command]
pub fn cmd_goal_contribution(state: State<'_, DbState>, input: GoalContributionInput) -> AppResult<SavingsGoal> {
    let mut conn = state.conn.lock().unwrap();
    planning::contribute_or_withdraw_goal(&mut conn, input, false)
}

#[tauri::command]
pub fn cmd_list_goal_contributions(state: State<'_, DbState>, goal_id: String) -> AppResult<Vec<SavingsContribution>> {
    let conn = state.conn.lock().unwrap();
    planning::list_goal_contributions(&conn, &goal_id)
}

#[tauri::command]
pub fn cmd_delete_goal(state: State<'_, DbState>, id: String) -> AppResult<()> {
    let conn = state.conn.lock().unwrap();
    planning::delete_savings_goal(&conn, &id)
}

#[tauri::command]
pub fn cmd_list_subscriptions(state: State<'_, DbState>) -> AppResult<Vec<Subscription>> {
    let conn = state.conn.lock().unwrap();
    planning::list_subscriptions(&conn)
}

#[tauri::command]
pub fn cmd_create_subscription(state: State<'_, DbState>, input: CreateSubscriptionInput) -> AppResult<Subscription> {
    let conn = state.conn.lock().unwrap();
    planning::create_subscription(&conn, input, false)
}

#[tauri::command]
pub fn cmd_update_subscription(
    state: State<'_, DbState>,
    id: String,
    input: CreateSubscriptionInput,
) -> AppResult<Subscription> {
    let conn = state.conn.lock().unwrap();
    planning::update_subscription(&conn, &id, input)
}

#[tauri::command]
pub fn cmd_delete_subscription(state: State<'_, DbState>, id: String) -> AppResult<()> {
    let conn = state.conn.lock().unwrap();
    planning::delete_subscription(&conn, &id)
}

#[tauri::command]
pub fn cmd_renew_subscription(state: State<'_, DbState>, id: String) -> AppResult<Subscription> {
    let mut conn = state.conn.lock().unwrap();
    planning::record_subscription_renewal(&mut conn, &state.app_dir, &id)
}

#[tauri::command]
pub fn cmd_list_bills(state: State<'_, DbState>) -> AppResult<Vec<Bill>> {
    let conn = state.conn.lock().unwrap();
    planning::list_bills(&conn)
}

#[tauri::command]
pub fn cmd_create_bill(state: State<'_, DbState>, input: CreateBillInput) -> AppResult<Bill> {
    let conn = state.conn.lock().unwrap();
    planning::create_bill(&conn, input, false)
}

#[tauri::command]
pub fn cmd_pay_bill(state: State<'_, DbState>, input: PayBillInput) -> AppResult<Bill> {
    let mut conn = state.conn.lock().unwrap();
    planning::pay_bill(&mut conn, &state.app_dir, input)
}

#[tauri::command]
pub fn cmd_list_bill_payments(state: State<'_, DbState>, bill_id: Option<String>) -> AppResult<Vec<BillPayment>> {
    let conn = state.conn.lock().unwrap();
    planning::list_bill_payments(&conn, bill_id.as_deref())
}

#[tauri::command]
pub fn cmd_delete_bill(state: State<'_, DbState>, id: String) -> AppResult<()> {
    let conn = state.conn.lock().unwrap();
    planning::delete_bill(&conn, &id)
}

#[tauri::command]
pub fn cmd_list_debts(state: State<'_, DbState>) -> AppResult<Vec<Debt>> {
    let conn = state.conn.lock().unwrap();
    planning::list_debts(&conn)
}

#[tauri::command]
pub fn cmd_create_debt(state: State<'_, DbState>, input: CreateDebtInput) -> AppResult<Debt> {
    let conn = state.conn.lock().unwrap();
    planning::create_debt(&conn, input, false)
}

#[tauri::command]
pub fn cmd_record_debt_payment(state: State<'_, DbState>, input: RecordDebtPaymentInput) -> AppResult<Debt> {
    let mut conn = state.conn.lock().unwrap();
    planning::record_debt_payment(&mut conn, &state.app_dir, input)
}

#[tauri::command]
pub fn cmd_list_debt_payments(state: State<'_, DbState>, debt_id: String) -> AppResult<Vec<DebtPayment>> {
    let conn = state.conn.lock().unwrap();
    planning::list_debt_payments(&conn, &debt_id)
}

#[tauri::command]
pub fn cmd_delete_debt(state: State<'_, DbState>, id: String) -> AppResult<()> {
    let conn = state.conn.lock().unwrap();
    planning::delete_debt(&conn, &id)
}

#[tauri::command]
pub fn cmd_get_dashboard_summary(
    state: State<'_, DbState>,
    start_date: String,
    end_date: String,
) -> AppResult<DashboardSummary> {
    let conn = state.conn.lock().unwrap();
    analytics::get_dashboard_summary(&conn, &start_date, &end_date)
}

#[tauri::command]
pub fn cmd_get_analytics_report(
    state: State<'_, DbState>,
    start_date: String,
    end_date: String,
) -> AppResult<AnalyticsReport> {
    let conn = state.conn.lock().unwrap();
    analytics::get_analytics_report(&conn, &start_date, &end_date)
}

#[tauri::command]
pub fn cmd_sync_notifications(state: State<'_, DbState>) -> AppResult<Vec<AppNotification>> {
    let conn = state.conn.lock().unwrap();
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
    planning::sync_reminders(&conn, &today)
}

#[tauri::command]
pub fn cmd_list_notifications(state: State<'_, DbState>) -> AppResult<Vec<AppNotification>> {
    let conn = state.conn.lock().unwrap();
    analytics::list_notifications(&conn)
}

#[tauri::command]
pub fn cmd_mark_notification_read(state: State<'_, DbState>, id: String) -> AppResult<()> {
    let conn = state.conn.lock().unwrap();
    analytics::mark_notification_read(&conn, &id)
}

#[tauri::command]
pub fn cmd_mark_all_notifications_read(state: State<'_, DbState>) -> AppResult<()> {
    let conn = state.conn.lock().unwrap();
    analytics::mark_all_notifications_read(&conn)
}

#[tauri::command]
pub fn cmd_clear_read_notifications(state: State<'_, DbState>) -> AppResult<()> {
    let conn = state.conn.lock().unwrap();
    analytics::clear_read_notifications(&conn)
}

#[tauri::command]
pub fn cmd_get_settings(state: State<'_, DbState>) -> AppResult<ApplicationSettings> {
    let conn = state.conn.lock().unwrap();
    let default_backup = state.app_dir.join("backups").to_string_lossy().to_string();
    analytics::get_settings(&conn, &default_backup)
}

#[tauri::command]
pub fn cmd_update_settings(
    state: State<'_, DbState>,
    settings: ApplicationSettings,
) -> AppResult<ApplicationSettings> {
    let mut conn = state.conn.lock().unwrap();
    analytics::update_settings(&mut conn, &settings)
}

#[tauri::command]
pub fn cmd_get_user_profile(state: State<'_, DbState>) -> AppResult<UserProfile> {
    let conn = state.conn.lock().unwrap();
    analytics::get_user_profile(&conn)
}

#[tauri::command]
pub fn cmd_update_user_profile(
    state: State<'_, DbState>,
    name: String,
    email: Option<String>,
    avatar_color: String,
) -> AppResult<UserProfile> {
    let conn = state.conn.lock().unwrap();
    analytics::update_user_profile(&conn, &name, email.as_deref(), &avatar_color)
}

#[tauri::command]
pub fn cmd_set_pin(state: State<'_, DbState>, pin: Option<String>) -> AppResult<UserProfile> {
    let conn = state.conn.lock().unwrap();
    analytics::set_user_pin(&conn, pin.as_deref())
}

#[tauri::command]
pub fn cmd_verify_pin(state: State<'_, DbState>, pin: String) -> AppResult<bool> {
    let conn = state.conn.lock().unwrap();
    analytics::verify_user_pin(&conn, &pin)
}

#[tauri::command]
pub fn cmd_export_csv(state: State<'_, DbState>, filter: TransactionFilter) -> AppResult<String> {
    let conn = state.conn.lock().unwrap();
    data_io::export_transactions_csv(&conn, filter)
}

#[tauri::command]
pub fn cmd_preview_csv_import(
    state: State<'_, DbState>,
    rows: Vec<CsvImportRow>,
) -> AppResult<Vec<CsvPreviewRow>> {
    let conn = state.conn.lock().unwrap();
    data_io::preview_csv_import(&conn, &rows)
}

#[tauri::command]
pub fn cmd_commit_csv_import(
    state: State<'_, DbState>,
    rows: Vec<CsvImportRow>,
    skip_duplicates: bool,
) -> AppResult<CsvImportResult> {
    let mut conn = state.conn.lock().unwrap();
    data_io::commit_csv_import(&mut conn, &state.app_dir, rows, skip_duplicates)
}

#[tauri::command]
pub fn cmd_export_json_backup(state: State<'_, DbState>) -> AppResult<String> {
    let conn = state.conn.lock().unwrap();
    data_io::build_json_backup(&conn)
}

#[tauri::command]
pub fn cmd_save_json_backup_to_file(state: State<'_, DbState>, file_path: String) -> AppResult<String> {
    let mut conn = state.conn.lock().unwrap();
    data_io::write_backup_to_file(&mut conn, &file_path)
}

#[tauri::command]
pub fn cmd_restore_json_backup(state: State<'_, DbState>, json_str: String) -> AppResult<()> {
    let mut conn = state.conn.lock().unwrap();
    data_io::restore_json_backup(&mut conn, &json_str)
}

#[tauri::command]
pub fn cmd_run_db_maintenance(state: State<'_, DbState>) -> AppResult<String> {
    let conn = state.conn.lock().unwrap();
    data_io::run_database_maintenance(&conn)
}

#[tauri::command]
pub fn cmd_seed_demo_data(state: State<'_, DbState>) -> AppResult<()> {
    let mut conn = state.conn.lock().unwrap();
    data_io::seed_demo_data(&mut conn, &state.app_dir)
}

#[tauri::command]
pub fn cmd_clear_demo_data(state: State<'_, DbState>) -> AppResult<()> {
    let mut conn = state.conn.lock().unwrap();
    data_io::clear_demo_data(&mut conn)
}
