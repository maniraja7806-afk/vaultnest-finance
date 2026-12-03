use chrono::{Datelike, NaiveDate};
use rusqlite::{params, Connection};
use std::collections::BTreeMap;

use crate::db::now_iso;
use crate::error::{AppError, AppResult};
use crate::models::{
    AccountAnalytics, AccountBalancePoint, AnalyticsReport, AppNotification, ApplicationSettings,
    CategoryAnalytics, DashboardSummary, ExpenseSlice, MonthlyPoint, MonthlyTrendPoint,
    PeriodComparison, TransactionFilter, UserProfile,
};
use crate::security::{hash_pin, verify_pin};
use crate::services::accounts::list_accounts;
use crate::services::planning::{list_bills, list_budgets, list_subscriptions};
use crate::services::transactions::list_transactions;

const MONTH_LABELS: [&str; 12] = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

fn format_month_label(ym: &str) -> String {
    let parts: Vec<&str> = ym.split('-').collect();
    if parts.len() == 2 {
        if let Ok(m) = parts[1].parse::<usize>() {
            if (1..=12).contains(&m) {
                return format!("{} {}", MONTH_LABELS[m - 1], parts[0]);
            }
        }
    }
    ym.to_string()
}

pub fn get_dashboard_summary(
    conn: &Connection,
    start_date: &str,
    end_date: &str,
) -> AppResult<DashboardSummary> {
    let accounts = list_accounts(conn, false)?;
    let total_balance_minor: i64 = accounts.iter().map(|a| a.current_balance_minor).sum();
    let account_balances = accounts
        .iter()
        .map(|a| AccountBalancePoint {
            id: a.id.clone(),
            name: a.name.clone(),
            account_type: a.account_type.clone(),
            color: a.color.clone(),
            balance_minor: a.current_balance_minor,
        })
        .collect();

    // Financial Accuracy Rule: strictly aggregate income & expense; exclude transfers.
    let total_income_minor: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_minor), 0) FROM transactions
         WHERE tx_type = 'income' AND tx_date >= ?1 AND tx_date <= ?2",
        params![start_date, end_date],
        |r| r.get(0),
    )?;

    let total_expenses_minor: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_minor), 0) FROM transactions
         WHERE tx_type = 'expense' AND tx_date >= ?1 AND tx_date <= ?2",
        params![start_date, end_date],
        |r| r.get(0),
    )?;

    let savings_amount_minor = total_income_minor - total_expenses_minor;
    let savings_rate_percent = if total_income_minor > 0 {
        (((savings_amount_minor as f64) / (total_income_minor as f64)) * 1000.0).round() / 10.0
    } else {
        0.0
    };

    let budgets = list_budgets(conn)?;
    let active_budgets: Vec<_> = budgets.into_iter().filter(|b| b.is_active).collect();
    let budget_allocated_minor: i64 = active_budgets.iter().map(|b| b.allocated_minor).sum();
    let budget_spent_minor: i64 = active_budgets.iter().map(|b| b.spent_minor).sum();
    let budget_utilization_percent = if budget_allocated_minor > 0 {
        (((budget_spent_minor as f64) / (budget_allocated_minor as f64)) * 1000.0).round() / 10.0
    } else {
        0.0
    };

    let upcoming_bills = list_bills(conn)?
        .into_iter()
        .filter(|b| b.status != "paid")
        .take(5)
        .collect();

    let recent_transactions = list_transactions(
        conn,
        TransactionFilter {
            search: None,
            tx_type: None,
            category_id: None,
            account_id: None,
            min_amount_minor: None,
            max_amount_minor: None,
            start_date: Some(start_date.to_string()),
            end_date: Some(end_date.to_string()),
            payment_method: None,
            tag: None,
            sort_by: Some("newest".to_string()),
            limit: Some(8),
            offset: Some(0),
        },
    )?;

    let expense_distribution = compute_expense_slices(conn, start_date, end_date, total_expenses_minor)?;
    let monthly_series = compute_monthly_series(conn, end_date, 6)?;

    Ok(DashboardSummary {
        total_balance_minor,
        total_income_minor,
        total_expenses_minor,
        savings_amount_minor,
        savings_rate_percent,
        budget_allocated_minor,
        budget_spent_minor,
        budget_utilization_percent,
        upcoming_bills,
        recent_transactions,
        expense_distribution,
        monthly_series,
        account_balances,
    })
}

