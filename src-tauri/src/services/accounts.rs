use rusqlite::{params, Connection};
use uuid::Uuid;

use crate::db::now_iso;
use crate::error::{AppError, AppResult};
use crate::models::{
    Account, Category, CreateAccountInput, CreateCategoryInput, CreateTransferInput, Transfer,
    UpdateAccountInput,
};

pub fn list_accounts(conn: &Connection, include_archived: bool) -> AppResult<Vec<Account>> {
    let sql = if include_archived {
        "SELECT id, name, account_type, currency, opening_balance_minor, current_balance_minor,
                color, icon, is_archived, is_demo, notes, created_at, updated_at
         FROM accounts ORDER BY is_archived ASC, created_at ASC"
    } else {
        "SELECT id, name, account_type, currency, opening_balance_minor, current_balance_minor,
                color, icon, is_archived, is_demo, notes, created_at, updated_at
         FROM accounts WHERE is_archived = 0 ORDER BY created_at ASC"
    };
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map([], map_account_row)?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

pub fn get_account(conn: &Connection, id: &str) -> AppResult<Account> {
    conn.query_row(
        "SELECT id, name, account_type, currency, opening_balance_minor, current_balance_minor,
                color, icon, is_archived, is_demo, notes, created_at, updated_at
         FROM accounts WHERE id = ?1",
        [id],
        map_account_row,
    )
    .map_err(|_| AppError::NotFound(format!("Account '{id}' not found")))
}

fn map_account_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Account> {
    Ok(Account {
        id: row.get(0)?,
        name: row.get(1)?,
        account_type: row.get(2)?,
        currency: row.get(3)?,
        opening_balance_minor: row.get(4)?,
        current_balance_minor: row.get(5)?,
        color: row.get(6)?,
        icon: row.get(7)?,
        is_archived: row.get::<_, i64>(8)? != 0,
        is_demo: row.get::<_, i64>(9)? != 0,
        notes: row.get(10)?,
        created_at: row.get(11)?,
        updated_at: row.get(12)?,
    })
}

pub fn create_account(conn: &Connection, input: CreateAccountInput, is_demo: bool) -> AppResult<Account> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Account name is required.".to_string()));
    }
    let id = Uuid::new_v4().to_string();
    let now = now_iso();
    conn.execute(
        "INSERT INTO accounts (
            id, name, account_type, currency, opening_balance_minor, current_balance_minor,
            color, icon, is_archived, is_demo, notes, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6, ?7, 0, ?8, ?9, ?10, ?10)",
        params![
            id,
            name,
            input.account_type,
            input.currency,
            input.opening_balance_minor,
            input.color,
            input.icon,
            if is_demo { 1 } else { 0 },
            input.notes,
            now
        ],
    )?;
    get_account(conn, &id)
}

pub fn update_account(conn: &Connection, input: UpdateAccountInput) -> AppResult<Account> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Account name is required.".to_string()));
    }
    let now = now_iso();
    let updated = conn.execute(
        "UPDATE accounts SET name = ?1, account_type = ?2, color = ?3, icon = ?4, notes = ?5, updated_at = ?6
         WHERE id = ?7",
        params![
            name,
            input.account_type,
            input.color,
            input.icon,
            input.notes,
            now,
            input.id
        ],
    )?;
    if updated == 0 {
        return Err(AppError::NotFound(format!("Account '{}' not found", input.id)));
    }
    get_account(conn, &input.id)
}

pub fn set_account_archived(conn: &Connection, id: &str, archived: bool) -> AppResult<Account> {
    let now = now_iso();
    let updated = conn.execute(
        "UPDATE accounts SET is_archived = ?1, updated_at = ?2 WHERE id = ?3",
        params![if archived { 1 } else { 0 }, now, id],
    )?;
    if updated == 0 {
        return Err(AppError::NotFound(format!("Account '{id}' not found")));
    }
    get_account(conn, id)
}

