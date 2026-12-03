import { Plus, Repeat, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import { formatMinorCurrency } from "@/utils/currency";
import { formatDisplayDate } from "@/utils/date";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function IncomeExpensesPage({ kind }: { kind: "income" | "expense" }) {
  const { transactions, categories, settings, navigate, refreshAll } = useVaultStore();
  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const dateFmt = settings?.dateFormat ?? "DD MMM YYYY";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const items = transactions.filter((t) => t.txType === kind);
  const totalMinor = items.reduce((s, t) => s + t.amountMinor, 0);
  const recurringCount = items.filter((t) => t.isRecurring).length;

  const byCategory = categories
    .filter((c) => c.kind === kind)
    .map((c) => {
      const catTotal = items
        .filter((t) => t.categoryId === c.id)
        .reduce((s, t) => s + t.amountMinor, 0);
      return { ...c, totalMinor: catTotal };
    })
    .filter((c) => c.totalMinor > 0)
    .sort((a, b) => b.totalMinor - a.totalMinor);

  const handleDelete = async (id: string) => {
    try {
      await api.deleteTransaction(id);
      toastSuccess("Deleted", "Entry removed and account balance updated.");
      await refreshAll();
    } catch (err) {
      toastError("Delete failed", String(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">
            {kind === "income" ? "Income Management" : "Expense Management"}
          </h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            {kind === "income"
              ? "Track salary, freelancing, investments, scholarships, and other inflows"
              : "Monitor categorical spending, tags, receipts, and recurring charges"}
          </p>
        </div>
        <Button size="sm" onClick={() => navigate("transaction-form", { editTx: null })}>
          <Plus className="h-4 w-4" />
          Add {kind === "income" ? "Income" : "Expense"}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--foreground-muted)]">
              Total {kind === "income" ? "Income" : "Expenses"}
            </span>
            {kind === "income" ? (
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            ) : (
              <TrendingDown className="h-4 w-4 text-rose-400" />
            )}
          </div>
          <div
            className={`mt-2 text-2xl font-bold tabular-nums ${
              kind === "income" ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {fmt(totalMinor)}
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-[var(--foreground-muted)]">Recorded Entries</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[var(--foreground)]">
            {items.length}
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-[var(--foreground-muted)]">Recurring Schedules</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[var(--foreground)]">
            {recurringCount}
          </div>
        </Card>
      </div>

      {byCategory.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Category Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {byCategory.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--background-elevated)] p-3.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                    <span className="text-xs font-medium text-[var(--foreground)]">{c.name}</span>
                  </div>
                  <div className="mt-2 text-base font-bold tabular-nums text-[var(--foreground)]">
                    {fmt(c.totalMinor)}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={kind === "income" ? <TrendingUp className="h-6 w-6" /> : <TrendingDown className="h-6 w-6" />}
          title={`No ${kind} entries yet`}
          description={`Start recording your ${kind} entries to populate reports and account cash flows.`}
          actionLabel={`Add ${kind === "income" ? "Income" : "Expense"}`}
          onAction={() => navigate("transaction-form", { editTx: null })}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{kind === "income" ? "Income History" : "Expense History"}</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border)]">
            {items.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-[var(--foreground)]">
                      {tx.description}
                    </span>
                    {tx.isRecurring && (
                      <Badge variant="emerald">
                        <Repeat className="h-3 w-3" /> {tx.recurrenceRule}
                      </Badge>
                    )}
                    {tx.isDemo && <Badge variant="warning">Demo</Badge>}
                  </div>
                  <div className="text-[11px] text-[var(--foreground-muted)]">
                    {tx.categoryName ?? "Uncategorized"} • {tx.accountName} •{" "}
                    {formatDisplayDate(tx.txDate, dateFmt)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`text-sm font-semibold tabular-nums ${
                      kind === "income" ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {kind === "income" ? "+" : "-"}
                    {fmt(tx.amountMinor)}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => navigate("transaction-form", { editTx: tx })}
                  >
                    Edit
                  </Button>
                  <button
                    type="button"
                    onClick={() => handleDelete(tx.id)}
                    aria-label={`Delete ${tx.description}`}
                    className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