fn compute_expense_slices(
    conn: &Connection,
    start_date: &str,
    end_date: &str,
    total_expenses_minor: i64,
) -> AppResult<Vec<ExpenseSlice>> {
    let mut stmt = conn.prepare(
        "SELECT t.category_id, COALESCE(c.name, 'Uncategorized'), COALESCE(c.color, '#64748b'),
                SUM(t.amount_minor) AS total
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         WHERE t.tx_type = 'expense' AND t.tx_date >= ?1 AND t.tx_date <= ?2
         GROUP BY t.category_id
         ORDER BY total DESC",
    )?;
    let rows = stmt.query_map(params![start_date, end_date], |r| {
        let amt: i64 = r.get(3)?;
        let pct = if total_expenses_minor > 0 {
            (((amt as f64) / (total_expenses_minor as f64)) * 1000.0).round() / 10.0
        } else {
            0.0
        };
        Ok(ExpenseSlice {
            category_id: r.get(0)?,
            category_name: r.get(1)?,
            color: r.get(2)?,
            amount_minor: amt,
            percent: pct,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

fn compute_monthly_series(conn: &Connection, end_date: &str, count: usize) -> AppResult<Vec<MonthlyPoint>> {
    let anchor = NaiveDate::parse_from_str(end_date, "%Y-%m-%d")
        .unwrap_or_else(|_| chrono::Local::now().date_naive());
    let mut map: BTreeMap<String, (i64, i64)> = BTreeMap::new();
    for i in (0..count).rev() {
        let dt = anchor
            .checked_sub_months(chrono::Months::new(i as u32))
            .unwrap_or(anchor);
        let key = format!("{:04}-{:02}", dt.year(), dt.month());
        map.insert(key, (0, 0));
    }

    let min_month = map.keys().next().cloned().unwrap_or_default();
    let max_month = map.keys().last().cloned().unwrap_or_default();
    let start_bound = format!("{min_month}-01");
    let end_bound = format!("{max_month}-31");

    let mut stmt = conn.prepare(
        "SELECT SUBSTR(tx_date, 1, 7) AS ym, tx_type, SUM(amount_minor)
         FROM transactions
         WHERE tx_type IN ('income', 'expense') AND tx_date >= ?1 AND tx_date <= ?2
         GROUP BY ym, tx_type",
    )?;
    let rows = stmt.query_map(params![start_bound, end_bound], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?))
    })?;

    for row in rows {
        let (ym, tx_type, total) = row?;
        if let Some(entry) = map.get_mut(&ym) {
            if tx_type == "income" {
                entry.0 += total;
            } else if tx_type == "expense" {
                entry.1 += total;
            }
        }
    }

    Ok(map
        .into_iter()
        .map(|(month, (inc, exp))| MonthlyPoint {
            label: format_month_label(&month),
            month,
            income_minor: inc,
            expense_minor: exp,
            savings_minor: inc - exp,
        })
        .collect())
}

pub fn get_analytics_report(
    conn: &Connection,
    start_date: &str,
    end_date: &str,
) -> AppResult<AnalyticsReport> {
    let total_income_minor: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_minor), 0) FROM transactions
         WHERE tx_type = 'income' AND tx_date >= ?1 AND tx_date <= ?2",
        params![start_date, end_date],
        |r| r.get(0),
    )?;
    let total_expense_minor: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_minor), 0) FROM transactions
         WHERE tx_type = 'expense' AND tx_date >= ?1 AND tx_date <= ?2",
        params![start_date, end_date],
        |r| r.get(0),
    )?;
    let net_cash_flow_minor = total_income_minor - total_expense_minor;
    let savings_rate_percent = if total_income_minor > 0 {
        (((net_cash_flow_minor as f64) / (total_income_minor as f64)) * 1000.0).round() / 10.0
    } else {
        0.0
    };

    let monthly_trends = compute_monthly_series(conn, end_date, 12)?
        .into_iter()
        .map(|p| MonthlyTrendPoint {
            month: p.month,
            label: p.label,
            income_minor: p.income_minor,
            expense_minor: p.expense_minor,
            net_minor: p.savings_minor,
        })
        .collect();

    let mut cat_stmt = conn.prepare(
        "SELECT t.category_id, COALESCE(c.name, 'Uncategorized'), COALESCE(c.color, '#64748b'),
                SUM(t.amount_minor) AS total, COUNT(*)
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         WHERE t.tx_type = 'expense' AND t.tx_date >= ?1 AND t.tx_date <= ?2
         GROUP BY t.category_id
         ORDER BY total DESC",
    )?;
    let category_breakdown = cat_stmt
        .query_map(params![start_date, end_date], |r| {
            let amt: i64 = r.get(3)?;
            let pct = if total_expense_minor > 0 {
                (((amt as f64) / (total_expense_minor as f64)) * 1000.0).round() / 10.0
            } else {
                0.0
            };
            Ok(CategoryAnalytics {
                category_id: r.get(0)?,
                category_name: r.get(1)?,
                color: r.get(2)?,
                amount_minor: amt,
                percent: pct,
                tx_count: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let accounts = list_accounts(conn, true)?;
    let mut account_breakdown = Vec::with_capacity(accounts.len());
    for acc in accounts {
        let inc: i64 = conn.query_row(
            "SELECT COALESCE(SUM(amount_minor), 0) FROM transactions
             WHERE account_id = ?1 AND tx_type = 'income' AND tx_date >= ?2 AND tx_date <= ?3",
            params![acc.id, start_date, end_date],
            |r| r.get(0),
        )?;
        let exp: i64 = conn.query_row(
            "SELECT COALESCE(SUM(amount_minor), 0) FROM transactions
             WHERE account_id = ?1 AND tx_type = 'expense' AND tx_date >= ?2 AND tx_date <= ?3",
            params![acc.id, start_date, end_date],
            |r| r.get(0),
        )?;
        account_breakdown.push(AccountAnalytics {
            account_id: acc.id,
            account_name: acc.name,
            account_type: acc.account_type,
            balance_minor: acc.current_balance_minor,
            income_minor: inc,
            expense_minor: exp,
        });
    }

    let subs = list_subscriptions(conn)?;
    let mut sub_yearly_minor: i64 = 0;
    for s in subs.into_iter().filter(|s| s.status == "active") {
        let annualized = match s.billing_frequency.as_str() {
            "weekly" => s.amount_minor * 52,
            "monthly" => s.amount_minor * 12,
            "quarterly" => s.amount_minor * 4,
            "yearly" => s.amount_minor,
            _ => s.amount_minor * 12,
        };
        sub_yearly_minor += annualized;
    }
    let subscription_monthly_minor = sub_yearly_minor / 12;

    let budget_performance = list_budgets(conn)?;

    // Period comparison: compare against immediate prior equal-length window
    let s_dt = NaiveDate::parse_from_str(start_date, "%Y-%m-%d").unwrap_or_else(|_| chrono::Local::now().date_naive());
    let e_dt = NaiveDate::parse_from_str(end_date, "%Y-%m-%d").unwrap_or(s_dt);
    let span_days = (e_dt - s_dt).num_days().max(0) + 1;
    let prev_end = s_dt.checked_sub_days(chrono::Days::new(1)).unwrap_or(s_dt);
    let prev_start = prev_end.checked_sub_days(chrono::Days::new((span_days - 1) as u64)).unwrap_or(prev_end);
    let ps_str = prev_start.format("%Y-%m-%d").to_string();
    let pe_str = prev_end.format("%Y-%m-%d").to_string();

    let prev_inc: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_minor), 0) FROM transactions
         WHERE tx_type = 'income' AND tx_date >= ?1 AND tx_date <= ?2",
        params![ps_str, pe_str],
        |r| r.get(0),
    )?;
    let prev_exp: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_minor), 0) FROM transactions
         WHERE tx_type = 'expense' AND tx_date >= ?1 AND tx_date <= ?2",
        params![ps_str, pe_str],
        |r| r.get(0),
    )?;

    let pct_change = |cur: i64, prev: i64| -> f64 {
        if prev == 0 {
            if cur == 0 { 0.0 } else { 100.0 }
        } else {
            (((cur - prev) as f64 / prev as f64) * 1000.0).round() / 10.0
        }
    };

    Ok(AnalyticsReport {
        start_date: start_date.to_string(),
        end_date: end_date.to_string(),
        total_income_minor,
        total_expense_minor,
        net_cash_flow_minor,
        savings_rate_percent,
        monthly_trends,
        category_breakdown,
        account_breakdown,
        subscription_monthly_minor,
        subscription_yearly_minor: sub_yearly_minor,
        budget_performance,
        period_comparison: PeriodComparison {
            current_expense_minor: total_expense_minor,
            previous_expense_minor: prev_exp,
            expense_change_percent: pct_change(total_expense_minor, prev_exp),
            current_income_minor: total_income_minor,
            previous_income_minor: prev_inc,
            income_change_percent: pct_change(total_income_minor, prev_inc),
        },
    })
}

