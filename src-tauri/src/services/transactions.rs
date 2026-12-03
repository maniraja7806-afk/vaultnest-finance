use chrono::NaiveDate;
use rusqlite::{params, types::Value, Connection};
use std::path::Path;
use uuid::Uuid;

use crate::db::now_iso;
use crate::error::{AppError, AppResult};
use crate::models::{
    Attachment, CreateTransactionInput, Transaction, TransactionFilter, UpdateTransactionInput,
};
use crate::security::copy_attachment_safely;
use crate::services::accounts::{delete_transfer, get_account};

pub fn compute_next_recurrence(date_str: &str, rule: Option<&str>) -> Option<String> {
    let rule = rule?;
    let date = NaiveDate::parse_from_str(date_str, "%Y-%m-%d").ok()?;
    let next = match rule {
        "daily" => date.checked_add_days(chrono::Days::new(1))?,
        "weekly" => date.checked_add_days(chrono::Days::new(7))?,
        "monthly" => date.checked_add_months(chrono::Months::new(1))?,
        "quarterly" => date.checked_add_months(chrono::Months::new(3))?,
        "yearly" => date.checked_add_months(chrono::Months::new(12))?,
        _ => return None,
    };
    Some(next.format("%Y-%m-%d").to_string())
}

pub fn create_transaction(
    conn: &mut Connection,
    app_dir: &Path,
    input: CreateTransactionInput,
    source_ref_type: Option<&str>,
    source_ref_id: Option<&str>,
    is_demo: bool,
) -> AppResult<Transaction> {
    if input.tx_type != "income" && input.tx_type != "expense" {
        return Err(AppError::Validation(
            "Transaction type must be 'income' or 'expense'.".to_string(),
        ));
    }
    if input.amount_minor <= 0 {
        return Err(AppError::Validation(
            "Amount must be greater than zero.".to_string(),
        ));
    }
    let desc = input.description.trim();
    if desc.is_empty() {
        return Err(AppError::Validation(
            "Transaction description is required.".to_string(),
        ));
    }
    NaiveDate::parse_from_str(&input.tx_date, "%Y-%m-%d")
        .map_err(|_| AppError::Validation("Transaction date must be YYYY-MM-DD.".to_string()))?;

    let account = get_account(conn, &input.account_id)?;
    if account.is_archived {
        return Err(AppError::Validation(
            "Cannot add a transaction to an archived account.".to_string(),
        ));
    }

    let id = Uuid::new_v4().to_string();
    let now = now_iso();
    let tags_json = serde_json::to_string(&input.tags)?;
    let next_rec = if input.is_recurring {
        compute_next_recurrence(&input.tx_date, input.recurrence_rule.as_deref())
    } else {
        None
    };

    let attachment_info = match input.attachment_path.as_deref() {
        Some(p) if !p.trim().is_empty() => {
            Some(copy_attachment_safely(p, &app_dir.join("attachments"))?)
        }
        _ => None,
    };

    let delta = if input.tx_type == "income" {
        input.amount_minor
    } else {
        -input.amount_minor
    };

    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO transactions (
            id, tx_type, account_id, category_id, transfer_id, amount_minor, currency, tx_date,
            description, notes, payment_method, tags_json, is_recurring, recurrence_rule,
            next_recurrence_date, source_ref_type, source_ref_id, is_demo, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, NULL, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?18)",
        params![
            id,
            input.tx_type,
            input.account_id,
            input.category_id,
            input.amount_minor,
            account.currency,
            input.tx_date,
            desc,
            input.notes,
            input.payment_method,
            tags_json,
            if input.is_recurring { 1 } else { 0 },
            input.recurrence_rule,
            next_rec,
            source_ref_type.unwrap_or("manual"),
            source_ref_id,
            if is_demo { 1 } else { 0 },
            now
        ],
    )?;

    if let Some((file_name, stored_path, mime, size_bytes)) = attachment_info {
        tx.execute(
            "INSERT INTO attachments (id, transaction_id, file_name, stored_path, mime_type, size_bytes, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                Uuid::new_v4().to_string(),
                id,
                file_name,
                stored_path,
                mime,
                size_bytes,
                now
            ],
        )?;
    }

    tx.execute(
        "UPDATE accounts SET current_balance_minor = current_balance_minor + ?1, updated_at = ?2 WHERE id = ?3",
        params![delta, now, input.account_id],
    )?;
    tx.commit()?;

    // Evaluate budget thresholds when an expense is recorded
    if input.tx_type == "expense" {
        let _ = crate::services::planning::evaluate_budget_alerts(conn);
    }

    get_transaction(conn, &id)
}

