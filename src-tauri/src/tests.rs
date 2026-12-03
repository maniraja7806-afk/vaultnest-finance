use crate::db::DbState;
use crate::models::*;
use crate::services::{accounts, analytics, data_io, planning, transactions};

fn setup() -> DbState {
    DbState::open_in_memory().expect("in-memory DB should initialize")
}

#[test]
fn test_income_expense_transfer_and_balance_integrity() {
    let db = setup();
    let mut conn = db.conn.lock().unwrap();

    let bank = accounts::create_account(
        &conn,
        CreateAccountInput {
            name: "Main Bank".into(),
            account_type: "bank".into(),
            currency: "INR".into(),
            opening_balance_minor: 100000, // ₹1,000.00
            color: "#10b981".into(),
            icon: "landmark".into(),
            notes: None,
        },
        false,
    )
    .unwrap();

    let wallet = accounts::create_account(
        &conn,
        CreateAccountInput {
            name: "Cash".into(),
            account_type: "cash_wallet".into(),
            currency: "INR".into(),
            opening_balance_minor: 20000, // ₹200.00
            color: "#f59e0b".into(),
            icon: "wallet".into(),
            notes: None,
        },
        false,
    )
    .unwrap();

    // Income +50000 -> Bank = 150000
    let inc = transactions::create_transaction(
        &mut conn,
        &db.app_dir,
        CreateTransactionInput {
            tx_type: "income".into(),
            account_id: bank.id.clone(),
            category_id: Some("cat-inc-salary".into()),
            amount_minor: 50000,
            tx_date: "2026-12-01".into(),
            description: "Bonus".into(),
            notes: None,
            payment_method: Some("bank_transfer".into()),
            tags: vec![],
            is_recurring: false,
            recurrence_rule: None,
            attachment_path: None,
        },
        None,
        None,
        false,
    )
    .unwrap();
    assert_eq!(accounts::get_account(&conn, &bank.id).unwrap().current_balance_minor, 150000);

    // Expense -15000 -> Bank = 135000
    let exp = transactions::create_transaction(
        &mut conn,
        &db.app_dir,
        CreateTransactionInput {
            tx_type: "expense".into(),
            account_id: bank.id.clone(),
            category_id: Some("cat-exp-food".into()),
            amount_minor: 15000,
            tx_date: "2026-12-02".into(),
            description: "Dinner".into(),
            notes: None,
            payment_method: Some("upi".into()),
            tags: vec!["food".into()],
            is_recurring: false,
            recurrence_rule: None,
            attachment_path: None,
        },
        None,
        None,
        false,
    )
    .unwrap();
    assert_eq!(accounts::get_account(&conn, &bank.id).unwrap().current_balance_minor, 135000);

    // Transfer 30000 Bank -> Cash => Bank = 105000, Cash = 50000
    let tr = accounts::create_transfer(
        &mut conn,
        CreateTransferInput {
            from_account_id: bank.id.clone(),
            to_account_id: wallet.id.clone(),
            amount_minor: 30000,
            tx_date: "2026-12-02".into(),
            description: "ATM withdrawal".into(),
            notes: None,
        },
        false,
    )
    .unwrap();
    assert_eq!(accounts::get_account(&conn, &bank.id).unwrap().current_balance_minor, 105000);
    assert_eq!(accounts::get_account(&conn, &wallet.id).unwrap().current_balance_minor, 50000);

    // Dashboard totals MUST exclude transfer from income & expense
    let dash = analytics::get_dashboard_summary(&conn, "2026-12-01", "2026-12-31").unwrap();
    assert_eq!(dash.total_income_minor, 50000);
    assert_eq!(dash.total_expenses_minor, 15000);
    assert_eq!(dash.savings_amount_minor, 35000);
    assert_eq!(dash.total_balance_minor, 155000);

    // Edit expense from 15000 on Bank to 10000 on Cash -> Bank gets +15000 (=120000), Cash gets -10000 (=40000)
    transactions::update_transaction(
        &mut conn,
        UpdateTransactionInput {
            id: exp.id.clone(),
            tx_type: "expense".into(),
            account_id: wallet.id.clone(),
            category_id: Some("cat-exp-food".into()),
            amount_minor: 10000,
            tx_date: "2026-12-02".into(),
            description: "Dinner cash".into(),
            notes: None,
            payment_method: Some("cash".into()),
            tags: vec![],
            is_recurring: false,
            recurrence_rule: None,
        },
    )
    .unwrap();
    assert_eq!(accounts::get_account(&conn, &bank.id).unwrap().current_balance_minor, 120000);
    assert_eq!(accounts::get_account(&conn, &wallet.id).unwrap().current_balance_minor, 40000);

    // Delete income & transfer -> restores exact balances
    transactions::delete_transaction(&mut conn, &inc.id).unwrap();
    accounts::delete_transfer(&mut conn, &tr.id).unwrap();
    assert_eq!(accounts::get_account(&conn, &bank.id).unwrap().current_balance_minor, 100000);
    assert_eq!(accounts::get_account(&conn, &wallet.id).unwrap().current_balance_minor, 10000);
}

