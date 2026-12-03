use chrono::{Datelike, NaiveDate};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

use crate::db::now_iso;
use crate::error::{AppError, AppResult};
use crate::models::{
    Account, Bill, BillPayment, Budget, Category, CreateAccountInput, CreateBillInput,
    CreateBudgetInput, CreateDebtInput, CreateGoalInput, CreateSubscriptionInput,
    CreateTransactionInput, CreateTransferInput, CsvImportResult, CsvImportRow, CsvPreviewRow,
    Debt, DebtPayment, GoalContributionInput, SavingsContribution, SavingsGoal, Subscription,
    TransactionFilter, Transfer,
};
use crate::services::accounts::{create_account, create_transfer, list_accounts, list_categories};
use crate::services::planning::{
    contribute_or_withdraw_goal, create_bill, create_budget, create_debt, create_savings_goal,
    create_subscription, list_bill_payments, list_bills, list_budgets, list_debts,
    list_savings_goals, list_subscriptions,
};
use crate::services::transactions::{create_transaction, list_transactions};

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultBackup {
    pub app: String,
    pub schema_version: i32,
    pub exported_at: String,
    pub accounts: Vec<Account>,
    pub categories: Vec<Category>,
    pub transfers: Vec<Transfer>,
    pub transactions: Vec<crate::models::Transaction>,
    pub budgets: Vec<Budget>,
    pub savings_goals: Vec<SavingsGoal>,
    pub savings_contributions: Vec<SavingsContribution>,
    pub subscriptions: Vec<Subscription>,
    pub bills: Vec<Bill>,
    pub bill_payments: Vec<BillPayment>,
    pub debts: Vec<Debt>,
    pub debt_payments: Vec<DebtPayment>,
    pub settings: Vec<(String, String)>,
}

pub fn export_transactions_csv(conn: &Connection, filter: TransactionFilter) -> AppResult<String> {
    let txs = list_transactions(conn, filter)?;
    let mut wtr = csv::Writer::from_writer(Vec::new());
    wtr.write_record([
        "Date",
        "Type",
        "Description",
        "Category",
        "Account",
        "Amount",
        "Currency",
        "Payment Method",
        "Tags",
        "Notes",
        "Demo",
    ])?;

    for tx in txs {
        let divisor = if tx.currency == "JPY" { 1.0 } else { 100.0 };
        let amount_str = if tx.currency == "JPY" {
            format!("{}", tx.amount_minor)
        } else {
            format!("{:.2}", tx.amount_minor as f64 / divisor)
        };
        wtr.write_record([
            tx.tx_date,
            tx.tx_type,
            tx.description,
            tx.category_name.unwrap_or_default(),
            tx.account_name.unwrap_or_default(),
            amount_str,
            tx.currency,
            tx.payment_method.unwrap_or_default(),
            tx.tags.join("|"),
            tx.notes.unwrap_or_default(),
            if tx.is_demo { "yes" } else { "no" }.to_string(),
        ])?;
    }
    let bytes = wtr.into_inner().map_err(|e| AppError::Validation(e.to_string()))?;
    String::from_utf8(bytes).map_err(|e| AppError::Validation(e.to_string()))
}

pub fn preview_csv_import(conn: &Connection, rows: &[CsvImportRow]) -> AppResult<Vec<CsvPreviewRow>> {
    let mut out = Vec::with_capacity(rows.len());
    for (idx, row) in rows.iter().enumerate() {
        let mut error: Option<String> = None;
        if NaiveDate::parse_from_str(&row.tx_date, "%Y-%m-%d").is_err() {
            error = Some("Invalid date (expected YYYY-MM-DD)".to_string());
        } else if row.tx_type != "income" && row.tx_type != "expense" {
            error = Some("Type must be 'income' or 'expense'".to_string());
        } else if row.amount_minor <= 0 {
            error = Some("Amount must be greater than zero".to_string());
        } else if row.description.trim().is_empty() {
            error = Some("Description is required".to_string());
        }

        let dup_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM transactions
             WHERE tx_date = ?1 AND tx_type = ?2 AND amount_minor = ?3 AND LOWER(description) = LOWER(?4) AND account_id = ?5",
            params![
                row.tx_date,
                row.tx_type,
                row.amount_minor,
                row.description.trim(),
                row.account_id
            ],
            |r| r.get(0),
        )?;

        out.push(CsvPreviewRow {
            row_number: idx + 1,
            tx_date: row.tx_date.clone(),
            tx_type: row.tx_type.clone(),
            description: row.description.clone(),
            amount_minor: row.amount_minor,
            is_duplicate: dup_count > 0,
            validation_error: error,
        });
    }
    Ok(out)
}

