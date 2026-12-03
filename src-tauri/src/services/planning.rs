use chrono::NaiveDate;
use rusqlite::{params, Connection};
use std::path::Path;
use uuid::Uuid;

use crate::db::now_iso;
use crate::error::{AppError, AppResult};
use crate::models::{
    Bill, BillPayment, Budget, CreateBillInput, CreateBudgetInput, CreateDebtInput, CreateGoalInput,
    CreateSubscriptionInput, CreateTransactionInput, CreateTransferInput, Debt, DebtPayment,
    GoalContributionInput, PayBillInput, RecordDebtPaymentInput, SavingsContribution, SavingsGoal,
    Subscription,
};
use crate::services::accounts::create_transfer;
use crate::services::transactions::{compute_next_recurrence, create_transaction};

pub fn list_budgets(conn: &Connection) -> AppResult<Vec<Budget>> {
    let mut stmt = conn.prepare(
        "SELECT b.id, b.name, b.category_id, c.name, c.color, b.period_type, b.start_date, b.end_date,
                b.allocated_minor, b.alert_70_sent, b.alert_90_sent, b.alert_100_sent,
                b.is_active, b.is_demo, b.created_at, b.updated_at
         FROM budgets b
         LEFT JOIN categories c ON c.id = b.category_id
         ORDER BY b.is_active DESC, b.start_date DESC, b.created_at DESC",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, Option<String>>(2)?,
                r.get::<_, Option<String>>(3)?,
                r.get::<_, Option<String>>(4)?,
                r.get::<_, String>(5)?,
                r.get::<_, String>(6)?,
                r.get::<_, String>(7)?,
                r.get::<_, i64>(8)?,
                r.get::<_, i64>(9)? != 0,
                r.get::<_, i64>(10)? != 0,
                r.get::<_, i64>(11)? != 0,
                r.get::<_, i64>(12)? != 0,
                r.get::<_, i64>(13)? != 0,
                r.get::<_, String>(14)?,
                r.get::<_, String>(15)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(stmt);

    let mut budgets = Vec::with_capacity(rows.len());
    for (
        id,
        name,
        category_id,
        category_name,
        category_color,
        period_type,
        start_date,
        end_date,
        allocated_minor,
        alert_70_sent,
        alert_90_sent,
        alert_100_sent,
        is_active,
        is_demo,
        created_at,
        updated_at,
    ) in rows
    {
        // Financial Accuracy Rule: strictly sum tx_type = 'expense'; never count transfers.
        let spent_minor: i64 = match &category_id {
            Some(cid) => conn.query_row(
                "SELECT COALESCE(SUM(amount_minor), 0) FROM transactions
                 WHERE tx_type = 'expense' AND category_id = ?1 AND tx_date >= ?2 AND tx_date <= ?3",
                params![cid, start_date, end_date],
                |r| r.get(0),
            )?,
            None => conn.query_row(
                "SELECT COALESCE(SUM(amount_minor), 0) FROM transactions
                 WHERE tx_type = 'expense' AND tx_date >= ?1 AND tx_date <= ?2",
                params![start_date, end_date],
                |r| r.get(0),
            )?,
        };
        let remaining_minor = allocated_minor - spent_minor;
        let percent_consumed = if allocated_minor > 0 {
            ((spent_minor as f64) / (allocated_minor as f64) * 100.0 * 10.0).round() / 10.0
        } else {
            0.0
        };
        budgets.push(Budget {
            id,
            name,
            category_id,
            category_name,
            category_color,
            period_type,
            start_date,
            end_date,
            allocated_minor,
            spent_minor,
            remaining_minor,
            percent_consumed,
            alert_70_sent,
            alert_90_sent,
            alert_100_sent,
            is_active,
            is_demo,
            created_at,
            updated_at,
        });
    }
    Ok(budgets)
}

pub fn create_budget(conn: &Connection, input: CreateBudgetInput, is_demo: bool) -> AppResult<Budget> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Budget name is required.".to_string()));
    }
    if input.allocated_minor <= 0 {
        return Err(AppError::Validation("Budget amount must be greater than zero.".to_string()));
    }
    if input.end_date < input.start_date {
        return Err(AppError::Validation("Budget end date must be on or after start date.".to_string()));
    }
    let id = Uuid::new_v4().to_string();
    let now = now_iso();
    conn.execute(
        "INSERT INTO budgets (
            id, name, category_id, period_type, start_date, end_date, allocated_minor,
            alert_70_sent, alert_90_sent, alert_100_sent, is_active, is_demo, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, 0, 0, 1, ?8, ?9, ?9)",
        params![
            id,
            name,
            input.category_id,
            input.period_type,
            input.start_date,
            input.end_date,
            input.allocated_minor,
            if is_demo { 1 } else { 0 },
            now
        ],
    )?;
    evaluate_budget_alerts(conn)?;
    list_budgets(conn)?
        .into_iter()
        .find(|b| b.id == id)
        .ok_or_else(|| AppError::NotFound("Created budget not found".to_string()))
}

