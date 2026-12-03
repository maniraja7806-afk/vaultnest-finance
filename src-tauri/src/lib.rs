pub mod commands;
pub mod db;
pub mod error;
pub mod models;
pub mod security;
pub mod services;
#[cfg(test)]
mod tests;

use tauri::Manager;

use crate::commands::*;
use crate::db::DbState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let app_dir = app
                .path()
                .app_data_dir()
                .expect("Failed to resolve application data directory");
            let db_state = DbState::open_at(app_dir).expect("Failed to initialize SQLite database");
            app.manage(db_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            cmd_list_accounts,
            cmd_create_account,
            cmd_update_account,
            cmd_set_account_archived,
            cmd_list_categories,
            cmd_create_category,
            cmd_delete_category,
            cmd_create_transfer,
            cmd_list_transfers,
            cmd_delete_transfer,
            cmd_list_transactions,
            cmd_create_transaction,
            cmd_update_transaction,
            cmd_delete_transaction,
            cmd_bulk_delete_transactions,
            cmd_bulk_update_category,
            cmd_process_recurring,
            cmd_list_budgets,
            cmd_create_budget,
            cmd_update_budget,
            cmd_delete_budget,
            cmd_list_goals,
            cmd_create_goal,
            cmd_goal_contribution,
            cmd_list_goal_contributions,
            cmd_delete_goal,
            cmd_list_subscriptions,
            cmd_create_subscription,
            cmd_update_subscription,
            cmd_delete_subscription,
            cmd_renew_subscription,
            cmd_list_bills,
            cmd_create_bill,
            cmd_pay_bill,
            cmd_list_bill_payments,
            cmd_delete_bill,
            cmd_list_debts,
            cmd_create_debt,
            cmd_record_debt_payment,
            cmd_list_debt_payments,
            cmd_delete_debt,
            cmd_get_dashboard_summary,
            cmd_get_analytics_report,
            cmd_sync_notifications,
            cmd_list_notifications,
            cmd_mark_notification_read,
            cmd_mark_all_notifications_read,
            cmd_clear_read_notifications,
            cmd_get_settings,
            cmd_update_settings,
            cmd_get_user_profile,
            cmd_update_user_profile,
            cmd_set_pin,
            cmd_verify_pin,
            cmd_export_csv,
            cmd_preview_csv_import,
            cmd_commit_csv_import,
            cmd_export_json_backup,
            cmd_save_json_backup_to_file,
            cmd_restore_json_backup,
            cmd_run_db_maintenance,
            cmd_seed_demo_data,
            cmd_clear_demo_data,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VaultNest desktop application");
}