pub fn commit_csv_import(
    conn: &mut Connection,
    app_dir: &Path,
    rows: Vec<CsvImportRow>,
    skip_duplicates: bool,
) -> AppResult<CsvImportResult> {
    let previews = preview_csv_import(conn, &rows)?;
    for p in &previews {
        if let Some(err) = &p.validation_error {
            return Err(AppError::Validation(format!("Row {}: {err}", p.row_number)));
        }
    }

    let mut imported_count = 0usize;
    let mut skipped_duplicates = 0usize;

    for (row, preview) in rows.into_iter().zip(previews.into_iter()) {
        if skip_duplicates && preview.is_duplicate {
            skipped_duplicates += 1;
            continue;
        }
        create_transaction(
            conn,
            app_dir,
            CreateTransactionInput {
                tx_type: row.tx_type,
                account_id: row.account_id,
                category_id: row.category_id,
                amount_minor: row.amount_minor,
                tx_date: row.tx_date,
                description: row.description,
                notes: row.notes,
                payment_method: row.payment_method,
                tags: vec!["imported".to_string()],
                is_recurring: false,
                recurrence_rule: None,
                attachment_path: None,
            },
            Some("csv_import"),
            None,
            false,
        )?;
        imported_count += 1;
    }

    Ok(CsvImportResult {
        imported_count,
        skipped_duplicates,
    })
}

pub fn build_json_backup(conn: &Connection) -> AppResult<String> {
    let accounts = list_accounts(conn, true)?;
    let categories = list_categories(conn, None)?;
    let transfers = crate::services::accounts::list_transfers(conn)?;
    let transactions = list_transactions(
        conn,
        TransactionFilter {
            search: None,
            tx_type: None,
            category_id: None,
            account_id: None,
            min_amount_minor: None,
            max_amount_minor: None,
            start_date: None,
            end_date: None,
            payment_method: None,
            tag: None,
            sort_by: Some("oldest".to_string()),
            limit: Some(5000),
            offset: Some(0),
        },
    )?;
    let budgets = list_budgets(conn)?;
    let savings_goals = list_savings_goals(conn)?;

    let mut savings_contributions = Vec::new();
    for g in &savings_goals {
        let mut items = crate::services::planning::list_goal_contributions(conn, &g.id)?;
        savings_contributions.append(&mut items);
    }

    let subscriptions = list_subscriptions(conn)?;
    let bills = list_bills(conn)?;
    let bill_payments = list_bill_payments(conn, None)?;
    let debts = list_debts(conn)?;
    let mut debt_payments = Vec::new();
    for d in &debts {
        let mut items = crate::services::planning::list_debt_payments(conn, &d.id)?;
        debt_payments.append(&mut items);
    }

    let mut set_stmt = conn.prepare("SELECT key, value FROM application_settings")?;
    let settings = set_stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?
        .collect::<Result<Vec<_>, _>>()?;

    let backup = VaultBackup {
        app: "VaultNest".to_string(),
        schema_version: 1,
        exported_at: now_iso(),
        accounts,
        categories,
        transfers,
        transactions,
        budgets,
        savings_goals,
        savings_contributions,
        subscriptions,
        bills,
        bill_payments,
        debts,
        debt_payments,
        settings,
    };

    Ok(serde_json::to_string_pretty(&backup)?)
}

