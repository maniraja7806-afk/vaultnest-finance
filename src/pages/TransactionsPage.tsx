import * as React from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  Filter,
  Paperclip,
  Pencil,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import { api, saveTextWithDialog } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import type { Transaction, TransactionFilter } from "@/types/finance";
import { formatMinorCurrency, parseToMinorUnits } from "@/utils/currency";
import { formatDisplayDate } from "@/utils/date";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/Input";
import { ConfirmDialog } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function TransactionsPage() {
  const {
    accounts,
    categories,
    settings,
    globalSearch,
    setGlobalSearch,
    navigate,
    refreshAll,
  } = useVaultStore();

  const [txType, setTxType] = React.useState("all");
  const [categoryId, setCategoryId] = React.useState("all");
  const [accountId, setAccountId] = React.useState("all");
  const [paymentMethod, setPaymentMethod] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [minAmt, setMinAmt] = React.useState("");
  const [maxAmt, setMaxAmt] = React.useState("");
  const [tagFilter, setTagFilter] = React.useState("");
  const [sortBy, setSortBy] = React.useState<"newest" | "oldest" | "highest" | "lowest">("newest");

  const [rows, setRows] = React.useState<Transaction[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [bulkCatId, setBulkCatId] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<Transaction | null>(null);
  const [bulkConfirmOpen, setBulkConfirmOpen] = React.useState(false);

  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const dateFmt = settings?.dateFormat ?? "DD MMM YYYY";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const buildFilter = React.useCallback((): TransactionFilter => {
    return {
      search: globalSearch.trim() || undefined,
      txType: txType as TransactionFilter["txType"],
      categoryId,
      accountId,
      paymentMethod: paymentMethod as TransactionFilter["paymentMethod"],
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      minAmountMinor: minAmt ? parseToMinorUnits(minAmt, currency) ?? undefined : undefined,
      maxAmountMinor: maxAmt ? parseToMinorUnits(maxAmt, currency) ?? undefined : undefined,
      tag: tagFilter.trim() || undefined,
      sortBy,
      limit: 500,
    };
  }, [globalSearch, txType, categoryId, accountId, paymentMethod, startDate, endDate, minAmt, maxAmt, tagFilter, sortBy, currency]);

  const fetchFiltered = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listTransactions(buildFilter());
      setRows(data);
    } catch (err) {
      toastError("Failed to load transactions", String(err));
    } finally {
      setLoading(false);
    }
  }, [buildFilter]);

  React.useEffect(() => {
    fetchFiltered();
  }, [fetchFiltered]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    if (selectedIds.length === rows.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rows.map((r) => r.id));
    }
  };

  const handleDeleteSingle = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteTransaction(deleteTarget.id);
      toastSuccess("Transaction deleted", "Account balance recalculated accurately.");
      setDeleteTarget(null);
      await refreshAll();
      await fetchFiltered();
    } catch (err) {
      toastError("Delete failed", String(err));
    }
  };

  const handleBulkDelete = async () => {
    try {
      const count = await api.bulkDeleteTransactions(selectedIds);
      toastSuccess("Bulk delete completed", `Removed ${count} transaction(s) and updated balances.`);
      setSelectedIds([]);
      setBulkConfirmOpen(false);
      await refreshAll();
      await fetchFiltered();
    } catch (err) {
      toastError("Bulk delete failed", String(err));
    }
  };

  const handleBulkCategorize = async () => {
    if (!bulkCatId) return;
    try {
      const count = await api.bulkUpdateCategory(selectedIds, bulkCatId);
      toastSuccess("Categories updated", `Updated ${count} transaction(s).`);
      setSelectedIds([]);
      setBulkCatId("");
      await refreshAll();
      await fetchFiltered();
    } catch (err) {
      toastError("Update failed", String(err));
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await api.exportCsv(buildFilter());
      const saved = await saveTextWithDialog("vaultnest-transactions.csv", csv, "CSV File", ["csv"]);
      if (saved) toastSuccess("CSV Exported", "Filtered transactions saved to CSV.");
    } catch (err) {
      toastError("Export failed", String(err));
    }
  };

  const resetFilters = () => {
    setGlobalSearch("");
    setTxType("all");
    setCategoryId("all");
    setAccountId("all");
    setPaymentMethod("all");
    setStartDate("");
    setEndDate("");
    setMinAmt("");
    setMaxAmt("");
    setTagFilter("");
    setSortBy("newest");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Transactions</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Search, filter, bulk edit, and export your full ledger ({rows.length} shown)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Button size="sm" onClick={() => navigate("transaction-form", { editTx: null })}>
            <Plus className="h-4 w-4" /> Add Transaction
          </Button>
        </div>
      </div>

      {/* Filters Panel */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
            <Filter className="h-3.5 w-3.5 text-emerald-400" /> Filters & Sorting
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs text-emerald-400 hover:underline cursor-pointer"
          >
            Reset All
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select value={txType} onChange={(e) => setTxType(e.target.value)} aria-label="Filter by type">
            <option value="all">All Types</option>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
            <option value="transfer">Transfers</option>
          </Select>

          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Filter by category">
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.kind})
              </option>
            ))}
          </Select>

          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} aria-label="Filter by account">
            <option value="all">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>

          <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} aria-label="Filter by payment method">
            <option value="all">All Payment Methods</option>
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
            <option value="debit_card">Debit Card</option>
            <option value="credit_card">Credit Card</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="net_banking">Net Banking</option>
            <option value="wallet">Digital Wallet</option>
            <option value="other">Other</option>
          </Select>

          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "highest" | "lowest")}
            aria-label="Sort transactions"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
            <option value="highest">Sort: Highest Amount</option>
            <option value="lowest">Sort: Lowest Amount</option>
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-label="Start date" />
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} aria-label="End date" />
          <Input
            type="text"
            inputMode="decimal"
            value={minAmt}
            onChange={(e) => setMinAmt(e.target.value)}
            placeholder="Min amount"
          />
          <Input
            type="text"
            inputMode="decimal"
            value={maxAmt}
            onChange={(e) => setMaxAmt(e.target.value)}
            placeholder="Max amount"
          />
          <Input
            type="text"
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            placeholder="Filter by tag..."
          />
        </div>
      </Card>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
          <span className="text-xs font-semibold text-emerald-300">
            {selectedIds.length} transaction(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={bulkCatId}
              onChange={(e) => setBulkCatId(e.target.value)}
              className="h-8 w-44 py-1 text-xs"
            >
              <option value="">Assign category...</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Button size="sm" variant="secondary" onClick={handleBulkCategorize} disabled={!bulkCatId}>
              Apply
            </Button>
            <Button size="sm" variant="danger" onClick={() => setBulkConfirmOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" /> Delete Selected
            </Button>
          </div>
        </Card>
      )}

      {/* Transactions Table */}
      {loading && rows.length === 0 ? (
        <Card className="p-8 text-center text-xs text-[var(--foreground-muted)]">Loading transactions...</Card>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="h-6 w-6" />}
          title="No matching transactions"
          description="Try widening your search filters or record a new income or expense entry."
          actionLabel="Record Transaction"
          onAction={() => navigate("transaction-form", { editTx: null })}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--background-elevated)] text-[var(--foreground-muted)]">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === rows.length && rows.length > 0}
                      onChange={toggleAll}
                      aria-label="Select all transactions"
                    />
                  </th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Account</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {rows.map((tx) => {
                  const isInc = tx.txType === "income" || tx.txType === "transfer_in";
                  const isTr = tx.txType === "transfer_in" || tx.txType === "transfer_out";
                  return (
                    <tr key={tx.id} className="hover:bg-[var(--card-hover)] transition-colors">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(tx.id)}
                          onChange={() => toggleSelect(tx.id)}
                          aria-label={`Select ${tx.description}`}
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--foreground-muted)]">
                        {formatDisplayDate(tx.txDate, dateFmt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                              isTr
                                ? "bg-sky-500/15 text-sky-400"
                                : isInc
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-rose-500/15 text-rose-400"
                            }`}
                          >
                            {isTr ? (
                              <ArrowLeftRight className="h-3.5 w-3.5" />
                            ) : isInc ? (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div>
                            <div className="flex items-center gap-1.5 font-medium text-[var(--foreground)]">
                              <span>{tx.description}</span>
                              {tx.isRecurring && <Repeat className="h-3 w-3 text-emerald-400" />}
                              {(tx.attachments?.length ?? 0) > 0 && <Paperclip className="h-3 w-3 text-sky-400" />}
                              {tx.isDemo && <Badge variant="warning">Demo</Badge>}
                            </div>
                            {tx.tags.length > 0 && (
                              <div className="mt-0.5 flex flex-wrap gap-1">
                                {tx.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-400"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {isTr ? (
                          <Badge variant="info">Transfer</Badge>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[var(--foreground-muted)]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: tx.categoryColor ?? "#64748b" }}
                            />
                            {tx.categoryName ?? "Uncategorized"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[var(--foreground-muted)]">{tx.accountName}</td>
                      <td
                        className={`px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                          isTr ? "text-sky-400" : isInc ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {isInc ? "+" : "-"}
                        {fmt(tx.amountMinor)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {!isTr && (
                          <button
                            type="button"
                            onClick={() => navigate("transaction-form", { editTx: tx })}
                            aria-label={`Edit ${tx.description}`}
                            className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-[var(--background-elevated)] hover:text-[var(--foreground)] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(tx)}
                          aria-label={`Delete ${tx.description}`}
                          className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteSingle}
        title="Delete Transaction"
        message={
          deleteTarget?.transferId
            ? "Deleting a transfer leg removes both linked debit and credit entries and restores both account balances."
            : `Delete "${deleteTarget?.description}"? Your account balance will be automatically recalculated.`
        }
        confirmLabel="Delete"
      />

      <ConfirmDialog
        open={bulkConfirmOpen}
        onClose={() => setBulkConfirmOpen(false)}
        onConfirm={handleBulkDelete}
        title="Bulk Delete Transactions"
        message={`Delete ${selectedIds.length} selected transaction(s)? Affected account balances will be recalculated.`}
        confirmLabel="Delete All"
      />
    </div>
  );
}