pub fn update_budget(conn: &Connection, id: &str, input: CreateBudgetInput) -> AppResult<Budget> {
    if input.allocated_minor <= 0 {
        return Err(AppError::Validation("Budget amount must be greater than zero.".to_string()));
    }
    let now = now_iso();
    let updated = conn.execute(
        "UPDATE budgets SET name = ?1, category_id = ?2, period_type = ?3, start_date = ?4, end_date = ?5,
                allocated_minor = ?6, alert_70_sent = 0, alert_90_sent = 0, alert_100_sent = 0, updated_at = ?7
         WHERE id = ?8",
        params![
            input.name.trim(),
            input.category_id,
            input.period_type,
            input.start_date,
            input.end_date,
            input.allocated_minor,
            now,
            id
        ],
    )?;
    if updated == 0 {
        return Err(AppError::NotFound(format!("Budget '{id}' not found")));
    }
    evaluate_budget_alerts(conn)?;
    list_budgets(conn)?
        .into_iter()
        .find(|b| b.id == id)
        .ok_or_else(|| AppError::NotFound("Updated budget not found".to_string()))
}

pub fn delete_budget(conn: &Connection, id: &str) -> AppResult<()> {
    conn.execute("DELETE FROM budgets WHERE id = ?1", [id])?;
    Ok(())
}