pub fn restore_json_backup(conn: &mut Connection, json_str: &str) -> AppResult<()> {
    let backup: VaultBackup = serde_json::from_str(json_str)
        .map_err(|e| AppError::Validation(format!("Invalid backup JSON format: {e}")))?;
    if backup.app != "VaultNest" {
        return Err(AppError::Validation("Backup file is not a valid VaultNest backup.".to_string()));
    }

    let now = now_iso();
    let tx = conn.transaction()?;

    // Clear existing financial tables in safe foreign-key order
    tx.execute("DELETE FROM attachments", [])?;
    tx.execute("DELETE FROM debt_payments", [])?;
    tx.execute("DELETE FROM debts", [])?;
    tx.execute("DELETE FROM bill_payments", [])?;
    tx.execute("DELETE FROM bills", [])?;
    tx.execute("DELETE FROM subscriptions", [])?;
    tx.execute("DELETE FROM savings_contributions", [])?;
    tx.execute("DELETE FROM savings_goals", [])?;
    tx.execute("DELETE FROM budgets", [])?;
    tx.execute("DELETE FROM transactions", [])?;
    tx.execute("DELETE FROM transfers", [])?;
    tx.execute("DELETE FROM accounts", [])?;
    tx.execute("DELETE FROM categories", [])?;
    tx.execute("DELETE FROM notifications", [])?;

    for c in backup.categories {
        tx.execute(
            "INSERT INTO categories (id, name, kind, color, icon, is_default, is_demo, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                c.id,
                c.name,
                c.kind,
                c.color,
                c.icon,
                if c.is_default { 1 } else { 0 },
                if c.is_demo { 1 } else { 0 },
                c.created_at
            ],
        )?;
    }

    for a in backup.accounts {
        tx.execute(
            "INSERT INTO accounts (
                id, name, account_type, currency, opening_balance_minor, current_balance_minor,
                color, icon, is_archived, is_demo, notes, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            params![
                a.id,
                a.name,
                a.account_type,
                a.currency,
                a.opening_balance_minor,
                a.current_balance_minor,
                a.color,
                a.icon,
                if a.is_archived { 1 } else { 0 },
                if a.is_demo { 1 } else { 0 },
                a.notes,
                a.created_at,
                a.updated_at
            ],
        )?;
    }

    for tr in backup.transfers {
        tx.execute(
            "INSERT INTO transfers (id, from_account_id, to_account_id, amount_minor, tx_date, description, notes, is_demo, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                tr.id,
                tr.from_account_id,
                tr.to_account_id,
                tr.amount_minor,
                tr.tx_date,
                tr.description,
                tr.notes,
                if tr.is_demo { 1 } else { 0 },
                tr.created_at
            ],
        )?;
    }

    for t in backup.transactions {
        let tags_json = serde_json::to_string(&t.tags)?;
        tx.execute(
            "INSERT INTO transactions (
                id, tx_type, account_id, category_id, transfer_id, amount_minor, currency, tx_date,
                description, notes, payment_method, tags_json, is_recurring, recurrence_rule,
                next_recurrence_date, source_ref_type, source_ref_id, is_demo, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)",
            params![
                t.id,
                t.tx_type,
                t.account_id,
                t.category_id,
                t.transfer_id,
                t.amount_minor,
                t.currency,
                t.tx_date,
                t.description,
                t.notes,
                t.payment_method,
                tags_json,
                if t.is_recurring { 1 } else { 0 },
                t.recurrence_rule,
                t.next_recurrence_date,
                t.source_ref_type,
                t.source_ref_id,
                if t.is_demo { 1 } else { 0 },
                t.created_at,
                t.updated_at
            ],
        )?;
    }

    for b in backup.budgets {
        tx.execute(
            "INSERT INTO budgets (
                id, name, category_id, period_type, start_date, end_date, allocated_minor,
                alert_70_sent, alert_90_sent, alert_100_sent, is_active, is_demo, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                b.id,
                b.name,
                b.category_id,
                b.period_type,
                b.start_date,
                b.end_date,
                b.allocated_minor,
                if b.alert_70_sent { 1 } else { 0 },
                if b.alert_90_sent { 1 } else { 0 },
                if b.alert_100_sent { 1 } else { 0 },
                if b.is_active { 1 } else { 0 },
                if b.is_demo { 1 } else { 0 },
                b.created_at,
                b.updated_at
            ],
        )?;
    }

    for g in backup.savings_goals {
        tx.execute(
            "INSERT INTO savings_goals (
                id, name, goal_type, target_minor, current_saved_minor, target_date,
                associated_account_id, color, icon, status, is_demo, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            params![
                g.id,
                g.name,
                g.goal_type,
                g.target_minor,
                g.current_saved_minor,
                g.target_date,
                g.associated_account_id,
                g.color,
                g.icon,
                g.status,
                if g.is_demo { 1 } else { 0 },
                g.created_at,
                g.updated_at
            ],
        )?;
    }

    for sc in backup.savings_contributions {
        tx.execute(
            "INSERT INTO savings_contributions (
                id, goal_id, account_id, destination_account_id, kind, amount_minor,
                contribution_date, note, transfer_id, is_demo, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                sc.id,
                sc.goal_id,
                sc.account_id,
                sc.destination_account_id,
                sc.kind,
                sc.amount_minor,
                sc.contribution_date,
                sc.note,
                sc.transfer_id,
                if sc.is_demo { 1 } else { 0 },
                sc.created_at
            ],
        )?;
    }

    for s in backup.subscriptions {
        tx.execute(
            "INSERT INTO subscriptions (
                id, name, provider, amount_minor, billing_frequency, next_payment_date,
                category_id, account_id, status, notes, is_demo, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            params![
                s.id,
                s.name,
                s.provider,
                s.amount_minor,
                s.billing_frequency,
                s.next_payment_date,
                s.category_id,
                s.account_id,
                s.status,
                s.notes,
                if s.is_demo { 1 } else { 0 },
                s.created_at,
                s.updated_at
            ],
        )?;
    }

    for b in backup.bills {
        tx.execute(
            "INSERT INTO bills (
                id, name, bill_type, amount_minor, due_date, recurrence, status,
                account_id, category_id, notes, is_demo, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            params![
                b.id,
                b.name,
                b.bill_type,
                b.amount_minor,
                b.due_date,
                b.recurrence,
                b.status,
                b.account_id,
                b.category_id,
                b.notes,
                if b.is_demo { 1 } else { 0 },
                b.created_at,
                b.updated_at
            ],
        )?;
    }

    for bp in backup.bill_payments {
        tx.execute(
            "INSERT INTO bill_payments (id, bill_id, account_id, transaction_id, amount_minor, paid_date, note, is_demo, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                bp.id,
                bp.bill_id,
                bp.account_id,
                bp.transaction_id,
                bp.amount_minor,
                bp.paid_date,
                bp.note,
                if bp.is_demo { 1 } else { 0 },
                bp.created_at
            ],
        )?;
    }

    for d in backup.debts {
        tx.execute(
            "INSERT INTO debts (
                id, name, debt_type, counterparty, original_minor, remaining_minor, interest_rate_bps,
                start_date, due_date, status, notes, is_demo, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                d.id,
                d.name,
                d.debt_type,
                d.counterparty,
                d.original_minor,
                d.remaining_minor,
                d.interest_rate_bps,
                d.start_date,
                d.due_date,
                d.status,
                d.notes,
                if d.is_demo { 1 } else { 0 },
                d.created_at,
                d.updated_at
            ],
        )?;
    }

    for dp in backup.debt_payments {
        tx.execute(
            "INSERT INTO debt_payments (
                id, debt_id, account_id, transaction_id, amount_minor, payment_date, note, reflect_in_account, is_demo, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                dp.id,
                dp.debt_id,
                dp.account_id,
                dp.transaction_id,
                dp.amount_minor,
                dp.payment_date,
                dp.note,
                if dp.reflect_in_account { 1 } else { 0 },
                if dp.is_demo { 1 } else { 0 },
                dp.created_at
            ],
        )?;
    }

    for (k, v) in backup.settings {
        tx.execute(
            "INSERT INTO application_settings (key, value, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![k, v, now],
        )?;
    }

    tx.commit()?;
    Ok(())
}