pub fn create_transfer(conn: &mut Connection, input: CreateTransferInput, is_demo: bool) -> AppResult<Transfer> {
    if input.amount_minor <= 0 {
        return Err(AppError::Validation("Transfer amount must be greater than zero.".to_string()));
    }
    if input.from_account_id == input.to_account_id {
        return Err(AppError::Validation("Source and destination accounts must be different.".to_string()));
    }
    let from_acc = get_account(conn, &input.from_account_id)?;
    let to_acc = get_account(conn, &input.to_account_id)?;
    if from_acc.is_archived || to_acc.is_archived {
        return Err(AppError::Validation("Cannot transfer using an archived account.".to_string()));
    }

    let desc = if input.description.trim().is_empty() {
        format!("Transfer: {} → {}", from_acc.name, to_acc.name)
    } else {
        input.description.trim().to_string()
    };

    let transfer_id = Uuid::new_v4().to_string();
    let out_tx_id = Uuid::new_v4().to_string();
    let in_tx_id = Uuid::new_v4().to_string();
    let now = now_iso();
    let demo_flag = if is_demo { 1 } else { 0 };

    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO transfers (id, from_account_id, to_account_id, amount_minor, tx_date, description, notes, is_demo, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            transfer_id,
            input.from_account_id,
            input.to_account_id,
            input.amount_minor,
            input.tx_date,
            desc,
            input.notes,
            demo_flag,
            now
        ],
    )?;

    // Linked debit leg
    tx.execute(
        "INSERT INTO transactions (
            id, tx_type, account_id, category_id, transfer_id, amount_minor, currency, tx_date,
            description, notes, payment_method, tags_json, is_recurring, source_ref_type, source_ref_id,
            is_demo, created_at, updated_at
        ) VALUES (?1, 'transfer_out', ?2, NULL, ?3, ?4, ?5, ?6, ?7, ?8, 'bank_transfer', '[]', 0, 'transfer', ?3, ?9, ?10, ?10)",
        params![
            out_tx_id,
            input.from_account_id,
            transfer_id,
            input.amount_minor,
            from_acc.currency,
            input.tx_date,
            format!("{} (to {})", desc, to_acc.name),
            input.notes,
            demo_flag,
            now
        ],
    )?;

    // Linked credit leg
    tx.execute(
        "INSERT INTO transactions (
            id, tx_type, account_id, category_id, transfer_id, amount_minor, currency, tx_date,
            description, notes, payment_method, tags_json, is_recurring, source_ref_type, source_ref_id,
            is_demo, created_at, updated_at
        ) VALUES (?1, 'transfer_in', ?2, NULL, ?3, ?4, ?5, ?6, ?7, ?8, 'bank_transfer', '[]', 0, 'transfer', ?3, ?9, ?10, ?10)",
        params![
            in_tx_id,
            input.to_account_id,
            transfer_id,
            input.amount_minor,
            to_acc.currency,
            input.tx_date,
            format!("{} (from {})", desc, from_acc.name),
            input.notes,
            demo_flag,
            now
        ],
    )?;

    tx.execute(
        "UPDATE accounts SET current_balance_minor = current_balance_minor - ?1, updated_at = ?2 WHERE id = ?3",
        params![input.amount_minor, now, input.from_account_id],
    )?;
    tx.execute(
        "UPDATE accounts SET current_balance_minor = current_balance_minor + ?1, updated_at = ?2 WHERE id = ?3",
        params![input.amount_minor, now, input.to_account_id],
    )?;
    tx.commit()?;

    Ok(Transfer {
        id: transfer_id,
        from_account_id: input.from_account_id,
        from_account_name: Some(from_acc.name),
        to_account_id: input.to_account_id,
        to_account_name: Some(to_acc.name),
        amount_minor: input.amount_minor,
        tx_date: input.tx_date,
        description: desc,
        notes: input.notes,
        is_demo,
        created_at: now,
    })
}