#[test]
fn test_archived_account_retains_history_and_blocks_new_entries() {
    let db = setup();
    let mut conn = db.conn.lock().unwrap();

    let acc = accounts::create_account(
        &conn,
        CreateAccountInput {
            name: "Old Bank".into(),
            account_type: "bank".into(),
            currency: "INR".into(),
            opening_balance_minor: 50000,
            color: "#64748b".into(),
            icon: "landmark".into(),
            notes: None,
        },
        false,
    )
    .unwrap();

    transactions::create_transaction(
        &mut conn,
        &db.app_dir,
        CreateTransactionInput {
            tx_type: "expense".into(),
            account_id: acc.id.clone(),
            category_id: Some("cat-exp-other".into()),
            amount_minor: 5000,
            tx_date: "2026-12-01".into(),
            description: "Legacy fee".into(),
            notes: None,
            payment_method: None,
            tags: vec![],
            is_recurring: false,
            recurrence_rule: None,
            attachment_path: None,
        },
        None,
        None,
        false,
    )
    .unwrap();

    accounts::set_account_archived(&conn, &acc.id, true).unwrap();

    let history = transactions::list_transactions(
        &conn,
        TransactionFilter {
            search: None,
            tx_type: None,
            category_id: None,
            account_id: Some(acc.id.clone()),
            min_amount_minor: None,
            max_amount_minor: None,
            start_date: None,
            end_date: None,
            payment_method: None,
            tag: None,
            sort_by: None,
            limit: None,
            offset: None,
        },
    )
    .unwrap();
    assert_eq!(history.len(), 1);

    let err = transactions::create_transaction(
        &mut conn,
        &db.app_dir,
        CreateTransactionInput {
            tx_type: "expense".into(),
            account_id: acc.id,
            category_id: None,
            amount_minor: 1000,
            tx_date: "2026-12-02".into(),
            description: "Should fail".into(),
            notes: None,
            payment_method: None,
            tags: vec![],
            is_recurring: false,
            recurrence_rule: None,
            attachment_path: None,
        },
        None,
        None,
        false,
    );
    assert!(err.is_err());
}

#[test]
fn test_budgets_exclude_transfers_and_emit_thresholds() {
    let db = setup();
    let mut conn = db.conn.lock().unwrap();

    let bank = accounts::create_account(
        &conn,
        CreateAccountInput {
            name: "Bank".into(),
            account_type: "bank".into(),
            currency: "INR".into(),
            opening_balance_minor: 200000,
            color: "#10b981".into(),
            icon: "landmark".into(),
            notes: None,
        },
        false,
    )
    .unwrap();
    let wallet = accounts::create_account(
        &conn,
        CreateAccountInput {
            name: "Wallet".into(),
            account_type: "cash_wallet".into(),
            currency: "INR".into(),
            opening_balance_minor: 0,
            color: "#38bdf8".into(),
            icon: "wallet".into(),
            notes: None,
        },
        false,
    )
    .unwrap();

    let budget = planning::create_budget(
        &conn,
        CreateBudgetInput {
            name: "Monthly Overall".into(),
            category_id: None,
            period_type: "monthly".into(),
            start_date: "2026-12-01".into(),
            end_date: "2026-12-31".into(),
            allocated_minor: 100000,
        },
        false,
    )
    .unwrap();

    // Transfer 80000 must NOT count toward budget spent
    accounts::create_transfer(
        &mut conn,
        CreateTransferInput {
            from_account_id: bank.id.clone(),
            to_account_id: wallet.id.clone(),
            amount_minor: 80000,
            tx_date: "2026-12-02".into(),
            description: "Wallet load".into(),
            notes: None,
        },
        false,
    )
    .unwrap();

    // Expense 75000 -> 75% consumed -> triggers 70% alert
    transactions::create_transaction(
        &mut conn,
        &db.app_dir,
        CreateTransactionInput {
            tx_type: "expense".into(),
            account_id: bank.id,
            category_id: Some("cat-exp-shopping".into()),
            amount_minor: 75000,
            tx_date: "2026-12-03".into(),
            description: "Appliance".into(),
            notes: None,
            payment_method: None,
            tags: vec![],
            is_recurring: false,
            recurrence_rule: None,
            attachment_path: None,
        },
        None,
        None,
        false,
    )
    .unwrap();

    let updated_budget = planning::list_budgets(&conn)
        .unwrap()
        .into_iter()
        .find(|b| b.id == budget.id)
        .unwrap();
    assert_eq!(updated_budget.spent_minor, 75000);
    assert_eq!(updated_budget.remaining_minor, 25000);
    assert!(updated_budget.alert_70_sent);
    assert!(!updated_budget.alert_90_sent);

    let notifs = analytics::list_notifications(&conn).unwrap();
    assert_eq!(notifs.len(), 1);
    assert_eq!(notifs[0].kind, "budget_threshold");
}

