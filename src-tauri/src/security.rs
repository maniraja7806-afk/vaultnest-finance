use rand::RngCore;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

use crate::error::{AppError, AppResult};

pub fn hash_pin(pin: &str) -> AppResult<String> {
    let trimmed = pin.trim();
    if trimmed.len() < 4 || trimmed.len() > 12 || !trimmed.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::Validation(
            "PIN must be 4 to 12 numeric digits.".to_string(),
        ));
    }
    let mut salt = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut salt);
    let salt_hex: String = salt.iter().map(|b| format!("{b:02x}")).collect();
    let digest = compute_digest(&salt_hex, trimmed);
    Ok(format!("{salt_hex}:{digest}"))
}

pub fn verify_pin(pin: &str, stored_hash: &str) -> bool {
    let Some((salt_hex, expected)) = stored_hash.split_once(':') else {
        return false;
    };
    let actual = compute_digest(salt_hex, pin.trim());
    constant_time_eq(actual.as_bytes(), expected.as_bytes())
}

fn compute_digest(salt_hex: &str, pin: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(salt_hex.as_bytes());
    hasher.update(b":");
    hasher.update(pin.as_bytes());
    let result = hasher.finalize();
    result.iter().map(|b| format!("{b:02x}")).collect()
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn copy_attachment_safely(source_path: &str, attachments_dir: &Path) -> AppResult<(String, String, String, i64)> {
    let src = PathBuf::from(source_path);
    if !src.exists() || !src.is_file() {
        return Err(AppError::Validation("Selected attachment file does not exist.".to_string()));
    }
    let metadata = fs::metadata(&src)?;
    if metadata.len() > 15 * 1024 * 1024 {
        return Err(AppError::Validation("Attachment file exceeds 15 MB limit.".to_string()));
    }
    fs::create_dir_all(attachments_dir)?;

    let raw_name = src
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("receipt")
        .to_string();
    let safe_name: String = raw_name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let stored_name = format!("{}_{}", Uuid::new_v4(), safe_name);
    let dest = attachments_dir.join(&stored_name);
    fs::copy(&src, &dest)?;

    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "pdf" => "application/pdf",
        "txt" | "csv" => "text/plain",
        _ => "application/octet-stream",
    }
    .to_string();

    Ok((
        raw_name,
        dest.to_string_lossy().to_string(),
        mime,
        metadata.len() as i64,
    ))
}
