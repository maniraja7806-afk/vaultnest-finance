# VaultNest – Personal Finance Management Suite

VaultNest is an offline-first Windows desktop personal finance management application built with **Tauri 2**, **Rust**, **SQLite**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Recharts**.

Designed for individuals, students, employees, and families, VaultNest defaults to **INR (₹)** with Indian numbering format (`12,34,567.89`) and supports **USD, EUR, GBP, JPY, AUD, CAD, SGD, and AED**.

---

## Screenshots

> Add genuine screenshots of your running Windows desktop build inside `docs/screenshots/` and link them below:
>
> - `docs/screenshots/dashboard.png` — Financial Overview Dashboard (dark navy & emerald theme)
> - `docs/screenshots/accounts-transfers.png` — Multi-Account Management & Linked Transfers
> - `docs/screenshots/budgets-goals.png` — Budget Progress & Savings Goals
> - `docs/screenshots/reports-analytics.png` — Interactive Cash Flow Analytics & PDF Export

---

## Key Features

- **Financial Overview Dashboard**: Real-time SQLite-calculated Total Balance, Income, Expenses, Net Savings, Savings Rate, Budget Utilization, Upcoming Bills, Recent Activity, Expense Distribution donut chart, and 6-month Income vs. Expense bar chart with preset (`Today`, `This Week`, `This Month`, `Last Month`, `Last 3 Months`, `This Year`) and custom date range filters.
- **Multi-Account Management & Transfers**: Manage Savings, Current, Bank, Cash Wallet, Digital Wallet, Credit Card, and Custom accounts. Inter-account transfers create linked `transfer_out` / `transfer_in` entries inside an atomic SQLite transaction without inflating income or expenses. Archived accounts retain full history.
- **Income & Expense Management**: Full CRUD with default and custom categories, payment methods, tags, receipt/document attachments, recurring schedules (`daily`, `weekly`, `monthly`, `quarterly`, `yearly`), search, multi-filter, sorting, and bulk operations.
- **Budget Planner**: Monthly, weekly, and custom-period budgets (overall or per-category) with automatic threshold alerts at **70%**, **90%**, and **100%** (transfers excluded).
- **Savings Goals**: Track goals with linked account transfers or earmarked allocations without double-counting expenses, plus contribution/withdrawal audit history.
- **Subscription Manager**: Track active/paused/cancelled subscriptions, upcoming renewal alerts, and estimated monthly & yearly costs.
- **Bills & Reminders**: Track due/overdue/paid bills, record payments (creating real account transactions and advancing recurring due dates), and view payment history.
- **Debt & Loan Manager**: Track borrowed money, lent funds, personal loans, education loans, and credit card balances separately from liquid account balances, with optional account reflection on repayment.
- **Reports & Analytics**: 12-month cash flow trends, category spending rankings, account breakdown, period-over-period comparison, and **CSV & PDF export**.
- **CSV Import & JSON Backup/Restore**: Column mapping, validation, duplicate detection, preview before saving, portable JSON snapshots, and atomic transactional restore with explicit confirmation.
- **Security & Privacy**: 100% local SQLite storage, zero external telemetry, optional salted SHA-256 PIN lock, and configurable inactivity auto-lock.
- **Demo Data Mode**: Optional labeled demo dataset (`is_demo = 1`) for exploration with one-click safe removal.

---

## Included Screens (20 Functional Views)

1. Welcome / Guided Onboarding (`OnboardingPage.tsx`)
2. Financial Overview Dashboard (`DashboardPage.tsx`)
3. Accounts (`AccountsPage.tsx`)
4. Account Details (`AccountDetailsPage.tsx`)
5. Transactions Ledger (`TransactionsPage.tsx`)
6. Add / Edit Transaction (`TransactionFormPage.tsx`)
7. Income Management (`IncomeExpensesPage.tsx`)
8. Expense Management (`IncomeExpensesPage.tsx`)
9. Categories (`CategoriesPage.tsx`)
10. Budgets (`BudgetsPage.tsx`)
11. Savings Goals (`GoalsPage.tsx`)
12. Subscriptions (`SubscriptionsPage.tsx`)
13. Bills & Reminders (`BillsPage.tsx`)
14. Debt & Loans (`DebtsPage.tsx`)
15. Reports & Analytics (`ReportsPage.tsx`)
16. Import Transactions CSV (`ImportPage.tsx`)
17. Notifications Center (`NotificationsPage.tsx`)
18. Settings (`SettingsPage.tsx`)
19. Backup & Restore (`BackupPage.tsx`)
20. About VaultNest (`AboutPage.tsx`)

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Desktop Runtime | Tauri 2 (Rust) |
| Database | Bundled SQLite (`rusqlite` with WAL mode & versioned migrations) |
| Frontend | React 19, TypeScript, Vite |
| Styling & Motion | Tailwind CSS v4, Framer Motion, Lucide Icons |
| Charts & Export | Recharts, jsPDF + jspdf-autotable, Rust `csv` crate |
| State Management | Zustand |
| Testing | Vitest, React Testing Library, Rust `#[cfg(test)]` suite |

---

## Project Structure

