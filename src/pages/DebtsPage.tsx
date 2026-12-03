import * as React from "react";
import { CheckCircle2, History, Plus, Scale, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import type { Debt, DebtPayment } from "@/types/finance";
import { formatMinorCurrency, parseToMinorUnits } from "@/utils/currency";
import { formatDisplayDate, todayIso } from "@/utils/date";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Modal } from "@/components/ui/Modal";
import { Input, Label, Select } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function DebtsPage() {
  const { debts, accounts, settings, refreshAll } = useVaultStore();
  const activeAccounts = accounts.filter((a) => !a.isArchived);

  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const dateFmt = settings?.dateFormat ?? "DD MMM YYYY";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [debtType, setDebtType] = React.useState("personal_loan");
  const [counterparty, setCounterparty] = React.useState("");
  const [amountStr, setAmountStr] = React.useState("");
  const [interestStr, setInterestStr] = React.useState("");
  const [startDate, setStartDate] = React.useState(todayIso());
  const [dueDate, setDueDate] = React.useState("");

  const [payDebt, setPayDebt] = React.useState<Debt | null>(null);
  const [payAmtStr, setPayAmtStr] = React.useState("");
  const [payDate, setPayDate] = React.useState(todayIso());
  const [payAccId, setPayAccId] = React.useState(activeAccounts[0]?.id ?? "");
  const [reflectInAcc, setReflectInAcc] = React.useState(true);
  const [payNote, setPayNote] = React.useState("");

  const [historyDebt, setHistoryDebt] = React.useState<Debt | null>(null);
  const [historyItems, setHistoryItems] = React.useState<DebtPayment[]>([]);
  const [saving, setSaving] = React.useState(false);

  const totalOwed = debts
    .filter((d) => d.debtType !== "lent" && d.status === "active")
    .reduce((s, d) => s + d.remainingMinor, 0);
  const totalLent = debts
    .filter((d) => d.debtType === "lent" && d.status === "active")
    .reduce((s, d) => s + d.remainingMinor, 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const originalMinor = parseToMinorUnits(amountStr, currency);
    if (!originalMinor || originalMinor <= 0) {
      toastError("Invalid amount", "Principal amount must be greater than zero.");
      return;
    }
    const bps = interestStr.trim()
      ? Math.round(Number.parseFloat(interestStr) * 100)
      : null;

    setSaving(true);
    try {
      await api.createDebt({
        name: name.trim(),
        debtType,
        counterparty: counterparty.trim(),
        originalMinor,
        interestRateBps: Number.isFinite(bps) ? bps : null,
        startDate,
        dueDate: dueDate || null,
        notes: null,
      });
      toastSuccess("Debt record added");
      setCreateOpen(false);
      setName("");
      setCounterparty("");
      setAmountStr("");
      await refreshAll();
    } catch (err) {
      toastError("Failed to add debt", String(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payDebt) return;
    const amountMinor = parseToMinorUnits(payAmtStr, currency);
    if (!amountMinor || amountMinor <= 0) {
      toastError("Invalid amount");
      return;
    }
    setSaving(true);
    try {
      await api.recordDebtPayment({
        debtId: payDebt.id,
        accountId: reflectInAcc ? payAccId || null : null,
        amountMinor,
        paymentDate: payDate,
        note: payNote.trim() || null,
        reflectInAccount: reflectInAcc,
      });
      toastSuccess("Debt payment recorded", "Outstanding balance updated.");
      setPayDebt(null);
      await refreshAll();
    } catch (err) {
      toastError("Payment failed", String(err));
    } finally {
      setSaving(false);
    }
  };

  const openHistory = async (d: Debt) => {
    setHistoryDebt(d);
    try {
      setHistoryItems(await api.listDebtPayments(d.id));
    } catch (err) {
      toastError("Failed to load history", String(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteDebt(id);
      toastSuccess("Debt record removed");
      await refreshAll();
    } catch (err) {
      toastError("Delete failed", String(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Debt & Loan Manager</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Track loans, borrowed money, lent funds, and credit card dues separately from liquid account balances
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> Add Debt / Loan
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <div className="text-xs text-[var(--foreground-muted)]">Total Outstanding Liabilities</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-rose-400">{fmt(totalOwed)}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-[var(--foreground-muted)]">Money Lent (Receivable)</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-emerald-400">{fmt(totalLent)}</div>
        </Card>
      </div>

      {debts.length === 0 ? (
        <EmptyState
          icon={<Scale className="h-6 w-6" />}
          title="No debts or loans tracked"
          description="Keep loans, EMIs, borrowed amounts, and lent money organized with installment history."
          actionLabel="Add Debt or Loan"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {debts.map((d) => {
            const paidMinor = d.originalMinor - d.remainingMinor;
            const pct = d.originalMinor > 0 ? (paidMinor / d.originalMinor) * 100 : 100;
            return (
              <Card key={d.id} className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--foreground)]">{d.name}</h3>
                      {d.isDemo && <Badge variant="warning">Demo</Badge>}
                    </div>
                    <p className="text-[11px] capitalize text-[var(--foreground-muted)]">
                      {d.debtType.replace("_", " ")} • {d.counterparty}
                      {d.interestRateBps !== null ? ` • ${(d.interestRateBps / 100).toFixed(2)}% APR` : ""}
                    </p>
                  </div>
                  <Badge variant={d.status === "settled" ? "emerald" : d.debtType === "lent" ? "info" : "warning"}>
                    {d.status}
                  </Badge>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[var(--foreground-muted)]">
                      Remaining:{" "}
                      <strong className="text-[var(--foreground)] tabular-nums">
                        {fmt(d.remainingMinor)}
                      </strong>
                    </span>
                    <span className="text-[var(--foreground-muted)] tabular-nums">
                      Original: {fmt(d.originalMinor)}
                    </span>
                  </div>
                  <ProgressBar value={pct} colorClass="bg-emerald-500" />
                  <div className="mt-1.5 flex justify-between text-[11px] text-[var(--foreground-subtle)]">
                    <span>Paid: {fmt(paidMinor)} ({pct.toFixed(0)}%)</span>
                    {d.dueDate && <span>Due: {formatDisplayDate(d.dueDate, dateFmt)}</span>}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
                  {d.status === "active" ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setPayDebt(d);
                        setPayAmtStr("");
                        setPayDate(todayIso());
                        setPayAccId(activeAccounts[0]?.id ?? "");
                        setReflectInAcc(true);
                        setPayNote("");
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Record Payment
                    </Button>
                  ) : (
                    <Badge variant="emerald">Settled</Badge>
                  )}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openHistory(d)}
                      className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-[var(--card-hover)] cursor-pointer"
                      aria-label={`Payment history for ${d.name}`}
                    >
                      <History className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(d.id)}
                      className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                      aria-label={`Delete ${d.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Debt Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Debt or Loan">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Title</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Education Loan" required />
            </div>
            <div>
              <Label>Type</Label>
              <Select value={debtType} onChange={(e) => setDebtType(e.target.value)}>
                <option value="personal_loan">Personal Loan</option>
                <option value="education_loan">Education Loan</option>
                <option value="borrowed">Borrowed Money</option>
                <option value="lent">Money Lent to Others</option>
                <option value="credit_card">Credit Card Outstanding</option>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Lender / Counterparty</Label>
              <Input value={counterparty} onChange={(e) => setCounterparty(e.target.value)} placeholder="Bank or Person name" required />
            </div>
            <div>
              <Label>Original Amount ({currency})</Label>
              <Input type="text" inputMode="decimal" value={amountStr} onChange={(e) => setAmountStr(e.target.value)} required />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>Interest Rate (% optional)</Label>
              <Input type="text" inputMode="decimal" value={interestStr} onChange={(e) => setInterestStr(e.target.value)} placeholder="8.5" />
            </div>
            <div>
              <Label>Start Date</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </div>
            <div>
              <Label>Due Date (Optional)</Label>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Debt Record
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Debt Payment Modal */}
      <Modal
        open={!!payDebt}
        onClose={() => setPayDebt(null)}
        title={`Record Payment: ${payDebt?.name ?? ""}`}
      >
        <form onSubmit={handlePayment} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Payment Amount ({currency})</Label>
              <Input type="text" inputMode="decimal" value={payAmtStr} onChange={(e) => setPayAmtStr(e.target.value)} required />
            </div>
            <div>
              <Label>Payment Date</Label>
              <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} required />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
            <input
              type="checkbox"
              checked={reflectInAcc}
              onChange={(e) => setReflectInAcc(e.target.checked)}
            />
            Reflect this payment as a real account transaction
          </label>
          {reflectInAcc && (
            <div>
              <Label>Account</Label>
              <Select value={payAccId} onChange={(e) => setPayAccId(e.target.value)} required>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <Label>Note</Label>
            <Input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Installment #1" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayDebt(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Payment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Debt History Modal */}
      <Modal
        open={!!historyDebt}
        onClose={() => setHistoryDebt(null)}
        title={`Payment History: ${historyDebt?.name ?? ""}`}
      >
        {historyItems.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--foreground-muted)]">No payments recorded yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {historyItems.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <div className="font-medium text-[var(--foreground)]">
                    {p.accountName ? `Via ${p.accountName}` : "Debt ledger only"}
                  </div>
                  <div className="text-[11px] text-[var(--foreground-muted)]">
                    {formatDisplayDate(p.paymentDate, dateFmt)}
                    {p.note ? ` • ${p.note}` : ""}
                  </div>
                </div>
                <span className="font-semibold tabular-nums text-emerald-400">{fmt(p.amountMinor)}</span>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
