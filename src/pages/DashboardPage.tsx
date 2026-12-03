import * as React from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Calendar,
  PiggyBank,
  Plus,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useVaultStore } from "@/stores/useVaultStore";
import type { DateRangePreset } from "@/types/finance";
import { formatMinorCurrency } from "@/utils/currency";
import { daysUntil, formatDisplayDate } from "@/utils/date";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState } from "@/components/ui/EmptyState";

const PRESET_OPTIONS: Array<{ id: DateRangePreset; label: string }> = [
  { id: "today", label: "Today" },
  { id: "this_week", label: "This Week" },
  { id: "this_month", label: "This Month" },
  { id: "last_month", label: "Last Month" },
  { id: "last_3_months", label: "Last 3 Months" },
  { id: "this_year", label: "This Year" },
  { id: "custom", label: "Custom" },
];

export function DashboardPage() {
  const {
    dashboard,
    settings,
    datePreset,
    customStartDate,
    customEndDate,
    setDateRange,
    navigate,
    accounts,
  } = useVaultStore();

  const [localStart, setLocalStart] = React.useState(customStartDate);
  const [localEnd, setLocalEnd] = React.useState(customEndDate);

  React.useEffect(() => {
    setLocalStart(customStartDate);
    setLocalEnd(customEndDate);
  }, [customStartDate, customEndDate]);

  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const dateFmt = settings?.dateFormat ?? "DD MMM YYYY";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const summary = dashboard ?? {
    totalBalanceMinor: 0,
    totalIncomeMinor: 0,
    totalExpensesMinor: 0,
    savingsAmountMinor: 0,
    savingsRatePercent: 0,
    budgetAllocatedMinor: 0,
    budgetSpentMinor: 0,
    budgetUtilizationPercent: 0,
    upcomingBills: [],
    recentTransactions: [],
    expenseDistribution: [],
    monthlySeries: [],
    accountBalances: [],
  };

  const chartSeries = summary.monthlySeries.map((m) => ({
    name: m.label,
    Income: Math.round(m.incomeMinor / 100),
    Expenses: Math.round(m.expenseMinor / 100),
  }));

  return (
    <div className="space-y-6">
      {/* Header + Date Filters */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--foreground)]">
            Financial Overview
          </h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Live balances and cash flow computed from your local SQLite ledger ({formatDisplayDate(customStartDate, dateFmt)} – {formatDisplayDate(customEndDate, dateFmt)})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PRESET_OPTIONS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setDateRange(p.id)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                datePreset === p.id
                  ? "bg-emerald-500 text-slate-950 font-semibold"
                  : "border border-[var(--border)] bg-[var(--card)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {datePreset === "custom" && (
        <Card className="p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--foreground-muted)] mb-1">
                From
              </label>
              <input
                type="date"
                value={localStart}
                onChange={(e) => setLocalStart(e.target.value)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 py-1.5 text-xs text-[var(--foreground)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--foreground-muted)] mb-1">
                To
              </label>
              <input
                type="date"
                value={localEnd}
                onChange={(e) => setLocalEnd(e.target.value)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 py-1.5 text-xs text-[var(--foreground)]"
              />
            </div>
            <Button size="sm" onClick={() => setDateRange("custom", localStart, localEnd)}>
              Apply Range
            </Button>
          </div>
        </Card>
      )}

      {accounts.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title="No accounts yet"
          description="Create your first bank, cash, or digital wallet account to start tracking balances, budgets, and reports."
          actionLabel="Create First Account"
          onAction={() => navigate("accounts")}
        />
      ) : (
        <>
          {/* KPI Summary Row */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--foreground-muted)]">Total Balance</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                  <Wallet className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold tabular-nums text-[var(--foreground)]">
                {fmt(summary.totalBalanceMinor)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--foreground-subtle)]">
                Across {summary.accountBalances.length} active account(s)
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--foreground-muted)]">Total Income</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                  <TrendingUp className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold tabular-nums text-emerald-400">
                {fmt(summary.totalIncomeMinor)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--foreground-subtle)]">Excludes transfers</div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--foreground-muted)]">Total Expenses</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                  <TrendingDown className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold tabular-nums text-rose-400">
                {fmt(summary.totalExpensesMinor)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--foreground-subtle)]">Selected period</div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--foreground-muted)]">Net Savings</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                  <PiggyBank className="h-4 w-4" />
                </span>
              </div>
              <div
                className={`mt-3 text-2xl font-bold tabular-nums ${
                  summary.savingsAmountMinor >= 0 ? "text-sky-400" : "text-rose-400"
                }`}
              >
                {fmt(summary.savingsAmountMinor)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--foreground-subtle)]">
                Savings rate:{" "}
                <span className="font-semibold text-[var(--foreground)]">
                  {summary.savingsRatePercent.toFixed(1)}%
                </span>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--foreground-muted)]">Budget Utilization</span>
                <Badge
                  variant={
                    summary.budgetUtilizationPercent >= 90
                      ? "danger"
                      : summary.budgetUtilizationPercent >= 70
                      ? "warning"
                      : "emerald"
                  }
                >
                  {summary.budgetUtilizationPercent.toFixed(0)}%
                </Badge>
              </div>
              <div className="mt-3 text-lg font-bold tabular-nums text-[var(--foreground)]">
                {fmt(summary.budgetSpentMinor)}
              </div>
              <ProgressBar value={summary.budgetUtilizationPercent} className="mt-2.5" />
              <div className="mt-1.5 text-[11px] text-[var(--foreground-subtle)]">
                of {fmt(summary.budgetAllocatedMinor)} allocated
              </div>
            </Card>
          </div>

          {/* Charts Row */}
          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <div>
                  <CardTitle>Monthly Income vs. Expenses</CardTitle>
                  <p className="text-xs text-[var(--foreground-muted)] mt-0.5">
                    6-month cash flow comparison (in {currency})
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => navigate("reports")}>
                  Full Analytics
                </Button>
              </CardHeader>
              <CardContent>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} />
                      <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          borderColor: "#334155",
                          borderRadius: "10px",
                          fontSize: "12px",
                          color: "#f8fafc",
                        }}
                      />
                      <Bar dataKey="Income" fill="#10b981" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Expenses" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Expense Distribution</CardTitle>
                  <p className="text-xs text-[var(--foreground-muted)] mt-0.5">
                    Category share in selected range
                  </p>
                </div>
              </CardHeader>
              <CardContent>
                {summary.expenseDistribution.length === 0 ? (
                  <div className="flex h-72 items-center justify-center text-xs text-[var(--foreground-subtle)]">
                    No expenses recorded in this period.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="h-48 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={summary.expenseDistribution}
                            dataKey="amountMinor"
                            nameKey="categoryName"
                            innerRadius={48}
                            outerRadius={76}
                            paddingAngle={3}
                          >
                            {summary.expenseDistribution.map((slice, idx) => (
                              <Cell key={slice.categoryId ?? idx} fill={slice.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(val) => fmt(Number(val))}
                            contentStyle={{
                              backgroundColor: "#0f172a",
                              borderColor: "#334155",
                              borderRadius: "10px",
                              fontSize: "12px",
                              color: "#f8fafc",
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                      {summary.expenseDistribution.slice(0, 6).map((s, idx) => (
                        <div key={s.categoryId ?? idx} className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-2 truncate">
                            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                            <span className="truncate text-[var(--foreground-muted)]">{s.categoryName}</span>
                          </span>
                          <span className="tabular-nums font-medium text-[var(--foreground)]">
                            {s.percent.toFixed(1)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Bottom Row: Recent Transactions, Upcoming Bills, Account Balances */}
          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Recent Financial Activity</CardTitle>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => navigate("transactions")}
                  >
                    View All
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => navigate("transaction-form", { editTx: null })}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {summary.recentTransactions.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[var(--foreground-subtle)]">
                    No transactions in this date range.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {summary.recentTransactions.map((tx) => {
                      const isInc = tx.txType === "income" || tx.txType === "transfer_in";
                      const isTransfer = tx.txType === "transfer_in" || tx.txType === "transfer_out";
                      return (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                isTransfer
                                  ? "bg-sky-500/15 text-sky-400"
                                  : isInc
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : "bg-rose-500/15 text-rose-400"
                              }`}
                            >
                              {isTransfer ? (
                                <ArrowLeftRight className="h-4 w-4" />
                              ) : isInc ? (
                                <ArrowDownLeft className="h-4 w-4" />
                              ) : (
                                <ArrowUpRight className="h-4 w-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-medium text-[var(--foreground)]">
                                  {tx.description}
                                </span>
                                {tx.isDemo && <Badge variant="warning">Demo</Badge>}
                              </div>
                              <div className="text-[11px] text-[var(--foreground-muted)]">
                                {tx.categoryName ?? (isTransfer ? "Transfer" : "Uncategorized")} • {tx.accountName} •{" "}
                                {formatDisplayDate(tx.txDate, dateFmt)}
                              </div>
                            </div>
                          </div>
                          <div
                            className={`text-sm font-semibold tabular-nums shrink-0 ${
                              isTransfer
                                ? "text-sky-400"
                                : isInc
                                ? "text-emerald-400"
                                : "text-rose-400"
                            }`}
                          >
                            {isInc ? "+" : "-"}
                            {fmt(tx.amountMinor)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="space-y-5">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-amber-400" />
                    Upcoming Bills
                  </CardTitle>
                  <Button size="sm" variant="ghost" onClick={() => navigate("bills")}>
                    Manage
                  </Button>
                </CardHeader>
                <CardContent>
                  {summary.upcomingBills.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--foreground-subtle)]">
                      All bills are paid or none scheduled.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {summary.upcomingBills.map((b) => {
                        const d = daysUntil(b.dueDate);
                        return (
                          <div
                            key={b.id}
                            className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--background-elevated)] px-3 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-medium text-[var(--foreground)]">
                                {b.name}
                              </div>
                              <div className="flex items-center gap-1 text-[11px] text-[var(--foreground-muted)]">
                                <Calendar className="h-3 w-3" />
                                <span>{formatDisplayDate(b.dueDate, dateFmt)}</span>
                                {d < 0 && <Badge variant="danger">Overdue</Badge>}
                              </div>
                            </div>
                            <span className="text-xs font-semibold tabular-nums text-[var(--foreground)]">
                              {fmt(b.amountMinor)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Account Balances</CardTitle>
                  <Button size="sm" variant="ghost" onClick={() => navigate("accounts")}>
                    Accounts
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {summary.accountBalances.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => navigate("account-details", { accountId: a.id })}
                      className="flex w-full items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--background-elevated)] px-3 py-2 text-left hover:bg-[var(--card-hover)] cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: a.color }}
                        />
                        <span className="truncate text-xs font-medium text-[var(--foreground)]">
                          {a.name}
                        </span>
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-[var(--foreground)]">
                        {fmt(a.balanceMinor)}
                      </span>
                    </button>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
