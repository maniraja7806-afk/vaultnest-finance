use rusqlite::Connection;

use crate::error::AppResult;

const MIGRATION_001: &str = r#"
CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    avatar_color TEXT NOT NULL DEFAULT '#10b981',
    pin_hash TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    account_type TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    opening_balance_minor INTEGER NOT NULL DEFAULT 0,
    current_balance_minor INTEGER NOT NULL DEFAULT 0,
    color TEXT NOT NULL DEFAULT '#10b981',
    icon TEXT NOT NULL DEFAULT 'wallet',
    is_archived INTEGER NOT NULL DEFAULT 0,
    is_demo INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('income', 'expense')),
    color TEXT NOT NULL DEFAULT '#10b981',
    icon TEXT NOT NULL DEFAULT 'tag',
    is_default INTEGER NOT NULL DEFAULT 0,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transfers (
    id TEXT PRIMARY KEY,
    from_account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    to_account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
    tx_date TEXT NOT NULL,
    description TEXT NOT NULL,
    notes TEXT,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    tx_type TEXT NOT NULL CHECK(tx_type IN ('income', 'expense', 'transfer_out', 'transfer_in')),
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    transfer_id TEXT REFERENCES transfers(id) ON DELETE CASCADE,
    amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    tx_date TEXT NOT NULL,
    description TEXT NOT NULL,
    notes TEXT,
    payment_method TEXT,
    tags_json TEXT NOT NULL DEFAULT '[]',
    is_recurring INTEGER NOT NULL DEFAULT 0,
    recurrence_rule TEXT,
    next_recurrence_date TEXT,
    source_ref_type TEXT,
    source_ref_id TEXT,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS budgets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    period_type TEXT NOT NULL CHECK(period_type IN ('monthly', 'weekly', 'custom')),
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    allocated_minor INTEGER NOT NULL CHECK(allocated_minor > 0),
    alert_70_sent INTEGER NOT NULL DEFAULT 0,
    alert_90_sent INTEGER NOT NULL DEFAULT 0,
    alert_100_sent INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS savings_goals (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    goal_type TEXT NOT NULL,
    target_minor INTEGER NOT NULL CHECK(target_minor > 0),
    current_saved_minor INTEGER NOT NULL DEFAULT 0 CHECK(current_saved_minor >= 0),
    target_date TEXT,
    associated_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    color TEXT NOT NULL DEFAULT '#10b981',
    icon TEXT NOT NULL DEFAULT 'piggy-bank',
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'completed', 'paused')),
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS savings_contributions (
    id TEXT PRIMARY KEY,
    goal_id TEXT NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
    account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    destination_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    kind TEXT NOT NULL CHECK(kind IN ('contribute', 'withdraw')),
    amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
    contribution_date TEXT NOT NULL,
    note TEXT,
    transfer_id TEXT REFERENCES transfers(id) ON DELETE SET NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    provider TEXT NOT NULL,
    amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
    billing_frequency TEXT NOT NULL CHECK(billing_frequency IN ('weekly', 'monthly', 'quarterly', 'yearly')),
    next_payment_date TEXT NOT NULL,
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'paused', 'cancelled')),
    notes TEXT,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bills (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    bill_type TEXT NOT NULL,
    amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
    due_date TEXT NOT NULL,
    recurrence TEXT NOT NULL DEFAULT 'monthly' CHECK(recurrence IN ('once', 'weekly', 'monthly', 'quarterly', 'yearly')),
    status TEXT NOT NULL DEFAULT 'unpaid' CHECK(status IN ('unpaid', 'paid', 'overdue')),
    account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    notes TEXT,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bill_payments (
    id TEXT PRIMARY KEY,
    bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
    amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
    paid_date TEXT NOT NULL,
    note TEXT,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS debts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    debt_type TEXT NOT NULL CHECK(debt_type IN ('borrowed', 'lent', 'personal_loan', 'education_loan', 'credit_card')),
    counterparty TEXT NOT NULL,
    original_minor INTEGER NOT NULL CHECK(original_minor > 0),
    remaining_minor INTEGER NOT NULL CHECK(remaining_minor >= 0),
    interest_rate_bps INTEGER,
    start_date TEXT NOT NULL,
    due_date TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'settled')),
    notes TEXT,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS debt_payments (
    id TEXT PRIMARY KEY,
    debt_id TEXT NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
    account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
    amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
    payment_date TEXT NOT NULL,
    note TEXT,
    reflect_in_account INTEGER NOT NULL DEFAULT 1,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    transaction_id TEXT REFERENCES transactions(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    stored_path TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'info',
    ref_type TEXT,
    ref_id TEXT,
    dedupe_key TEXT UNIQUE,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS application_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(tx_date);
CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(tx_type);
CREATE INDEX IF NOT EXISTS idx_transfers_accounts ON transfers(from_account_id, to_account_id);
CREATE INDEX IF NOT EXISTS idx_budgets_period ON budgets(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_bills_due_status ON bills(due_date, status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_next ON subscriptions(next_payment_date, status);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(is_read, created_at);
"#;

pub fn run_migrations(conn: &Connection) -> AppResult<()> {
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL
        );",
    )?;

    let v1_applied: i64 = conn.query_row(
        "SELECT COUNT(*) FROM schema_migrations WHERE version = 1",
        [],
        |r| r.get(0),
    )?;

    if v1_applied == 0 {
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute_batch(MIGRATION_001)?;
        seed_defaults(conn, &now)?;
        conn.execute(
            "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?1, ?2, ?3)",
            rusqlite::params![1, "001_initial_schema", now],
        )?;
    }

    Ok(())
}

fn seed_defaults(conn: &Connection, now: &str) -> AppResult<()> {
    // Default user profile
    conn.execute(
        "INSERT OR IGNORE INTO users (id, name, email, avatar_color, pin_hash, created_at, updated_at)
         VALUES ('default-user', 'VaultNest User', NULL, '#10b981', NULL, ?1, ?1)",
        [now],
    )?;

    // Default Expense Categories
    let expense_cats = [
        ("cat-exp-food", "Food", "#f97316", "utensils"),
        ("cat-exp-transport", "Transportation", "#38bdf8", "car"),
        ("cat-exp-shopping", "Shopping", "#ec4899", "shopping-bag"),
        ("cat-exp-education", "Education", "#8b5cf6", "graduation-cap"),
        ("cat-exp-healthcare", "Healthcare", "#ef4444", "heart-pulse"),
        ("cat-exp-entertainment", "Entertainment", "#a855f7", "film"),
        ("cat-exp-housing", "Housing", "#14b8a6", "home"),
        ("cat-exp-utilities", "Utilities", "#eab308", "zap"),
        ("cat-exp-travel", "Travel", "#06b6d4", "plane"),
        ("cat-exp-subscriptions", "Subscriptions", "#6366f1", "repeat"),
        ("cat-exp-personal", "Personal care", "#f43f5e", "sparkles"),
        ("cat-exp-other", "Other", "#64748b", "tag"),
    ];

    for (id, name, color, icon) in expense_cats {
        conn.execute(
            "INSERT OR IGNORE INTO categories (id, name, kind, color, icon, is_default, is_demo, created_at)
             VALUES (?1, ?2, 'expense', ?3, ?4, 1, 0, ?5)",
            rusqlite::params![id, name, color, icon, now],
        )?;
    }

    // Default Income Categories
    let income_cats = [
        ("cat-inc-salary", "Salary", "#10b981", "briefcase"),
        ("cat-inc-freelancing", "Freelancing", "#22c55e", "laptop"),
        ("cat-inc-business", "Business", "#14b8a6", "building-2"),
        ("cat-inc-scholarships", "Scholarships", "#38bdf8", "award"),
        ("cat-inc-investments", "Investments", "#eab308", "trending-up"),
        ("cat-inc-gifts", "Gifts", "#ec4899", "gift"),
        ("cat-inc-other", "Other", "#64748b", "plus-circle"),
    ];

    for (id, name, color, icon) in income_cats {
        conn.execute(
            "INSERT OR IGNORE INTO categories (id, name, kind, color, icon, is_default, is_demo, created_at)
             VALUES (?1, ?2, 'income', ?3, ?4, 1, 0, ?5)",
            rusqlite::params![id, name, color, icon, now],
        )?;
    }

    // Default Application Settings
    let settings = [
        ("currency", "INR"),
        ("dateFormat", "DD MMM YYYY"),
        ("numberFormat", "indian"),
        ("theme", "dark"),
        ("language", "en"),
        ("defaultAccountId", ""),
        ("onboardingCompleted", "false"),
        ("demoModeActive", "false"),
        ("notifyBills", "true"),
        ("notifySubscriptions", "true"),
        ("notifyBudgets", "true"),
        ("notifyGoals", "true"),
        ("desktopNotifications", "true"),
        ("billReminderDays", "5"),
        ("autoLockMinutes", "0"),
        ("backupDirectory", ""),
        ("autoBackupEnabled", "false"),
        ("lastBackupAt", ""),
    ];

    for (k, v) in settings {
        conn.execute(
            "INSERT OR IGNORE INTO application_settings (key, value, updated_at) VALUES (?1, ?2, ?3)",
            rusqlite::params![k, v, now],
        )?;
    }

    Ok(())
}
