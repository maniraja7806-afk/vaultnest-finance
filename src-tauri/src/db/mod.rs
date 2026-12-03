pub mod migrations;

use rusqlite::Connection;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use crate::error::AppResult;

pub struct DbState {
    pub conn: Mutex<Connection>,
    pub db_path: PathBuf,
    pub app_dir: PathBuf,
}

impl DbState {
    pub fn open_at(app_dir: PathBuf) -> AppResult<Self> {
        fs::create_dir_all(&app_dir)?;
        let db_path = app_dir.join("vaultnest.db");
        let conn = Connection::open(&db_path)?;
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL;")?;
        migrations::run_migrations(&conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
            db_path,
            app_dir,
        })
    }

    #[cfg(test)]
    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")?;
        migrations::run_migrations(&conn)?;
        let temp_dir = std::env::temp_dir().join(format!("vaultnest_test_{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&temp_dir)?;
        Ok(Self {
            conn: Mutex::new(conn),
            db_path: temp_dir.join("memory.db"),
            app_dir: temp_dir,
        })
    }
}

pub fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339()
}