#[test]
fn test_savings_goals_bills_debts_and_recurring() {
    let db = setup();
    let mut conn = db.conn.lock().unwrap();

    let checking = accounts::create_account(
        &conn,
        CreateAccountInput {
            name: "Checking".into(),
            account_type: "current".into(),
            currency: "INR".into(),
            opening_balance_minor: 100000,
            color: "#10b981".into(),
            icon: "landmark".into(),
            notes: None,
        },
        false,
    )
    .unwrap();
    let savings = accounts::create_account(
        &conn,
        CreateAccountInput {
            name: "Goal Vault".into(),
            account_type: "savings".into(),
            currency: "INR".into(),
            opening_balance_minor: 0,
            color: "#38bdf8".into(),
            icon: "piggy-bank".into(),
            notes: None,
        },
        false,
    )
    .unwrap();

    let goal = planning::create_savings_goal(
        &conn,
        CreateGoalInput {
            name: "Laptop".into(),
            goal_type: "laptop".into(),
            target_minor: 50000,
            target_date: Some("2027-03-01".into()),
            associated_account_id: Some(savings.id.clone()),
            color: "#10b981".into(),
            icon: "laptop".into(),
        },
        false,
    )
    .unwrap();

    let goal = planning::contribute_or_withdraw_goal(
        &mut conn,
        GoalContributionInput {
            goal_id: goal.id,
            account_id: Some(checking.id.clone()),
            destination_account_id: Some(savings.id.clone()),
            kind: "contribute".into(),
            amount_minor: 50000,
            contribution_date: "2026-12-03".into(),
            note: Some("Full save".into()),
        },
        false,
    )
    .unwrap();
    assert_eq!(goal.status, "completed");
    assert_eq!(accounts::get_account(&conn, &checking.id).unwrap().current_balance_minor, 50000);
    assert_eq!(accounts::get_account(&conn, &savings.id).unwrap().current_balance_minor, 50000);

    // Goal contribution transfer did NOT inflate expenses
    let dash = analytics::get_dashboard_summary(&conn, "2026-12-01", "2026-12-31").unwrap();
    assert_eq!(dash.total_expenses_minor, 0);

    // Bill payment deducts account and advances recurring due_date
    let bill = planning::create_bill(
        &conn,
        CreateBillInput {
            name: "Internet".into(),
            bill_type: "internet".into(),
            amount_minor: 10000,
            due_date: "2026-12-05".into(),
            recurrence: "monthly".into(),
            account_id: Some(checking.id.clone()),
            category_id: Some("cat-exp-utilities".into()),
            notes: None,
        },
        false,
    )
    .unwrap();
    let paid_bill = planning::pay_bill(
        &mut conn,
        &db.app_dir,
        PayBillInput {
            bill_id: bill.id,
            account_id: checking.id.clone(),
            amount_minor: 10000,
            paid_date: "2026-12-03".into(),
            note: None,
        },
    )
    .unwrap();
    assert_eq!(paid_bill.due_date, "2027-01-05");
    assert_eq!(accounts::get_account(&conn, &checking.id).unwrap().current_balance_minor, 40000);

    // Debt repayment updates debt remaining and reflects in account
    let debt = planning::create_debt(
        &conn,
        CreateDebtInput {
            name: "Friend Loan".into(),
            debt_type: "borrowed".into(),
            counterparty: "Alex".into(),
            original_minor: 15000,
            interest_rate_bps: None,
            start_date: "2026-11-01".into(),
            due_date: None,
            notes: None,
        },
        false,
    )
    .unwrap();
    let settled = planning::record_debt_payment(
        &mut conn,
        &db.app_dir,
        RecordDebtPaymentInput {
            debt_id: debt.id,
            account_id: Some(checking.id.clone()),
            amount_minor: 15000,
            payment_date: "2026-12-03".into(),
            note: Some("Settled".into()),
            reflect_in_account: true,
        },
    )
    .unwrap();
    assert_eq!(settled.remaining_minor, 0);
    assert_eq!(settled.status, "settled");
    assert_eq!(accounts::get_account(&conn, &checking.id).unwrap().current_balance_minor, 25000);

    // Recurring transaction processing
    transactions::create_transaction(
        &mut conn,
        &db.app_dir,
        CreateTransactionInput {
            tx_type: "expense".into(),
            account_id: checking.id.clone(),
            category_id: Some("cat-exp-subscriptions".into()),
            amount_minor: 5000,
            tx_date: "2026-11-01".into(),
            description: "Cloud Host".into(),
            notes: None,
            payment_method: None,
            tags: vec![],
            is_recurring: true,
            recurrence_rule: Some("monthly".into()),
            attachment_path: None,
        },
        None,
        None,
        false,
    )
    .unwrap();
    let generated = transactions::process_due_recurring_transactions(&mut conn, "2026-12-03", &db.app_dir).unwrap();
    assert_eq!(generated, 1);
    assert_eq!(accounts::get_account(&conn, &checking.id).unwrap().current_balance_minor, 15000);
}

