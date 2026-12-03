# VaultNest Database Schema

VaultNest uses SQLite with foreign keys enforced (`PRAGMA foreign_keys = ON;`) and Write-Ahead Logging (`PRAGMA journal_mode = WAL;`). All monetary values are stored in integer minor units (`INTEGER`, e.g., `100` = ₹1.00).

## Tables

| Table | Purpose | Key Columns |
| --- | --- | --- |
| `schema_migrations` | Tracks applied SQL migrations | `version`, `name`, `applied_at` |
| `users` | Local user profile and optional PIN hash | `id`, `name`, `email`, `pin_hash` |
| `accounts` | Financial accounts and balances | `id`, `name`, `account_type`, `opening_balance_minor`, `current_balance_minor`, `is_archived`, `is_demo` |
| `categories` | Income & expense categories | `id`, `name`, `kind`, `color`, `icon`, `is_default`, `is_demo` |
| `transactions` | Income, expense, and linked transfer legs | `id`, `tx_type`, `account_id`, `category_id`, `transfer_id`, `amount_minor`, `tx_date`, `tags_json`, `is_demo` |
| `transfers` | Inter-account transfer headers | `id`, `from_account_id`, `to_account_id`, `amount_minor`, `tx_date`, `is_demo` |
| `budgets` | Monthly, weekly, and custom budgets | `id`, `name`, `category_id`, `period_type`, `start_date`, `end_date`, `allocated_minor`, `alert_70_sent`, `alert_90_sent`, `alert_100_sent` |
| `savings_goals` | Savings targets and saved amounts | `id`, `name`, `goal_type`, `target_minor`, `current_saved_minor`, `target_date`, `associated_account_id`, `status` |
| `savings_contributions` | Contribution and withdrawal audit trail | `id`, `goal_id`, `account_id`, `destination_account_id`, `kind`, `amount_minor`, `transfer_id` |
| `subscriptions` | Recurring subscription tracker | `id`, `name`, `provider`, `amount_minor`, `billing_frequency`, `next_payment_date`, `status` |
| `bills` | Utility, rent, loan, and custom bills | `id`, `name`, `bill_type`, `amount_minor`, `due_date`, `recurrence`, `status` |
| `bill_payments` | Historical bill payment records | `id`, `bill_id`, `account_id`, `transaction_id`, `amount_minor`, `paid_date` |
| `debts` | Borrowed, lent, loan, and card debts | `id`, `name`, `debt_type`, `counterparty`, `original_minor`, `remaining_minor`, `interest_rate_bps`, `status` |
| `debt_payments` | Debt installment and settlement history | `id`, `debt_id`, `account_id`, `transaction_id`, `amount_minor`, `payment_date`, `reflect_in_account` |
| `attachments` | Receipt/document metadata stored locally | `id`, `transaction_id`, `file_name`, `stored_path`, `mime_type`, `size_bytes` |
| `notifications` | In-app alerts with deduplication keys | `id`, `kind`, `title`, `message`, `severity`, `dedupe_key`, `is_read` |
| `application_settings` | Key-value persisted user preferences | `key`, `value`, `updated_at` |

## Indexes

- `idx_transactions_date` on `transactions(tx_date)`
- `idx_transactions_account` on `transactions(account_id)`
- `idx_transactions_category` on `transactions(category_id)`
- `idx_transactions_type` on `transactions(tx_type)`
- `idx_transfers_accounts` on `transfers(from_account_id, to_account_id)`
- `idx_budgets_period` on `budgets(start_date, end_date)`
- `idx_bills_due_status` on `bills(due_date, status)`
- `idx_subscriptions_next` on `subscriptions(next_payment_date, status)`
- `idx_notifications_read` on `notifications(is_read, created_at)`
