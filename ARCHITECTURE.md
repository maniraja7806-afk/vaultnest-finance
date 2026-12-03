# VaultNest Architecture

## Overview

VaultNest is an offline-first Windows desktop application built on **Tauri 2** with a **Rust** backend and a **React 19 + TypeScript + Vite** frontend. All financial state lives in a local normalized **SQLite** database managed by Rust (`rusqlite` with bundled SQLite), ensuring deterministic integer minor-unit arithmetic and ACID transactional guarantees.

## Layered Architecture

```
+-------------------------------------------------------------------+
|                        React UI (Renderer)                        |
|  Pages (20 screens) -> UI Components -> Charts (Recharts)         |
|  Zustand Stores (App, Finance, Filter, Toast) -> Service Layer    |
+---------------------------------+---------------------------------+
                                  | Tauri IPC (`invoke`)
+---------------------------------v---------------------------------+
|                        Rust Core (src-tauri)                      |
|  commands/*  ->  services/*  ->  db/migrations + repositories     |
|  security (PIN hashing, path validation)  |  csv/json backup      |
+---------------------------------+---------------------------------+
                                  |
+---------------------------------v---------------------------------+
|                   Local SQLite Database (WAL)                     |
|   Windows AppData (`%APPDATA%/com.vaultnest.desktop/vaultnest.db`) |
+-------------------------------------------------------------------+
```

## Key Design Decisions

1. **Integer Minor Units Everywhere**: All monetary amounts are stored and computed as `i64` minor units (e.g., paise for INR, cents for USD/EUR/GBP). Formatting and parsing occur strictly at the UI boundary.
2. **Double-Entry Safe Transfers**: Transfers create a `transfers` record plus linked `transfer_out` and `transfer_in` rows in `transactions` inside a single SQLite `TRANSACTION`. Reporting queries exclude `transfer_out` and `transfer_in` from income and expense totals.
3. **Atomic Financial Mutations**: Creating, editing, or deleting a transaction, paying a bill, recording a debt payment, or performing a transfer runs inside a single database transaction that updates the affected `accounts.current_balance_minor` atomically.
4. **Demo Data Isolation**: Every seeded demo row carries `is_demo = 1`. Users can clear demo data cleanly without touching real records.
5. **Security & Privacy**: Zero external network calls by default. Optional PIN lock hashes the user PIN with a per-user random salt using SHA-256 (`salt:digest`) and verifies in Rust before unlocking sensitive state.