pub fn list_transfers(conn: &Connection) -> AppResult<Vec<Transfer>> {
    let mut stmt = conn.prepare(
        "SELECT t.id, t.from_account_id, af.name, t.to_account_id, at.name,
                t.amount_minor, t.tx_date, t.description, t.notes, t.is_demo, t.created_at
         FROM transfers t
         JOIN accounts af ON af.id = t.from_account_id
         JOIN accounts at ON at.id = t.to_account_id
         ORDER BY t.tx_date DESC, t.created_at DESC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(Transfer {
            id: row.get(0)?,
            from_account_id: row.get(1)?,
            from_account_name: row.get(2)?,
            to_account_id: row.get(3)?,
            to_account_name: row.get(4)?,
            amount_minor: row.get(5)?,
            tx_date: row.get(6)?,
            description: row.get(7)?,
            notes: row.get(8)?,
            is_demo: row.get::<_, i64>(9)? != 0,
            created_at: row.get(10)?,
        })
    })?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

pub fn delete_transfer(conn: &mut Connection, transfer_id: &str) -> AppResult<()> {
    let (from_id, to_id, amount): (String, String, i64) = conn
        .query_row(
            "SELECT from_account_id, to_account_id, amount_minor FROM transfers WHERE id = ?1",
            [transfer_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|_| AppError::NotFound(format!("Transfer '{transfer_id}' not found")))?;

    let now = now_iso();
    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE accounts SET current_balance_minor = current_balance_minor + ?1, updated_at = ?2 WHERE id = ?3",
        params![amount, now, from_id],
    )?;
    tx.execute(
        "UPDATE accounts SET current_balance_minor = current_balance_minor - ?1, updated_at = ?2 WHERE id = ?3",
        params![amount, now, to_id],
    )?;
    tx.execute("DELETE FROM transfers WHERE id = ?1", [transfer_id])?;
    tx.commit()?;
    Ok(())
}

pub fn list_categories(conn: &Connection, kind: Option<&str>) -> AppResult<Vec<Category>> {
    let (sql, param): (&str, Vec<String>) = match kind {
        Some(k) => (
            "SELECT id, name, kind, color, icon, is_default, is_demo, created_at
             FROM categories WHERE kind = ?1 ORDER BY is_default DESC, name ASC",
            vec![k.to_string()],
        ),
        None => (
            "SELECT id, name, kind, color, icon, is_default, is_demo, created_at
             FROM categories ORDER BY kind ASC, is_default DESC, name ASC",
            vec![],
        ),
    };
    let mut stmt = conn.prepare(sql)?;
    let rows = if param.is_empty() {
        stmt.query_map([], map_category_row)?
    } else {
        stmt.query_map([&param[0]], map_category_row)?
    };
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

fn map_category_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Category> {
    Ok(Category {
        id: row.get(0)?,
        name: row.get(1)?,
        kind: row.get(2)?,
        color: row.get(3)?,
        icon: row.get(4)?,
        is_default: row.get::<_, i64>(5)? != 0,
        is_demo: row.get::<_, i64>(6)? != 0,
        created_at: row.get(7)?,
    })
}

pub fn create_category(conn: &Connection, input: CreateCategoryInput) -> AppResult<Category> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Category name is required.".to_string()));
    }
    if input.kind != "income" && input.kind != "expense" {
        return Err(AppError::Validation("Category kind must be 'income' or 'expense'.".to_string()));
    }
    let id = Uuid::new_v4().to_string();
    let now = now_iso();
    conn.execute(
        "INSERT INTO categories (id, name, kind, color, icon, is_default, is_demo, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, 0, ?6)",
        params![id, name, input.kind, input.color, input.icon, now],
    )?;
    conn.query_row(
        "SELECT id, name, kind, color, icon, is_default, is_demo, created_at FROM categories WHERE id = ?1",
        [&id],
        map_category_row,
    )
    .map_err(AppError::from)
}

pub fn delete_category(conn: &Connection, id: &str) -> AppResult<()> {
    let is_default: i64 = conn
        .query_row("SELECT is_default FROM categories WHERE id = ?1", [id], |r| r.get(0))
        .map_err(|_| AppError::NotFound(format!("Category '{id}' not found")))?;
    if is_default != 0 {
        return Err(AppError::Validation("Default categories cannot be deleted.".to_string()));
    }
    conn.execute("DELETE FROM categories WHERE id = ?1", [id])?;
    Ok(())
}