#[test]
fn test_csv_import_json_backup_restore_and_pin() {
    let db = setup();
    let mut conn = db.conn.lock().unwrap();

    let acc = accounts::create_account(
        &conn,
        CreateAccountInput {
            name: "Primary".into(),
            account_type: "bank".into(),
            currency: "INR".into(),
            opening_balance_minor: 100000,
            color: "#10b981".into(),
            icon: "landmark".into(),
            notes: None,
        },
        false,
    )
    .unwrap();

    let rows = vec![CsvImportRow {
        tx_date: "2026-12-01".into(),
        tx_type: "expense".into(),
        description: "Coffee".into(),
        amount_minor: 25000,
        account_id: acc.id.clone(),
        category_id: Some("cat-exp-food".into()),
        payment_method: Some("upi".into()),
        notes: None,
    }];

    let preview = data_io::preview_csv_import(&conn, &rows).unwrap();
    assert_eq!(preview.len(), 1);
    assert!(!preview[0].is_duplicate);
    assert!(preview[0].validation_error.is_none());

    let res1 = data_io::commit_csv_import(&mut conn, &db.app_dir, rows.clone(), true).unwrap();
    assert_eq!(res1.imported_count, 1);

    // Re-importing same row skips duplicate
    let res2 = data_io::commit_csv_import(&mut conn, &db.app_dir, rows, true).unwrap();
    assert_eq!(res2.imported_count, 0);
    assert_eq!(res2.skipped_duplicates, 1);

    // Backup -> wipe -> restore
    let backup_json = data_io::build_json_backup(&conn).unwrap();
    conn.execute("DELETE FROM transactions", []).unwrap();
    conn.execute("DELETE FROM accounts", []).unwrap();
    assert_eq!(accounts::list_accounts(&conn, true).unwrap().len(), 0);

    data_io::restore_json_backup(&mut conn, &backup_json).unwrap();
    let restored_acc = accounts::get_account(&conn, &acc.id).unwrap();
    assert_eq!(restored_acc.current_balance_minor, 75000);

    // PIN security
    analytics::set_user_pin(&conn, Some("2468")).unwrap();
    assert!(analytics::verify_user_pin(&conn, "2468").unwrap());
    assert!(!analytics::verify_user_pin(&conn, "9999").unwrap());
}