pub fn update_transaction(conn: &mut Connection, input: UpdateTransactionInput) -> AppResult<Transaction> {
    if input.tx_type != "income" && input.tx_type != "expense" {
        return Err(AppError::Validation(
            "Only income and expense transactions can be edited.".to_string(),
        ));
    }
    if input.amount_minor <= 0 {
        return Err(AppError::Validation(
            "Amount must be greater than zero.".to_string(),
        ));
    }
    let desc = input.description.trim();
    if desc.is_empty() {
        return Err(AppError::Validation(
            "Description is required.".to_string(),
        ));
    }
    NaiveDate::parse_from_str(&input.tx_date, "%Y-%m-%d")
        .map_err(|_| AppError::Validation("Transaction date must be YYYY-MM-DD.".to_string()))?;

    let existing = get_transaction(conn, &input.id)?;
    if existing.transfer_id.is_some() {
        return Err(AppError::Validation(
            "Transfer legs cannot be edited individually. Delete and recreate the transfer instead.".to_string(),
        ));
    }
    let target_account = get_account(conn, &input.account_id)?;
    if target_account.is_archived && target_account.id != existing.account_id {
        return Err(AppError::Validation(
            "Cannot move a transaction into an archived account.".to_string(),
        ));
    }

    let now = now_iso();
    let tags_json = serde_json::to_string(&input.tags)?;
    let next_rec = if input.is_recurring {
        compute_next_recurrence(&input.tx_date, input.recurrence_rule.as_deref())
    } else {
        None
    };

    let reverse_old_delta = if existing.tx_type == "income" {
        -existing.amount_minor
    } else {
        existing.amount_minor
    };
    let apply_new_delta = if input.tx_type == "income" {
        input.amount_minor
    } else {
        -input.amount_minor
    };

    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE accounts SET current_balance_minor = current_balance_minor + ?1, updated_at = ?2 WHERE id = ?3",
        params![reverse_old_delta, now, existing.account_id],
    )?;
    tx.execute(
        "UPDATE accounts SET current_balance_minor = current_balance_minor + ?1, updated_at = ?2 WHERE id = ?3",
        params![apply_new_delta, now, input.account_id],
    )?;
    tx.execute(
        "UPDATE transactions SET
            tx_type = ?1, account_id = ?2, category_id = ?3, amount_minor = ?4, currency = ?5,
            tx_date = ?6, description = ?7, notes = ?8, payment_method = ?9, tags_json = ?10,
            is_recurring = ?11, recurrence_rule = ?12, next_recurrence_date = ?13, updated_at = ?14
         WHERE id = ?15",
        params![
            input.tx_type,
            input.account_id,
            input.category_id,
            input.amount_minor,
            target_account.currency,
            input.tx_date,
            desc,
            input.notes,
            input.payment_method,
            tags_json,
            if input.is_recurring { 1 } else { 0 },
            input.recurrence_rule,
            next_rec,
            now,
            input.id
        ],
    )?;
    tx.commit()?;

    if input.tx_type == "expense" {
        let _ = crate::services::planning::evaluate_budget_alerts(conn);
    }

    get_transaction(conn, &input.id)
}

pub fn delete_transaction(conn: &mut Connection, id: &str) -> AppResult<()> {
    let existing = get_transaction(conn, id)?;
    if let Some(transfer_id) = existing.transfer_id {
        return delete_transfer(conn, &transfer_id);
    }

    let reverse_delta = if existing.tx_type == "income" {
        -existing.amount_minor
    } else {
        existing.amount_minor
    };

    let now = now_iso();
    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE accounts SET current_balance_minor = current_balance_minor + ?1, updated_at = ?2 WHERE id = ?3",
        params![reverse_delta, now, existing.account_id],
    )?;
    tx.execute("DELETE FROM transactions WHERE id = ?1", [id])?;
    tx.commit()?;
    Ok(())
}

pub fn bulk_delete_transactions(conn: &mut Connection, ids: &[String]) -> AppResult<usize> {
    let mut deleted = 0;
    for id in ids {
        if delete_transaction(conn, id).is_ok() {
            deleted += 1;
        }
    }
    Ok(deleted)
}

pub fn bulk_update_category(
    conn: &mut Connection,
    ids: &[String],
    category_id: Option<&str>,
) -> AppResult<usize> {
    let now = now_iso();
    let tx = conn.transaction()?;
    let mut count = 0;
    for id in ids {
        count += tx.execute(
            "UPDATE transactions SET category_id = ?1, updated_at = ?2
             WHERE id = ?3 AND tx_type IN ('income', 'expense')",
            params![category_id, now, id],
        )?;
    }
    tx.commit()?;
    Ok(count)
}