pub fn write_backup_to_file(conn: &mut Connection, file_path: &str) -> AppResult<String> {
    let json = build_json_backup(conn)?;
    let path = Path::new(file_path);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, json)?;
    let now = now_iso();
    conn.execute(
        "INSERT INTO application_settings (key, value, updated_at) VALUES ('lastBackupAt', ?1, ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        [&now],
    )?;
    Ok(file_path.to_string())
}

pub fn run_database_maintenance(conn: &Connection) -> AppResult<String> {
    conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE); VACUUM; ANALYZE;")?;
    Ok("Database vacuumed, analyzed, and WAL checkpointed successfully.".to_string())
}

pub fn seed_demo_data(conn: &mut Connection, app_dir: &Path) -> AppResult<()> {
    let existing_demo: i64 = conn.query_row(
        "SELECT COUNT(*) FROM accounts WHERE is_demo = 1",
        [],
        |r| r.get(0),
    )?;
    if existing_demo > 0 {
        return Ok(());
    }

    let today = chrono::Local::now().date_naive();
    let ym_cur = format!("{:04}-{:02}", today.year(), today.month());
    let prev1 = today.checked_sub_months(chrono::Months::new(1)).unwrap_or(today);
    let ym_prev1 = format!("{:04}-{:02}", prev1.year(), prev1.month());
    let prev2 = today.checked_sub_months(chrono::Months::new(2)).unwrap_or(today);
    let ym_prev2 = format!("{:04}-{:02}", prev2.year(), prev2.month());

    let hdfc = create_account(
        conn,
        CreateAccountInput {
            name: "HDFC Salary Savings".to_string(),
            account_type: "savings".to_string(),
            currency: "INR".to_string(),
            opening_balance_minor: 14500000, // ₹1,45,000.00
            color: "#10b981".to_string(),
            icon: "landmark".to_string(),
            notes: Some("Primary salary & savings account (Demo)".to_string()),
        },
        true,
    )?;

    let upi = create_account(
        conn,
        CreateAccountInput {
            name: "UPI Daily Wallet".to_string(),
            account_type: "digital_wallet".to_string(),
            currency: "INR".to_string(),
            opening_balance_minor: 1200000, // ₹12,000.00
            color: "#38bdf8".to_string(),
            icon: "smartphone".to_string(),
            notes: Some("Quick daily UPI spending (Demo)".to_string()),
        },
        true,
    )?;

    let cash = create_account(
        conn,
        CreateAccountInput {
            name: "Cash Wallet".to_string(),
            account_type: "cash_wallet".to_string(),
            currency: "INR".to_string(),
            opening_balance_minor: 450000, // ₹4,500.00
            color: "#f59e0b".to_string(),
            icon: "wallet".to_string(),
            notes: Some("Physical cash on hand (Demo)".to_string()),
        },
        true,
    )?;

    let card = create_account(
        conn,
        CreateAccountInput {
            name: "ICICI Millennia Card".to_string(),
            account_type: "credit_card".to_string(),
            currency: "INR".to_string(),
            opening_balance_minor: 0,
            color: "#8b5cf6".to_string(),
            icon: "credit-card".to_string(),
            notes: Some("Credit card spending tracker (Demo)".to_string()),
        },
        true,
    )?;

    // Historical & current month income
    let demo_txs = vec![
        ("income", &hdfc.id, "cat-inc-salary", 8500000, format!("{ym_prev2}-01"), "Monthly Salary", "bank_transfer", vec!["salary"]),
        ("income", &hdfc.id, "cat-inc-salary", 8500000, format!("{ym_prev1}-01"), "Monthly Salary", "bank_transfer", vec!["salary"]),
        ("income", &hdfc.id, "cat-inc-freelancing", 1800000, format!("{ym_prev1}-16"), "UI Design Sprint", "upi", vec!["freelance"]),
        ("income", &hdfc.id, "cat-inc-salary", 8500000, format!("{ym_cur}-01"), "Monthly Salary", "bank_transfer", vec!["salary"]),
        ("income", &hdfc.id, "cat-inc-investments", 420000, format!("{ym_cur}-02"), "Mutual Fund Dividend", "bank_transfer", vec!["dividend"]),

        ("expense", &hdfc.id, "cat-exp-housing", 1850000, format!("{ym_prev2}-03"), "Apartment Rent", "net_banking", vec!["rent"]),
        ("expense", &upi.id, "cat-exp-food", 640000, format!("{ym_prev2}-14"), "Groceries & Produce", "upi", vec!["groceries"]),
        ("expense", &hdfc.id, "cat-exp-housing", 1850000, format!("{ym_prev1}-03"), "Apartment Rent", "net_banking", vec!["rent"]),
        ("expense", &upi.id, "cat-exp-food", 520000, format!("{ym_prev1}-10"), "Supermarket & Dining", "upi", vec!["food"]),
        ("expense", &card.id, "cat-exp-shopping", 890000, format!("{ym_prev1}-21"), "Running Shoes & Apparel", "credit_card", vec!["shopping"]),

        ("expense", &hdfc.id, "cat-exp-housing", 1850000, format!("{ym_cur}-02"), "Apartment Rent", "net_banking", vec!["rent"]),
        ("expense", &upi.id, "cat-exp-food", 285000, format!("{ym_cur}-02"), "Fresh Basket Groceries", "upi", vec!["groceries", "essential"]),
        ("expense", &upi.id, "cat-exp-transport", 145000, format!("{ym_cur}-01"), "Metro Pass & Fuel", "upi", vec!["commute"]),
        ("expense", &card.id, "cat-exp-utilities", 234000, format!("{ym_cur}-01"), "Electricity & Fiber Net", "credit_card", vec!["bills"]),
        ("expense", &cash.id, "cat-exp-healthcare", 125000, format!("{ym_cur}-02"), "Pharmacy & Checkup", "cash", vec!["health"]),
        ("expense", &upi.id, "cat-exp-entertainment", 160000, format!("{ym_cur}-03"), "Weekend Cinema & Dinner", "upi", vec!["leisure"]),
    ];

    for (tx_type, acc_id, cat_id, amount, dt, desc, pm, tags) in demo_txs {
        let clamped_date = if dt > today.format("%Y-%m-%d").to_string() {
            today.format("%Y-%m-%d").to_string()
        } else {
            dt
        };
        create_transaction(
            conn,
            app_dir,
            CreateTransactionInput {
                tx_type: tx_type.to_string(),
                account_id: acc_id.clone(),
                category_id: Some(cat_id.to_string()),
                amount_minor: amount,
                tx_date: clamped_date,
                description: desc.to_string(),
                notes: Some("Demo sample entry".to_string()),
                payment_method: Some(pm.to_string()),
                tags: tags.into_iter().map(String::from).collect(),
                is_recurring: false,
                recurrence_rule: None,
                attachment_path: None,
            },
            Some("manual"),
            None,
            true,
        )?;
    }

    // Demo transfer
    create_transfer(
        conn,
        CreateTransferInput {
            from_account_id: hdfc.id.clone(),
            to_account_id: upi.id.clone(),
            amount_minor: 1000000,
            tx_date: format!("{ym_cur}-01"),
            description: "Monthly UPI Wallet Top-Up".to_string(),
            notes: Some("Demo transfer".to_string()),
        },
        true,
    )?;

    // Budgets for current month
    let month_start = format!("{ym_cur}-01");
    let month_end = format!("{ym_cur}-28");
    create_budget(
        conn,
        CreateBudgetInput {
            name: "Food & Dining".to_string(),
            category_id: Some("cat-exp-food".to_string()),
            period_type: "monthly".to_string(),
            start_date: month_start.clone(),
            end_date: month_end.clone(),
            allocated_minor: 800000,
        },
        true,
    )?;
    create_budget(
        conn,
        CreateBudgetInput {
            name: "Transport & Commute".to_string(),
            category_id: Some("cat-exp-transport".to_string()),
            period_type: "monthly".to_string(),
            start_date: month_start.clone(),
            end_date: month_end.clone(),
            allocated_minor: 400000,
        },
        true,
    )?;
    create_budget(
        conn,
        CreateBudgetInput {
            name: "Overall Monthly Spend".to_string(),
            category_id: None,
            period_type: "monthly".to_string(),
            start_date: month_start,
            end_date: month_end,
            allocated_minor: 4500000,
        },
        true,
    )?;

    // Savings Goals
    let laptop_goal = create_savings_goal(
        conn,
        CreateGoalInput {
            name: "Workstation Laptop".to_string(),
            goal_type: "laptop".to_string(),
            target_minor: 12000000,
            target_date: Some(
                today
                    .checked_add_months(chrono::Months::new(5))
                    .unwrap_or(today)
                    .format("%Y-%m-%d")
                    .to_string(),
            ),
            associated_account_id: Some(hdfc.id.clone()),
            color: "#10b981".to_string(),
            icon: "laptop".to_string(),
        },
        true,
    )?;
    contribute_or_withdraw_goal(
        conn,
        GoalContributionInput {
            goal_id: laptop_goal.id,
            account_id: Some(hdfc.id.clone()),
            destination_account_id: None,
            kind: "contribute".to_string(),
            amount_minor: 4500000,
            contribution_date: today.format("%Y-%m-%d").to_string(),
            note: Some("Initial earmarked savings".to_string()),
        },
        true,
    )?;

    let emer_goal = create_savings_goal(
        conn,
        CreateGoalInput {
            name: "6-Month Emergency Fund".to_string(),
            goal_type: "emergency_fund".to_string(),
            target_minor: 30000000,
            target_date: None,
            associated_account_id: Some(hdfc.id.clone()),
            color: "#38bdf8".to_string(),
            icon: "shield-check".to_string(),
        },
        true,
    )?;
    contribute_or_withdraw_goal(
        conn,
        GoalContributionInput {
            goal_id: emer_goal.id,
            account_id: Some(hdfc.id.clone()),
            destination_account_id: None,
            kind: "contribute".to_string(),
            amount_minor: 14000000,
            contribution_date: today.format("%Y-%m-%d").to_string(),
            note: Some("Emergency reserve baseline".to_string()),
        },
        true,
    )?;

    // Subscriptions
    let in_3_days = today
        .checked_add_days(chrono::Days::new(3))
        .unwrap_or(today)
        .format("%Y-%m-%d")
        .to_string();
    let in_12_days = today
        .checked_add_days(chrono::Days::new(12))
        .unwrap_or(today)
        .format("%Y-%m-%d")
        .to_string();
    create_subscription(
        conn,
        CreateSubscriptionInput {
            name: "Fiber Broadband 300 Mbps".to_string(),
            provider: "Airtel Xstream".to_string(),
            amount_minor: 117900,
            billing_frequency: "monthly".to_string(),
            next_payment_date: in_3_days.clone(),
            category_id: Some("cat-exp-subscriptions".to_string()),
            account_id: hdfc.id.clone(),
            status: "active".to_string(),
            notes: Some("Home internet plan (Demo)".to_string()),
        },
        true,
    )?;
    create_subscription(
        conn,
        CreateSubscriptionInput {
            name: "Cloud Suite & Drive".to_string(),
            provider: "Google One".to_string(),
            amount_minor: 210000,
            billing_frequency: "yearly".to_string(),
            next_payment_date: in_12_days.clone(),
            category_id: Some("cat-exp-subscriptions".to_string()),
            account_id: card.id.clone(),
            status: "active".to_string(),
            notes: Some("2 TB cloud backup (Demo)".to_string()),
        },
        true,
    )?;
    create_subscription(
        conn,
        CreateSubscriptionInput {
            name: "Music Family Plan".to_string(),
            provider: "Spotify".to_string(),
            amount_minor: 17900,
            billing_frequency: "monthly".to_string(),
            next_payment_date: in_12_days,
            category_id: Some("cat-exp-entertainment".to_string()),
            account_id: upi.id.clone(),
            status: "active".to_string(),
            notes: None,
        },
        true,
    )?;

    // Bills
    create_bill(
        conn,
        CreateBillInput {
            name: "BESCOM Electricity Bill".to_string(),
            bill_type: "electricity".to_string(),
            amount_minor: 185000,
            due_date: in_3_days,
            recurrence: "monthly".to_string(),
            account_id: Some(hdfc.id.clone()),
            category_id: Some("cat-exp-utilities".to_string()),
            notes: Some("Monthly utility bill (Demo)".to_string()),
        },
        true,
    )?;
    create_bill(
        conn,
        CreateBillInput {
            name: "Mobile Postpaid Family".to_string(),
            bill_type: "mobile".to_string(),
            amount_minor: 94900,
            due_date: today
                .checked_add_days(chrono::Days::new(8))
                .unwrap_or(today)
                .format("%Y-%m-%d")
                .to_string(),
            recurrence: "monthly".to_string(),
            account_id: Some(upi.id.clone()),
            category_id: Some("cat-exp-utilities".to_string()),
            notes: None,
        },
        true,
    )?;

    // Debts
    create_debt(
        conn,
        CreateDebtInput {
            name: "Postgrad Education Loan".to_string(),
            debt_type: "education_loan".to_string(),
            counterparty: "SBI Education Finance".to_string(),
            original_minor: 45000000,
            interest_rate_bps: Some(850), // 8.50%
            start_date: format!("{ym_prev2}-01"),
            due_date: Some(
                today
                    .checked_add_months(chrono::Months::new(36))
                    .unwrap_or(today)
                    .format("%Y-%m-%d")
                    .to_string(),
            ),
            notes: Some("Demo education loan tracking".to_string()),
        },
        true,
    )?;
    create_debt(
        conn,
        CreateDebtInput {
            name: "Shared Trip Advance".to_string(),
            debt_type: "lent".to_string(),
            counterparty: "Rohan Sharma".to_string(),
            original_minor: 1200000,
            interest_rate_bps: None,
            start_date: format!("{ym_prev1}-12"),
            due_date: Some(
                today
                    .checked_add_days(chrono::Days::new(15))
                    .unwrap_or(today)
                    .format("%Y-%m-%d")
                    .to_string(),
            ),
            notes: Some("Flight booking split (Demo)".to_string()),
        },
        true,
    )?;

    let now = now_iso();
    conn.execute(
        "INSERT INTO application_settings (key, value, updated_at) VALUES ('demoModeActive', 'true', ?1)
         ON CONFLICT(key) DO UPDATE SET value = 'true', updated_at = excluded.updated_at",
        [now],
    )?;

    Ok(())
}