```text
vaultnest/
├── src/
│   ├── components/
│   │   ├── layout/          # Sidebar, Topbar
│   │   ├── security/        # PinLockScreen
│   │   └── ui/              # Button, Card, Input, Select, Modal, ConfirmDialog, Badge, Toast, ProgressBar
│   ├── hooks/               # useAutoLock
│   ├── layouts/             # AppShell
│   ├── pages/               # All 20 functional screens
│   ├── services/            # Tauri IPC API, CSV parser, PDF report exporter
│   ├── stores/              # Zustand global application store
│   ├── types/               # TypeScript domain models
│   └── utils/               # Integer minor-unit currency formatting/parsing & date utilities
├── src-tauri/
│   ├── icons/               # Windows .ico and PNG icons
│   ├── capabilities/        # Tauri 2 desktop permissions
│   └── src/
│       ├── commands/        # Tauri #[tauri::command] handlers
│       ├── db/              # SQLite connection manager & versioned migrations
│       ├── services/        # Core financial engine (accounts, transactions, planning, analytics, data_io)
│       ├── error.rs         # Unified serializable AppError
│       ├── models.rs        # Serde domain structs & DTOs
│       ├── security.rs      # Salted SHA-256 PIN hashing & safe receipt attachment handling
│       └── tests.rs         # Rust SQLite financial accuracy integration tests
├── tests/                   # Vitest + React Testing Library unit & UI tests
├── ARCHITECTURE.md
├── DATABASE_SCHEMA.md
├── TESTING.md
├── DEVELOPMENT_STATUS.md
└── CHANGELOG.md
```

---

## Financial Accuracy Guarantees

1. All monetary amounts are stored and computed in **integer minor units (`i64`)** (e.g., paise for INR) to eliminate floating-point rounding drift.
2. Income increases and expenses decrease the selected account balance atomically inside SQLite transactions.
3. Account transfers debit the source account and credit the destination account equally without inflating income, expenses, or budgets.
4. Editing or deleting a transaction or transfer recalculates all affected account balances accurately.
5. Archived accounts retain full historical transaction records while rejecting new entries.
6. Savings goal transfers between owned accounts do not double-count spending.

See [ARCHITECTURE.md](./ARCHITECTURE.md) and [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) for the full design and 16-table SQLite schema.

---

## Development Setup & Installation

### Prerequisites

- **Windows 10/11** with **Microsoft Edge WebView2 Runtime**
- **Node.js 20+** and **npm**
- **Rust & Cargo** (`x86_64-pc-windows-msvc`) + **Visual Studio C++ Build Tools**

### Clone & Install

```powershell
git clone https://github.com/maniraja7806-afk/vaultnest-finance.git
cd vaultnest-finance
npm install
```

### Run Frontend Development Server

```powershell
npm run dev
```

### Run Full Tauri Desktop App in Dev Mode

```powershell
npm run tauri dev
```

### Build Windows Installer (`.exe` / `.msi`)

```powershell
npm run build
npm run tauri build
```

Generated installers will appear under `src-tauri/target/release/bundle/nsis/` and `src-tauri/target/release/bundle/msi/`.

> **Windows Smart App Control Note**: On Windows 11 machines with Smart App Control in Enforcement mode (`VerifiedAndReputablePolicyState = 1`), unsigned local Cargo build scripts (`build_script_build.exe`) and newly compiled unsigned binaries are blocked by Windows (`os error 4551`). Running `cargo test` or `npm run tauri build` requires building on a machine where developer builds are permitted (Smart App Control off/evaluation mode or signed CI pipeline).

---

## Testing

```powershell
# Frontend unit & React UI tests (Vitest + React Testing Library)
npm test

# Rust backend financial & SQLite integration tests
cd src-tauri
cargo test
```

See [TESTING.md](./TESTING.md) for detailed test coverage.

---

## Backup & Restore Guide

1. Open **Backup & Restore** from the sidebar.
2. Click **Export Backup File** (or configure a local backup folder and click **Save Snapshot Here**) to create a complete `.json` snapshot.
3. To restore, click **Choose Backup JSON**, review the confirmation dialog, and confirm to restore atomically inside a SQLite transaction.

---

## Privacy & Security Notes

- All financial records, attachments, and settings remain strictly on your local machine under `%APPDATA%\com.vaultnest.desktop\`.
- VaultNest makes zero external network requests and contains no banking credentials or bank-scraping integrations.
- Enabling a PIN hashes your PIN locally using a per-user 16-byte random salt and SHA-256 (`salt:digest`). Note that SQLite storage itself relies on OS user-account file permissions rather than full-database SQLCipher encryption.

---

## Known Limitations

- Currency conversion rates between multi-currency accounts are not fetched from external FX APIs (offline-first design); amounts display using your configured display currency formatting.
- Receipt attachment preview references local OS paths rather than an embedded PDF viewer.

## Future Enhancements

- Optional SQLCipher encrypted database file support
- Multi-currency exchange rate table
- Split transactions across multiple categories
- Scheduled automatic background OS backups

## Contribution Guidelines

1. Fork or branch cleanly from `main`.
2. Keep monetary arithmetic strictly in integer minor units (`i64`).
3. Add Rust integration tests in `src-tauri/src/tests.rs` and Vitest tests in `tests/` for any new financial rule.
4. Run `npm run build`, `npm test`, and `cargo test` before opening a pull request.

## License

MIT License.