pub fn get_transaction(conn: &Connection, id: &str) -> AppResult<Transaction> {
    let mut tx_row = conn
        .query_row(
            "SELECT t.id, t.tx_type, t.account_id, a.name, t.category_id, c.name, c.color,
                    t.transfer_id, t.amount_minor, t.currency, t.tx_date, t.description, t.notes,
                    t.payment_method, t.tags_json, t.is_recurring, t.recurrence_rule,
                    t.next_recurrence_date, t.source_ref_type, t.source_ref_id, t.is_demo,
                    t.created_at, t.updated_at
             FROM transactions t
             JOIN accounts a ON a.id = t.account_id
             LEFT JOIN categories c ON c.id = t.category_id
             WHERE t.id = ?1",
            [id],
            map_tx_row,
        )
        .map_err(|_| AppError::NotFound(format!("Transaction '{id}' not found")))?;

    tx_row.attachments = list_attachments_for_tx(conn, id)?;
    Ok(tx_row)
}

fn list_attachments_for_tx(conn: &Connection, tx_id: &str) -> AppResult<Vec<Attachment>> {
    let mut stmt = conn.prepare(
        "SELECT id, transaction_id, file_name, stored_path, mime_type, size_bytes, created_at
         FROM attachments WHERE transaction_id = ?1 ORDER BY created_at ASC",
    )?;
    let rows = stmt.query_map([tx_id], |r| {
        Ok(Attachment {
            id: r.get(0)?,
            transaction_id: r.get(1)?,
            file_name: r.get(2)?,
            stored_path: r.get(3)?,
            mime_type: r.get(4)?,
            size_bytes: r.get(5)?,
            created_at: r.get(6)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn list_transactions(conn: &Connection, filter: TransactionFilter) -> AppResult<Vec<Transaction>> {
    let mut where_clauses: Vec<String> = Vec::new();
    let mut values: Vec<Value> = Vec::new();

    if let Some(search) = filter.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!(
            "(LOWER(t.description) LIKE ?{idx} OR LOWER(COALESCE(t.notes, '')) LIKE ?{idx} OR LOWER(COALESCE(c.name, '')) LIKE ?{idx} OR LOWER(a.name) LIKE ?{idx})"
        ));
        values.push(Value::Text(format!("%{}%", search.to_lowercase())));
    }

    if let Some(tx_type) = filter.tx_type.as_deref().filter(|s| *s != "all" && !s.is_empty()) {
        let idx = values.len() + 1;
        if tx_type == "transfer" {
            where_clauses.push("t.tx_type IN ('transfer_out', 'transfer_in')".to_string());
        } else {
            where_clauses.push(format!("t.tx_type = ?{idx}"));
            values.push(Value::Text(tx_type.to_string()));
        }
    }

    if let Some(cat_id) = filter.category_id.as_deref().filter(|s| *s != "all" && !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("t.category_id = ?{idx}"));
        values.push(Value::Text(cat_id.to_string()));
    }

    if let Some(acc_id) = filter.account_id.as_deref().filter(|s| *s != "all" && !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("t.account_id = ?{idx}"));
        values.push(Value::Text(acc_id.to_string()));
    }

    if let Some(min_amt) = filter.min_amount_minor {
        let idx = values.len() + 1;
        where_clauses.push(format!("t.amount_minor >= ?{idx}"));
        values.push(Value::Integer(min_amt));
    }

    if let Some(max_amt) = filter.max_amount_minor {
        let idx = values.len() + 1;
        where_clauses.push(format!("t.amount_minor <= ?{idx}"));
        values.push(Value::Integer(max_amt));
    }

    if let Some(start) = filter.start_date.as_deref().filter(|s| !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("t.tx_date >= ?{idx}"));
        values.push(Value::Text(start.to_string()));
    }

    if let Some(end) = filter.end_date.as_deref().filter(|s| !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("t.tx_date <= ?{idx}"));
        values.push(Value::Text(end.to_string()));
    }

    if let Some(pm) = filter.payment_method.as_deref().filter(|s| *s != "all" && !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("t.payment_method = ?{idx}"));
        values.push(Value::Text(pm.to_string()));
    }

    if let Some(tag) = filter.tag.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("LOWER(t.tags_json) LIKE ?{idx}"));
        values.push(Value::Text(format!("%\"{}\"% ", tag.to_lowercase()).trim_end().to_string()));
    }

    let where_sql = if where_clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    let order_sql = match filter.sort_by.as_deref() {
        Some("oldest") => "ORDER BY t.tx_date ASC, t.created_at ASC",
        Some("highest") => "ORDER BY t.amount_minor DESC, t.tx_date DESC",
        Some("lowest") => "ORDER BY t.amount_minor ASC, t.tx_date DESC",
        _ => "ORDER BY t.tx_date DESC, t.created_at DESC",
    };

    let limit = filter.limit.unwrap_or(500).clamp(1, 5000);
    let offset = filter.offset.unwrap_or(0).max(0);

    let sql = format!(
        "SELECT t.id, t.tx_type, t.account_id, a.name, t.category_id, c.name, c.color,
                t.transfer_id, t.amount_minor, t.currency, t.tx_date, t.description, t.notes,
                t.payment_method, t.tags_json, t.is_recurring, t.recurrence_rule,
                t.next_recurrence_date, t.source_ref_type, t.source_ref_id, t.is_demo,
                t.created_at, t.updated_at
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         LEFT JOIN categories c ON c.id = t.category_id
         {where_sql}
         {order_sql}
         LIMIT {limit} OFFSET {offset}"
    );

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(rusqlite::params_from_iter(values.iter()), map_tx_row)?;
    let mut out = Vec::new();
    for r in rows {
        let mut item = r?;
        item.attachments = list_attachments_for_tx(conn, &item.id)?;
        out.push(item);
    }
    Ok(out)
}