pub fn clear_demo_data(conn: &mut Connection) -> AppResult<()> {
    let now = now_iso();
    let tx = conn.transaction()?;

    // Reverse any demo transactions that affected non-demo accounts so real accounts stay exact
    {
        let mut stmt = tx.prepare(
            "SELECT t.account_id, t.tx_type, t.amount_minor
             FROM transactions t
             JOIN accounts a ON a.id = t.account_id
             WHERE t.is_demo = 1 AND a.is_demo = 0",
        )?;
        let adjustments: Vec<(String, String, i64)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        drop(stmt);

        for (acc_id, tx_type, amt) in adjustments {
            let delta = match tx_type.as_str() {
                "income" | "transfer_in" => -amt,
                "expense" | "transfer_out" => amt,
                _ => 0,
            };
            if delta != 0 {
                tx.execute(
                    "UPDATE accounts SET current_balance_minor = current_balance_minor + ?1, updated_at = ?2 WHERE id = ?3",
                    params![delta, now, acc_id],
                )?;
            }
        }
    }

    tx.execute("DELETE FROM debt_payments WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM debts WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM bill_payments WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM bills WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM subscriptions WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM savings_contributions WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM savings_goals WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM budgets WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM transactions WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM transfers WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM accounts WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM categories WHERE is_demo = 1", [])?;
    tx.execute("DELETE FROM notifications", [])?;
    tx.execute(
        "INSERT INTO application_settings (key, value, updated_at) VALUES ('demoModeActive', 'false', ?1)
         ON CONFLICT(key) DO UPDATE SET value = 'false', updated_at = excluded.updated_at",
        [&now],
    )?;
    tx.commit()?;
    Ok(())
}