pub fn evaluate_budget_alerts(conn: &Connection) -> AppResult<()> {
    let notify_enabled: String = conn
        .query_row(
            "SELECT value FROM application_settings WHERE key = 'notifyBudgets'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "true".to_string());
    if notify_enabled != "true" {
        return Ok(());
    }

    let budgets = list_budgets(conn)?;
    let now = now_iso();
    for b in budgets.into_iter().filter(|b| b.is_active) {
        if b.percent_consumed >= 100.0 && !b.alert_100_sent {
            conn.execute("UPDATE budgets SET alert_100_sent = 1, alert_90_sent = 1, alert_70_sent = 1 WHERE id = ?1", [&b.id])?;
            insert_notification_dedupe(
                conn,
                "budget_threshold",
                &format!("Budget Exceeded: {}", b.name),
                &format!("You have reached {:.0}% of your '{}' budget.", b.percent_consumed, b.name),
                "critical",
                Some("budget"),
                Some(&b.id),
                &format!("budget-100-{}-{}", b.id, b.start_date),
                &now,
            )?;
        } else if b.percent_consumed >= 90.0 && !b.alert_90_sent {
            conn.execute("UPDATE budgets SET alert_90_sent = 1, alert_70_sent = 1 WHERE id = ?1", [&b.id])?;
            insert_notification_dedupe(
                conn,
                "budget_threshold",
                &format!("Budget Warning (90%): {}", b.name),
                &format!("'{}' is at {:.0}% utilization.", b.name, b.percent_consumed),
                "warning",
                Some("budget"),
                Some(&b.id),
                &format!("budget-90-{}-{}", b.id, b.start_date),
                &now,
            )?;
        } else if b.percent_consumed >= 70.0 && !b.alert_70_sent {
            conn.execute("UPDATE budgets SET alert_70_sent = 1 WHERE id = ?1", [&b.id])?;
            insert_notification_dedupe(
                conn,
                "budget_threshold",
                &format!("Budget Threshold (70%): {}", b.name),
                &format!("'{}' has consumed {:.0}% of its allocation.", b.name, b.percent_consumed),
                "info",
                Some("budget"),
                Some(&b.id),
                &format!("budget-70-{}-{}", b.id, b.start_date),
                &now,
            )?;
        }
    }
    Ok(())
}

// ---------------- Savings Goals ----------------

pub fn list_savings_goals(conn: &Connection) -> AppResult<Vec<SavingsGoal>> {
    let mut stmt = conn.prepare(
        "SELECT g.id, g.name, g.goal_type, g.target_minor, g.current_saved_minor, g.target_date,
                g.associated_account_id, a.name, g.color, g.icon, g.status, g.is_demo, g.created_at, g.updated_at
         FROM savings_goals g
         LEFT JOIN accounts a ON a.id = g.associated_account_id
         ORDER BY g.status ASC, g.created_at DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        let target: i64 = r.get(3)?;
        let saved: i64 = r.get(4)?;
        let pct = if target > 0 {
            (((saved as f64) / (target as f64) * 100.0).min(100.0) * 10.0).round() / 10.0
        } else {
            0.0
        };
        Ok(SavingsGoal {
            id: r.get(0)?,
            name: r.get(1)?,
            goal_type: r.get(2)?,
            target_minor: target,
            current_saved_minor: saved,
            target_date: r.get(5)?,
            associated_account_id: r.get(6)?,
            associated_account_name: r.get(7)?,
            color: r.get(8)?,
            icon: r.get(9)?,
            status: r.get(10)?,
            percent_complete: pct,
            is_demo: r.get::<_, i64>(11)? != 0,
            created_at: r.get(12)?,
            updated_at: r.get(13)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn create_savings_goal(conn: &Connection, input: CreateGoalInput, is_demo: bool) -> AppResult<SavingsGoal> {
    if input.name.trim().is_empty() {
        return Err(AppError::Validation("Goal name is required.".to_string()));
    }
    if input.target_minor <= 0 {
        return Err(AppError::Validation("Target amount must be greater than zero.".to_string()));
    }
    let id = Uuid::new_v4().to_string();
    let now = now_iso();
    conn.execute(
        "INSERT INTO savings_goals (
            id, name, goal_type, target_minor, current_saved_minor, target_date,
            associated_account_id, color, icon, status, is_demo, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6, ?7, ?8, 'active', ?9, ?10, ?10)",
        params![
            id,
            input.name.trim(),
            input.goal_type,
            input.target_minor,
            input.target_date,
            input.associated_account_id,
            input.color,
            input.icon,
            if is_demo { 1 } else { 0 },
            now
        ],
    )?;
    list_savings_goals(conn)?
        .into_iter()
        .find(|g| g.id == id)
        .ok_or_else(|| AppError::NotFound("Goal not found".to_string()))
}

pub fn contribute_or_withdraw_goal(
    conn: &mut Connection,
    input: GoalContributionInput,
    is_demo: bool,
) -> AppResult<SavingsGoal> {
    if input.amount_minor <= 0 {
        return Err(AppError::Validation("Amount must be greater than zero.".to_string()));
    }
    if input.kind != "contribute" && input.kind != "withdraw" {
        return Err(AppError::Validation("Kind must be 'contribute' or 'withdraw'.".to_string()));
    }

    let (goal_name, target_minor, current_saved, goal_demo): (String, i64, i64, bool) = conn
        .query_row(
            "SELECT name, target_minor, current_saved_minor, is_demo FROM savings_goals WHERE id = ?1",
            [&input.goal_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get::<_, i64>(3)? != 0)),
        )
        .map_err(|_| AppError::NotFound(format!("Goal '{}' not found", input.goal_id)))?;

    if input.kind == "withdraw" && input.amount_minor > current_saved {
        return Err(AppError::Validation(
            "Withdrawal amount exceeds current saved balance for this goal.".to_string(),
        ));
    }

    // Rule 5: Savings goal contributions must not double-count spending if they are transfers between user accounts.
    let mut transfer_id: Option<String> = None;
    if let (Some(src), Some(dst)) = (&input.account_id, &input.destination_account_id) {
        if !src.is_empty() && !dst.is_empty() && src != dst {
            let (from_acc, to_acc, desc) = if input.kind == "contribute" {
                (src.clone(), dst.clone(), format!("Savings goal contribution: {goal_name}"))
            } else {
                (dst.clone(), src.clone(), format!("Savings goal withdrawal: {goal_name}"))
            };
            let tr = create_transfer(
                conn,
                CreateTransferInput {
                    from_account_id: from_acc,
                    to_account_id: to_acc,
                    amount_minor: input.amount_minor,
                    tx_date: input.contribution_date.clone(),
                    description: desc,
                    notes: input.note.clone(),
                },
                is_demo || goal_demo,
            )?;
            transfer_id = Some(tr.id);
        }
    }

    let new_saved = if input.kind == "contribute" {
        current_saved + input.amount_minor
    } else {
        current_saved - input.amount_minor
    };
    let new_status = if new_saved >= target_minor { "completed" } else { "active" };
    let now = now_iso();
    let contrib_id = Uuid::new_v4().to_string();

    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO savings_contributions (
            id, goal_id, account_id, destination_account_id, kind, amount_minor,
            contribution_date, note, transfer_id, is_demo, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            contrib_id,
            input.goal_id,
            input.account_id,
            input.destination_account_id,
            input.kind,
            input.amount_minor,
            input.contribution_date,
            input.note,
            transfer_id,
            if is_demo || goal_demo { 1 } else { 0 },
            now
        ],
    )?;
    tx.execute(
        "UPDATE savings_goals SET current_saved_minor = ?1, status = ?2, updated_at = ?3 WHERE id = ?4",
        params![new_saved, new_status, now, input.goal_id],
    )?;
    tx.commit()?;

    if new_saved >= target_minor {
        let _ = insert_notification_dedupe(
            conn,
            "goal_milestone",
            &format!("Goal Reached: {goal_name}"),
            &format!("Congratulations! You reached 100% of your '{goal_name}' savings goal."),
            "success",
            Some("savings_goal"),
            Some(&input.goal_id),
            &format!("goal-complete-{}", input.goal_id),
            &now,
        );
    } else if current_saved * 2 < target_minor && new_saved * 2 >= target_minor {
        let _ = insert_notification_dedupe(
            conn,
            "goal_milestone",
            &format!("Halfway to {goal_name}"),
            &format!("You have saved over 50% toward your '{goal_name}' goal."),
            "info",
            Some("savings_goal"),
            Some(&input.goal_id),
            &format!("goal-50-{}", input.goal_id),
            &now,
        );
    }

    list_savings_goals(conn)?
        .into_iter()
        .find(|g| g.id == input.goal_id)
        .ok_or_else(|| AppError::NotFound("Goal not found".to_string()))
}

pub fn list_goal_contributions(conn: &Connection, goal_id: &str) -> AppResult<Vec<SavingsContribution>> {
    let mut stmt = conn.prepare(
        "SELECT sc.id, sc.goal_id, sc.account_id, a1.name, sc.destination_account_id, a2.name,
                sc.kind, sc.amount_minor, sc.contribution_date, sc.note, sc.transfer_id, sc.is_demo, sc.created_at
         FROM savings_contributions sc
         LEFT JOIN accounts a1 ON a1.id = sc.account_id
         LEFT JOIN accounts a2 ON a2.id = sc.destination_account_id
         WHERE sc.goal_id = ?1
         ORDER BY sc.contribution_date DESC, sc.created_at DESC",
    )?;
    let rows = stmt.query_map([goal_id], |r| {
        Ok(SavingsContribution {
            id: r.get(0)?,
            goal_id: r.get(1)?,
            account_id: r.get(2)?,
            account_name: r.get(3)?,
            destination_account_id: r.get(4)?,
            destination_account_name: r.get(5)?,
            kind: r.get(6)?,
            amount_minor: r.get(7)?,
            contribution_date: r.get(8)?,
            note: r.get(9)?,
            transfer_id: r.get(10)?,
            is_demo: r.get::<_, i64>(11)? != 0,
            created_at: r.get(12)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn delete_savings_goal(conn: &Connection, id: &str) -> AppResult<()> {
    conn.execute("DELETE FROM savings_goals WHERE id = ?1", [id])?;
    Ok(())
}

// ---------------- Subscriptions ----------------

pub fn list_subscriptions(conn: &Connection) -> AppResult<Vec<Subscription>> {
    let mut stmt = conn.prepare(
        "SELECT s.id, s.name, s.provider, s.amount_minor, s.billing_frequency, s.next_payment_date,
                s.category_id, c.name, s.account_id, a.name, s.status, s.notes, s.is_demo, s.created_at, s.updated_at
         FROM subscriptions s
         LEFT JOIN categories c ON c.id = s.category_id
         JOIN accounts a ON a.id = s.account_id
         ORDER BY CASE s.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END, s.next_payment_date ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Subscription {
            id: r.get(0)?,
            name: r.get(1)?,
            provider: r.get(2)?,
            amount_minor: r.get(3)?,
            billing_frequency: r.get(4)?,
            next_payment_date: r.get(5)?,
            category_id: r.get(6)?,
            category_name: r.get(7)?,
            account_id: r.get(8)?,
            account_name: r.get(9)?,
            status: r.get(10)?,
            notes: r.get(11)?,
            is_demo: r.get::<_, i64>(12)? != 0,
            created_at: r.get(13)?,
            updated_at: r.get(14)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn create_subscription(conn: &Connection, input: CreateSubscriptionInput, is_demo: bool) -> AppResult<Subscription> {
    if input.name.trim().is_empty() || input.provider.trim().is_empty() {
        return Err(AppError::Validation("Subscription name and provider are required.".to_string()));
    }
    if input.amount_minor <= 0 {
        return Err(AppError::Validation("Subscription amount must be greater than zero.".to_string()));
    }
    let id = Uuid::new_v4().to_string();
    let now = now_iso();
    conn.execute(
        "INSERT INTO subscriptions (
            id, name, provider, amount_minor, billing_frequency, next_payment_date,
            category_id, account_id, status, notes, is_demo, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12)",
        params![
            id,
            input.name.trim(),
            input.provider.trim(),
            input.amount_minor,
            input.billing_frequency,
            input.next_payment_date,
            input.category_id,
            input.account_id,
            input.status,
            input.notes,
            if is_demo { 1 } else { 0 },
            now
        ],
    )?;
    list_subscriptions(conn)?
        .into_iter()
        .find(|s| s.id == id)
        .ok_or_else(|| AppError::NotFound("Subscription not found".to_string()))
}

pub fn update_subscription(conn: &Connection, id: &str, input: CreateSubscriptionInput) -> AppResult<Subscription> {
    let now = now_iso();
    let updated = conn.execute(
        "UPDATE subscriptions SET name = ?1, provider = ?2, amount_minor = ?3, billing_frequency = ?4,
                next_payment_date = ?5, category_id = ?6, account_id = ?7, status = ?8, notes = ?9, updated_at = ?10
         WHERE id = ?11",
        params![
            input.name.trim(),
            input.provider.trim(),
            input.amount_minor,
            input.billing_frequency,
            input.next_payment_date,
            input.category_id,
            input.account_id,
            input.status,
            input.notes,
            now,
            id
        ],
    )?;
    if updated == 0 {
        return Err(AppError::NotFound(format!("Subscription '{id}' not found")));
    }
    list_subscriptions(conn)?
        .into_iter()
        .find(|s| s.id == id)
        .ok_or_else(|| AppError::NotFound("Subscription not found".to_string()))
}

pub fn delete_subscription(conn: &Connection, id: &str) -> AppResult<()> {
    conn.execute("DELETE FROM subscriptions WHERE id = ?1", [id])?;
    Ok(())
}

pub fn record_subscription_renewal(
    conn: &mut Connection,
    app_dir: &Path,
    subscription_id: &str,
) -> AppResult<Subscription> {
    let sub = list_subscriptions(conn)?
        .into_iter()
        .find(|s| s.id == subscription_id)
        .ok_or_else(|| AppError::NotFound(format!("Subscription '{subscription_id}' not found")))?;

    create_transaction(
        conn,
        app_dir,
        CreateTransactionInput {
            tx_type: "expense".to_string(),
            account_id: sub.account_id.clone(),
            category_id: sub.category_id.clone().or_else(|| Some("cat-exp-subscriptions".to_string())),
            amount_minor: sub.amount_minor,
            tx_date: sub.next_payment_date.clone(),
            description: format!("{} ({})", sub.name, sub.provider),
            notes: Some("Subscription renewal payment".to_string()),
            payment_method: Some("debit_card".to_string()),
            tags: vec!["subscription".to_string()],
            is_recurring: false,
            recurrence_rule: None,
            attachment_path: None,
        },
        Some("subscription"),
        Some(&sub.id),
        sub.is_demo,
    )?;

    if let Some(next_date) = compute_next_recurrence(&sub.next_payment_date, Some(&sub.billing_frequency)) {
        conn.execute(
            "UPDATE subscriptions SET next_payment_date = ?1, updated_at = ?2 WHERE id = ?3",
            params![next_date, now_iso(), sub.id],
        )?;
    }

    list_subscriptions(conn)?
        .into_iter()
        .find(|s| s.id == subscription_id)
        .ok_or_else(|| AppError::NotFound("Subscription not found".to_string()))
}

// ---------------- Bills & Reminders ----------------

pub fn list_bills(conn: &Connection) -> AppResult<Vec<Bill>> {
    let mut stmt = conn.prepare(
        "SELECT b.id, b.name, b.bill_type, b.amount_minor, b.due_date, b.recurrence, b.status,
                b.account_id, a.name, b.category_id, c.name, b.notes, b.is_demo, b.created_at, b.updated_at
         FROM bills b
         LEFT JOIN accounts a ON a.id = b.account_id
         LEFT JOIN categories c ON c.id = b.category_id
         ORDER BY CASE b.status WHEN 'overdue' THEN 0 WHEN 'unpaid' THEN 1 ELSE 2 END, b.due_date ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Bill {
            id: r.get(0)?,
            name: r.get(1)?,
            bill_type: r.get(2)?,
            amount_minor: r.get(3)?,
            due_date: r.get(4)?,
            recurrence: r.get(5)?,
            status: r.get(6)?,
            account_id: r.get(7)?,
            account_name: r.get(8)?,
            category_id: r.get(9)?,
            category_name: r.get(10)?,
            notes: r.get(11)?,
            is_demo: r.get::<_, i64>(12)? != 0,
            created_at: r.get(13)?,
            updated_at: r.get(14)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn create_bill(conn: &Connection, input: CreateBillInput, is_demo: bool) -> AppResult<Bill> {
    if input.name.trim().is_empty() {
        return Err(AppError::Validation("Bill name is required.".to_string()));
    }
    if input.amount_minor <= 0 {
        return Err(AppError::Validation("Bill amount must be greater than zero.".to_string()));
    }
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
    let status = if input.due_date < today { "overdue" } else { "unpaid" };
    let id = Uuid::new_v4().to_string();
    let now = now_iso();
    conn.execute(
        "INSERT INTO bills (
            id, name, bill_type, amount_minor, due_date, recurrence, status,
            account_id, category_id, notes, is_demo, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12)",
        params![
            id,
            input.name.trim(),
            input.bill_type,
            input.amount_minor,
            input.due_date,
            input.recurrence,
            status,
            input.account_id,
            input.category_id,
            input.notes,
            if is_demo { 1 } else { 0 },
            now
        ],
    )?;
    list_bills(conn)?
        .into_iter()
        .find(|b| b.id == id)
        .ok_or_else(|| AppError::NotFound("Bill not found".to_string()))
}

pub fn pay_bill(conn: &mut Connection, app_dir: &Path, input: PayBillInput) -> AppResult<Bill> {
    if input.amount_minor <= 0 {
        return Err(AppError::Validation("Payment amount must be greater than zero.".to_string()));
    }
    let bill = list_bills(conn)?
        .into_iter()
        .find(|b| b.id == input.bill_id)
        .ok_or_else(|| AppError::NotFound(format!("Bill '{}' not found", input.bill_id)))?;

    let created_tx = create_transaction(
        conn,
        app_dir,
        CreateTransactionInput {
            tx_type: "expense".to_string(),
            account_id: input.account_id.clone(),
            category_id: bill.category_id.clone().or_else(|| Some("cat-exp-utilities".to_string())),
            amount_minor: input.amount_minor,
            tx_date: input.paid_date.clone(),
            description: format!("Bill payment: {}", bill.name),
            notes: input.note.clone(),
            payment_method: Some("net_banking".to_string()),
            tags: vec!["bill".to_string(), bill.bill_type.clone()],
            is_recurring: false,
            recurrence_rule: None,
            attachment_path: None,
        },
        Some("bill"),
        Some(&bill.id),
        bill.is_demo,
    )?;

    let now = now_iso();
    let payment_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO bill_payments (id, bill_id, account_id, transaction_id, amount_minor, paid_date, note, is_demo, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            payment_id,
            bill.id,
            input.account_id,
            created_tx.id,
            input.amount_minor,
            input.paid_date,
            input.note,
            if bill.is_demo { 1 } else { 0 },
            now
        ],
    )?;

    if bill.recurrence == "once" {
        conn.execute(
            "UPDATE bills SET status = 'paid', updated_at = ?1 WHERE id = ?2",
            params![now, bill.id],
        )?;
    } else if let Some(next_due) = compute_next_recurrence(&bill.due_date, Some(&bill.recurrence)) {
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        let next_status = if next_due < today { "overdue" } else { "unpaid" };
        conn.execute(
            "UPDATE bills SET due_date = ?1, status = ?2, updated_at = ?3 WHERE id = ?4",
            params![next_due, next_status, now, bill.id],
        )?;
    }

    list_bills(conn)?
        .into_iter()
        .find(|b| b.id == input.bill_id)
        .ok_or_else(|| AppError::NotFound("Bill not found".to_string()))
}

pub fn list_bill_payments(conn: &Connection, bill_id: Option<&str>) -> AppResult<Vec<BillPayment>> {
    let sql = if bill_id.is_some() {
        "SELECT bp.id, bp.bill_id, bp.account_id, a.name, bp.transaction_id, bp.amount_minor, bp.paid_date, bp.note, bp.is_demo, bp.created_at
         FROM bill_payments bp JOIN accounts a ON a.id = bp.account_id WHERE bp.bill_id = ?1 ORDER BY bp.paid_date DESC"
    } else {
        "SELECT bp.id, bp.bill_id, bp.account_id, a.name, bp.transaction_id, bp.amount_minor, bp.paid_date, bp.note, bp.is_demo, bp.created_at
         FROM bill_payments bp JOIN accounts a ON a.id = bp.account_id ORDER BY bp.paid_date DESC"
    };
    let mut stmt = conn.prepare(sql)?;
    let map_fn = |r: &rusqlite::Row<'_>| -> rusqlite::Result<BillPayment> {
        Ok(BillPayment {
            id: r.get(0)?,
            bill_id: r.get(1)?,
            account_id: r.get(2)?,
            account_name: r.get(3)?,
            transaction_id: r.get(4)?,
            amount_minor: r.get(5)?,
            paid_date: r.get(6)?,
            note: r.get(7)?,
            is_demo: r.get::<_, i64>(8)? != 0,
            created_at: r.get(9)?,
        })
    };
    let rows = if let Some(bid) = bill_id {
        stmt.query_map([bid], map_fn)?
    } else {
        stmt.query_map([], map_fn)?
    };
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn delete_bill(conn: &Connection, id: &str) -> AppResult<()> {
    conn.execute("DELETE FROM bills WHERE id = ?1", [id])?;
    Ok(())
}

// ---------------- Debts & Loans ----------------

pub fn list_debts(conn: &Connection) -> AppResult<Vec<Debt>> {
    let mut stmt = conn.prepare(
        "SELECT id, name, debt_type, counterparty, original_minor, remaining_minor, interest_rate_bps,
                start_date, due_date, status, notes, is_demo, created_at, updated_at
         FROM debts ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, due_date ASC, created_at DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Debt {
            id: r.get(0)?,
            name: r.get(1)?,
            debt_type: r.get(2)?,
            counterparty: r.get(3)?,
            original_minor: r.get(4)?,
            remaining_minor: r.get(5)?,
            interest_rate_bps: r.get(6)?,
            start_date: r.get(7)?,
            due_date: r.get(8)?,
            status: r.get(9)?,
            notes: r.get(10)?,
            is_demo: r.get::<_, i64>(11)? != 0,
            created_at: r.get(12)?,
            updated_at: r.get(13)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn create_debt(conn: &Connection, input: CreateDebtInput, is_demo: bool) -> AppResult<Debt> {
    if input.name.trim().is_empty() || input.counterparty.trim().is_empty() {
        return Err(AppError::Validation("Debt name and counterparty are required.".to_string()));
    }
    if input.original_minor <= 0 {
        return Err(AppError::Validation("Original debt amount must be greater than zero.".to_string()));
    }
    let id = Uuid::new_v4().to_string();
    let now = now_iso();
    conn.execute(
        "INSERT INTO debts (
            id, name, debt_type, counterparty, original_minor, remaining_minor, interest_rate_bps,
            start_date, due_date, status, notes, is_demo, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6, ?7, ?8, 'active', ?9, ?10, ?11, ?11)",
        params![
            id,
            input.name.trim(),
            input.debt_type,
            input.counterparty.trim(),
            input.original_minor,
            input.interest_rate_bps,
            input.start_date,
            input.due_date,
            input.notes,
            if is_demo { 1 } else { 0 },
            now
        ],
    )?;
    list_debts(conn)?
        .into_iter()
        .find(|d| d.id == id)
        .ok_or_else(|| AppError::NotFound("Debt not found".to_string()))
}

pub fn record_debt_payment(
    conn: &mut Connection,
    app_dir: &Path,
    input: RecordDebtPaymentInput,
) -> AppResult<Debt> {
    if input.amount_minor <= 0 {
        return Err(AppError::Validation("Payment amount must be greater than zero.".to_string()));
    }
    let debt = list_debts(conn)?
        .into_iter()
        .find(|d| d.id == input.debt_id)
        .ok_or_else(|| AppError::NotFound(format!("Debt '{}' not found", input.debt_id)))?;

    if input.amount_minor > debt.remaining_minor {
        return Err(AppError::Validation(
            "Payment exceeds remaining debt balance.".to_string(),
        ));
    }

    let mut transaction_id: Option<String> = None;
    if input.reflect_in_account {
        let acc_id = input.account_id.clone().ok_or_else(|| {
            AppError::Validation("Select an account when reflecting payment in account balance.".to_string())
        })?;
        let tx_type = if debt.debt_type == "lent" { "income" } else { "expense" };
        let cat_id = if tx_type == "income" {
            Some("cat-inc-other".to_string())
        } else {
            Some("cat-exp-other".to_string())
        };
        let created_tx = create_transaction(
            conn,
            app_dir,
            CreateTransactionInput {
                tx_type: tx_type.to_string(),
                account_id: acc_id,
                category_id: cat_id,
                amount_minor: input.amount_minor,
                tx_date: input.payment_date.clone(),
                description: format!("Debt {}: {}", if tx_type == "income" { "recovery" } else { "payment" }, debt.name),
                notes: input.note.clone(),
                payment_method: Some("bank_transfer".to_string()),
                tags: vec!["debt".to_string()],
                is_recurring: false,
                recurrence_rule: None,
                attachment_path: None,
            },
            Some("debt"),
            Some(&debt.id),
            debt.is_demo,
        )?;
        transaction_id = Some(created_tx.id);
    }

    let new_remaining = debt.remaining_minor - input.amount_minor;
    let new_status = if new_remaining == 0 { "settled" } else { "active" };
    let now = now_iso();
    let payment_id = Uuid::new_v4().to_string();

    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO debt_payments (
            id, debt_id, account_id, transaction_id, amount_minor, payment_date, note, reflect_in_account, is_demo, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![
            payment_id,
            debt.id,
            input.account_id,
            transaction_id,
            input.amount_minor,
            input.payment_date,
            input.note,
            if input.reflect_in_account { 1 } else { 0 },
            if debt.is_demo { 1 } else { 0 },
            now
        ],
    )?;
    tx.execute(
        "UPDATE debts SET remaining_minor = ?1, status = ?2, updated_at = ?3 WHERE id = ?4",
        params![new_remaining, new_status, now, debt.id],
    )?;
    tx.commit()?;

    list_debts(conn)?
        .into_iter()
        .find(|d| d.id == input.debt_id)
        .ok_or_else(|| AppError::NotFound("Debt not found".to_string()))
}

pub fn list_debt_payments(conn: &Connection, debt_id: &str) -> AppResult<Vec<DebtPayment>> {
    let mut stmt = conn.prepare(
        "SELECT dp.id, dp.debt_id, dp.account_id, a.name, dp.transaction_id, dp.amount_minor,
                dp.payment_date, dp.note, dp.reflect_in_account, dp.is_demo, dp.created_at
         FROM debt_payments dp
         LEFT JOIN accounts a ON a.id = dp.account_id
         WHERE dp.debt_id = ?1
         ORDER BY dp.payment_date DESC, dp.created_at DESC",
    )?;
    let rows = stmt.query_map([debt_id], |r| {
        Ok(DebtPayment {
            id: r.get(0)?,
            debt_id: r.get(1)?,
            account_id: r.get(2)?,
            account_name: r.get(3)?,
            transaction_id: r.get(4)?,
            amount_minor: r.get(5)?,
            payment_date: r.get(6)?,
            note: r.get(7)?,
            reflect_in_account: r.get::<_, i64>(8)? != 0,
            is_demo: r.get::<_, i64>(9)? != 0,
            created_at: r.get(10)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn delete_debt(conn: &Connection, id: &str) -> AppResult<()> {
    conn.execute("DELETE FROM debts WHERE id = ?1", [id])?;
    Ok(())
}

// ---------------- Reminder & Alert Evaluation ----------------

pub fn sync_reminders(conn: &Connection, today_str: &str) -> AppResult<Vec<crate::models::AppNotification>> {
    let today = NaiveDate::parse_from_str(today_str, "%Y-%m-%d")
        .unwrap_or_else(|_| chrono::Local::now().date_naive());
    let reminder_days: i64 = conn
        .query_row(
            "SELECT value FROM application_settings WHERE key = 'billReminderDays'",
            [],
            |r| r.get::<_, String>(0),
        )
        .ok()
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(5);

    let now = now_iso();

    // Update overdue bills
    conn.execute(
        "UPDATE bills SET status = 'overdue', updated_at = ?1 WHERE status = 'unpaid' AND due_date < ?2",
        params![now, today.format("%Y-%m-%d").to_string()],
    )?;

    let notify_bills = get_setting_bool(conn, "notifyBills", true);
    if notify_bills {
        let bills = list_bills(conn)?;
        for bill in bills.into_iter().filter(|b| b.status != "paid") {
            if let Ok(due) = NaiveDate::parse_from_str(&bill.due_date, "%Y-%m-%d") {
                let diff = (due - today).num_days();
                if diff < 0 {
                    insert_notification_dedupe(
                        conn,
                        "bill_overdue",
                        &format!("Overdue Bill: {}", bill.name),
                        &format!("{} was due on {}.", bill.name, bill.due_date),
                        "critical",
                        Some("bill"),
                        Some(&bill.id),
                        &format!("bill-overdue-{}-{}", bill.id, bill.due_date),
                        &now,
                    )?;
                } else if diff <= reminder_days {
                    insert_notification_dedupe(
                        conn,
                        "bill_upcoming",
                        &format!("Upcoming Bill: {}", bill.name),
                        &format!("{} is due on {} ({} day(s) left).", bill.name, bill.due_date, diff),
                        "warning",
                        Some("bill"),
                        Some(&bill.id),
                        &format!("bill-upcoming-{}-{}", bill.id, bill.due_date),
                        &now,
                    )?;
                }
            }
        }
    }

    let notify_subs = get_setting_bool(conn, "notifySubscriptions", true);
    if notify_subs {
        let subs = list_subscriptions(conn)?;
        for sub in subs.into_iter().filter(|s| s.status == "active") {
            if let Ok(next_d) = NaiveDate::parse_from_str(&sub.next_payment_date, "%Y-%m-%d") {
                let diff = (next_d - today).num_days();
                if (0..=reminder_days).contains(&diff) {
                    insert_notification_dedupe(
                        conn,
                        "subscription_renewal",
                        &format!("Subscription Renewal: {}", sub.name),
                        &format!("{} ({}) renews on {}.", sub.name, sub.provider, sub.next_payment_date),
                        "info",
                        Some("subscription"),
                        Some(&sub.id),
                        &format!("sub-renew-{}-{}", sub.id, sub.next_payment_date),
                        &now,
                    )?;
                }
            }
        }
    }

    evaluate_budget_alerts(conn)?;
    crate::services::analytics::list_notifications(conn)
}

fn get_setting_bool(conn: &Connection, key: &str, default: bool) -> bool {
    conn.query_row(
        "SELECT value FROM application_settings WHERE key = ?1",
        [key],
        |r| r.get::<_, String>(0),
    )
    .map(|v| v == "true")
    .unwrap_or(default)
}

#[allow(clippy::too_many_arguments)]
pub fn insert_notification_dedupe(
    conn: &Connection,
    kind: &str,
    title: &str,
    message: &str,
    severity: &str,
    ref_type: Option<&str>,
    ref_id: Option<&str>,
    dedupe_key: &str,
    now: &str,
) -> AppResult<()> {
    conn.execute(
        "INSERT OR IGNORE INTO notifications (
            id, kind, title, message, severity, ref_type, ref_id, dedupe_key, is_read, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9)",
        params![
            Uuid::new_v4().to_string(),
            kind,
            title,
            message,
            severity,
            ref_type,
            ref_id,
            dedupe_key,
            now
        ],
    )?;
    Ok(())
}