fn map_tx_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Transaction> {
    let tags_json: String = row.get(14)?;
    let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
    Ok(Transaction {
        id: row.get(0)?,
        tx_type: row.get(1)?,
        account_id: row.get(2)?,
        account_name: row.get(3)?,
        category_id: row.get(4)?,
        category_name: row.get(5)?,
        category_color: row.get(6)?,
        transfer_id: row.get(7)?,
        amount_minor: row.get(8)?,
        currency: row.get(9)?,
        tx_date: row.get(10)?,
        description: row.get(11)?,
        notes: row.get(12)?,
        payment_method: row.get(13)?,
        tags,
        is_recurring: row.get::<_, i64>(15)? != 0,
        recurrence_rule: row.get(16)?,
        next_recurrence_date: row.get(17)?,
        source_ref_type: row.get(18)?,
        source_ref_id: row.get(19)?,
        is_demo: row.get::<_, i64>(20)? != 0,
        attachments: Vec::new(),
        created_at: row.get(21)?,
        updated_at: row.get(22)?,
    })
}

pub fn process_due_recurring_transactions(conn: &mut Connection, today_str: &str, app_dir: &Path) -> AppResult<usize> {
    let mut stmt = conn.prepare(
        "SELECT id, tx_type, account_id, category_id, amount_minor, next_recurrence_date,
                description, notes, payment_method, tags_json, recurrence_rule, is_demo
         FROM transactions
         WHERE is_recurring = 1
           AND next_recurrence_date IS NOT NULL
           AND next_recurrence_date <= ?1
           AND tx_type IN ('income', 'expense')",
    )?;
    let due_rows: Vec<(String, String, String, Option<String>, i64, String, String, Option<String>, Option<String>, String, Option<String>, bool)> = stmt
        .query_map([today_str], |r| {
            Ok((
                r.get(0)?,
                r.get(1)?,
                r.get(2)?,
                r.get(3)?,
                r.get(4)?,
                r.get(5)?,
                r.get(6)?,
                r.get(7)?,
                r.get(8)?,
                r.get(9)?,
                r.get(10)?,
                r.get::<_, i64>(11)? != 0,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(stmt);

    let mut created_count = 0;
    for (orig_id, tx_type, account_id, category_id, amount_minor, due_date, description, notes, payment_method, tags_json, rule, is_demo) in due_rows {
        let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
        // Clear recurrence on original so the new instance carries the chain forward
        let next_after = compute_next_recurrence(&due_date, rule.as_deref());
        conn.execute(
            "UPDATE transactions SET is_recurring = 0, next_recurrence_date = NULL WHERE id = ?1",
            [&orig_id],
        )?;
        let res = create_transaction(
            conn,
            app_dir,
            CreateTransactionInput {
                tx_type,
                account_id,
                category_id,
                amount_minor,
                tx_date: due_date,
                description,
                notes,
                payment_method,
                tags,
                is_recurring: next_after.is_some(),
                recurrence_rule: rule,
                attachment_path: None,
            },
            Some("recurring"),
            Some(&orig_id),
            is_demo,
        );
        if res.is_ok() {
            created_count += 1;
        }
    }
    Ok(created_count)
}
