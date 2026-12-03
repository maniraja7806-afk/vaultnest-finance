# VaultNest Testing Guide & Coverage

## Automated Test Suites

### 1. Frontend & UI Tests (Vitest + React Testing Library)

Run:
```powershell
npm test
```

Covers:
- `tests/unit/currencyAndDate.test.ts`:
  - Indian (`en-IN`) and International (`en-US`) minor-unit currency formatting (`INR`, `USD`, `EUR`, `GBP`, `JPY`)
  - Exact decimal-string to integer minor-unit parsing without IEEE-754 floating-point drift
  - Date formatting (`DD/MM/YYYY`, `MM/DD/YYYY`, `YYYY-MM-DD`, `DD MMM YYYY`) and preset range resolution (`today`, `this_week`, `this_month`, `last_month`, `this_year`)
- `tests/unit/csvParser.test.ts`:
  - Quoted CSV parsing, escaped quotes, blank line skipping, and date normalization (`DD/MM/YYYY`, `DD-MM-YYYY`, `YYYY-MM-DD`)
- `tests/ui/vaultnestUi.test.tsx`:
  - Dashboard KPI rendering from store state
  - Accounts list and Create Account modal interaction
  - Budget utilization & threshold badge rendering
  - Sidebar navigation across screens
  - PIN Lock screen rejection and unlock state transition

### 2. Rust Backend & SQLite Financial Accuracy Tests (`src-tauri/src/tests.rs`)

Run:
```powershell
cd src-tauri
cargo test
```

Covers (against real in-memory SQLite + migrations):
- `test_income_expense_transfer_and_balance_integrity`:
  - Income increases account balance, expense decreases account balance
  - Transfers debit source and credit destination atomically while staying excluded from dashboard income/expense totals
  - Editing a transaction across amount and account recalculates both old and new accounts accurately
  - Deleting transactions and transfers reverses balances cleanly
- `test_archived_account_retains_history_and_blocks_new_entries`:
  - Archived accounts preserve historical transactions and reject new postings
- `test_budgets_exclude_transfers_and_emit_thresholds`:
  - Transfers do not inflate budget spending
  - Reaching 70%+ triggers deduplicated `budget_threshold` notifications
- `test_savings_goals_bills_debts_and_recurring`:
  - Savings goal internal account transfer avoids double-counting expenses
  - Bill payments deduct account balances and advance recurring due dates
  - Debt repayments reduce remaining principal, settle at zero, and optionally reflect in account balance
  - Recurring transactions generate due occurrences cleanly
- `test_csv_import_json_backup_restore_and_pin`:
  - CSV validation & duplicate detection
  - Full JSON backup export and atomic transactional restoration
  - Salted PIN hashing and verification