// ---------------- Notifications ----------------

pub fn list_notifications(conn: &Connection) -> AppResult<Vec<AppNotification>> {
    let mut stmt = conn.prepare(
        "SELECT id, kind, title, message, severity, ref_type, ref_id, is_read, created_at
         FROM notifications ORDER BY is_read ASC, created_at DESC LIMIT 200",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(AppNotification {
            id: r.get(0)?,
            kind: r.get(1)?,
            title: r.get(2)?,
            message: r.get(3)?,
            severity: r.get(4)?,
            ref_type: r.get(5)?,
            ref_id: r.get(6)?,
            is_read: r.get::<_, i64>(7)? != 0,
            created_at: r.get(8)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn mark_notification_read(conn: &Connection, id: &str) -> AppResult<()> {
    conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?1", [id])?;
    Ok(())
}

pub fn mark_all_notifications_read(conn: &Connection) -> AppResult<()> {
    conn.execute("UPDATE notifications SET is_read = 1 WHERE is_read = 0", [])?;
    Ok(())
}

pub fn clear_read_notifications(conn: &Connection) -> AppResult<()> {
    conn.execute("DELETE FROM notifications WHERE is_read = 1", [])?;
    Ok(())
}

// ---------------- Settings & Security ----------------

pub fn get_settings(conn: &Connection, default_backup_dir: &str) -> AppResult<ApplicationSettings> {
    let mut stmt = conn.prepare("SELECT key, value FROM application_settings")?;
    let mut map = std::collections::HashMap::new();
    let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
    for r in rows {
        let (k, v) = r?;
        map.insert(k, v);
    }
    let get = |k: &str, def: &str| map.get(k).cloned().unwrap_or_else(|| def.to_string());
    let backup_dir = get("backupDirectory", "");
    Ok(ApplicationSettings {
        currency: get("currency", "INR"),
        date_format: get("dateFormat", "DD MMM YYYY"),
        number_format: get("numberFormat", "indian"),
        theme: get("theme", "dark"),
        language: get("language", "en"),
        default_account_id: map.get("defaultAccountId").filter(|s| !s.is_empty()).cloned(),
        onboarding_completed: get("onboardingCompleted", "false") == "true",
        demo_mode_active: get("demoModeActive", "false") == "true",
        notify_bills: get("notifyBills", "true") == "true",
        notify_subscriptions: get("notifySubscriptions", "true") == "true",
        notify_budgets: get("notifyBudgets", "true") == "true",
        notify_goals: get("notifyGoals", "true") == "true",
        desktop_notifications: get("desktopNotifications", "true") == "true",
        bill_reminder_days: get("billReminderDays", "5").parse().unwrap_or(5),
        auto_lock_minutes: get("autoLockMinutes", "0").parse().unwrap_or(0),
        backup_directory: if backup_dir.is_empty() {
            default_backup_dir.to_string()
        } else {
            backup_dir
        },
        auto_backup_enabled: get("autoBackupEnabled", "false") == "true",
        last_backup_at: map.get("lastBackupAt").filter(|s| !s.is_empty()).cloned(),
    })
}

pub fn update_settings(conn: &mut Connection, settings: &ApplicationSettings) -> AppResult<ApplicationSettings> {
    let now = now_iso();
    let pairs: [(&str, String); 18] = [
        ("currency", settings.currency.clone()),
        ("dateFormat", settings.date_format.clone()),
        ("numberFormat", settings.number_format.clone()),
        ("theme", settings.theme.clone()),
        ("language", settings.language.clone()),
        ("defaultAccountId", settings.default_account_id.clone().unwrap_or_default()),
        ("onboardingCompleted", settings.onboarding_completed.to_string()),
        ("demoModeActive", settings.demo_mode_active.to_string()),
        ("notifyBills", settings.notify_bills.to_string()),
        ("notifySubscriptions", settings.notify_subscriptions.to_string()),
        ("notifyBudgets", settings.notify_budgets.to_string()),
        ("notifyGoals", settings.notify_goals.to_string()),
        ("desktopNotifications", settings.desktop_notifications.to_string()),
        ("billReminderDays", settings.bill_reminder_days.to_string()),
        ("autoLockMinutes", settings.auto_lock_minutes.to_string()),
        ("backupDirectory", settings.backup_directory.clone()),
        ("autoBackupEnabled", settings.auto_backup_enabled.to_string()),
        ("lastBackupAt", settings.last_backup_at.clone().unwrap_or_default()),
    ];
    let tx = conn.transaction()?;
    for (k, v) in pairs {
        tx.execute(
            "INSERT INTO application_settings (key, value, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![k, v, now],
        )?;
    }
    tx.commit()?;
    Ok(settings.clone())
}

pub fn get_user_profile(conn: &Connection) -> AppResult<UserProfile> {
    conn.query_row(
        "SELECT id, name, email, avatar_color, pin_hash IS NOT NULL, created_at, updated_at
         FROM users WHERE id = 'default-user'",
        [],
        |r| {
            Ok(UserProfile {
                id: r.get(0)?,
                name: r.get(1)?,
                email: r.get(2)?,
                avatar_color: r.get(3)?,
                has_pin: r.get::<_, i64>(4)? != 0,
                created_at: r.get(5)?,
                updated_at: r.get(6)?,
            })
        },
    )
    .map_err(|_| AppError::NotFound("User profile not found".to_string()))
}

pub fn update_user_profile(
    conn: &Connection,
    name: &str,
    email: Option<&str>,
    avatar_color: &str,
) -> AppResult<UserProfile> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation("Name cannot be empty.".to_string()));
    }
    let now = now_iso();
    conn.execute(
        "UPDATE users SET name = ?1, email = ?2, avatar_color = ?3, updated_at = ?4 WHERE id = 'default-user'",
        params![trimmed, email, avatar_color, now],
    )?;
    get_user_profile(conn)
}

pub fn set_user_pin(conn: &Connection, pin: Option<&str>) -> AppResult<UserProfile> {
    let pin_hash = match pin {
        Some(p) if !p.trim().is_empty() => Some(hash_pin(p)?),
        _ => None,
    };
    let now = now_iso();
    conn.execute(
        "UPDATE users SET pin_hash = ?1, updated_at = ?2 WHERE id = 'default-user'",
        params![pin_hash, now],
    )?;
    get_user_profile(conn)
}

pub fn verify_user_pin(conn: &Connection, pin: &str) -> AppResult<bool> {
    let stored: Option<String> = conn.query_row(
        "SELECT pin_hash FROM users WHERE id = 'default-user'",
        [],
        |r| r.get(0),
    )?;
    Ok(match stored {
        Some(hash) => verify_pin(pin, &hash),
        None => true,
    })
}
