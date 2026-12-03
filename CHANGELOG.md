# Changelog

## [1.0.0] - 2026-12-03

### Added
- Initial release of **VaultNest – Personal Finance Management Suite** (Tauri 2 + Rust + SQLite + React + TypeScript).
- 16-table normalized SQLite schema with versioned migrations and WAL mode.
- Integer minor-unit (`i64`) financial calculation engine in Rust.
- All 20 functional desktop screens: Onboarding, Dashboard, Accounts, Account Details, Transactions, Add/Edit Transaction, Income, Expenses, Categories, Budgets, Savings Goals, Subscriptions, Bills & Reminders, Debt & Loans, Reports & Analytics (CSV/PDF export), CSV Import, Notifications Center, Settings, Backup & Restore, and About VaultNest.
- Optional salted SHA-256 PIN lock with configurable inactivity auto-lock.
- Optional labeled Demo Data mode with safe one-click removal.
- Automated Vitest + React Testing Library and Rust integration test suites.
