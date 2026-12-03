import * as React from "react";
import { AlertTriangle, CheckCircle2, Plus, Receipt, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import type { Bill, BillPayment } from "@/types/finance";
import { formatMinorCurrency, minorToInputString, parseToMinorUnits } from "@/utils/currency";
import { formatDisplayDate, todayIso } from "@/utils/date";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Input, Label, Select } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function BillsPage() {
  const { bills, accounts, categories, settings, refreshAll } = useVaultStore();
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const expenseCategories = categories.filter((c) => c.kind === "expense");

  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const dateFmt = settings?.dateFormat ?? "DD MMM YYYY";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [billType, setBillType] = React.useState("electricity");
  const [amountStr, setAmountStr] = React.useState("");
  const [dueDate, setDueDate] = React.useState(todayIso());
  const [recurrence, setRecurrence] = React.useState("monthly");
  const [accountId, setAccountId] = React.useState(activeAccounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = React.useState("cat-exp-utilities");

  const [payingBill, setPayingBill] = React.useState<Bill | null>(null);
  const [payAccId, setPayAccId] = React.useState(activeAccounts[0]?.id ?? "");
  const [payAmtStr, setPayAmtStr] = React.useState("");
  const [payDate, setPayDate] = React.useState(todayIso());
  const [payments, setPayments] = React.useState<BillPayment[]>([]);
  const [saving, setSaving] = React.useState(false);

  const loadPayments = React.useCallback(async () => {
    try {
      const list = await api.listBillPayments();
      setPayments(list);
    } catch {
      // ignore initial error
    }
  }, []);

  React.useEffect(() => {
    loadPayments();
  }, [loadPayments, bills.length]);

  const overdueBills = bills.filter((b) => b.status === "overdue");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = parseToMinorUnits(amountStr, currency);
    if (!amountMinor || amountMinor <= 0) {
      toastError("Invalid amount", "Enter a valid bill amount.");
      return;
    }
    setSaving(true);
    try {
      await api.createBill({
        name: name.trim(),
        billType,
        amountMinor,
        dueDate,
        recurrence,
        accountId: accountId || null,
        categoryId: categoryId || null,
        notes: null,
      });
      toastSuccess("Bill scheduled", `${name.trim()} added.`);
      setCreateOpen(false);
      setName("");
      setAmountStr("");
      await api.syncNotifications();
      await refreshAll();
    } catch (err) {
      toastError("Failed to add bill", String(err));
    } finally {
      setSaving(false);
    }
  };

  const openPayModal = (bill: Bill) => {
    setPayingBill(bill);
    setPayAccId(bill.accountId || activeAccounts[0]?.id || "");
    setPayAmtStr(minorToInputString(bill.amountMinor, currency));
    setPayDate(todayIso());
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBill) return;
    const amountMinor = parseToMinorUnits(payAmtStr, currency);
    if (!amountMinor || amountMinor <= 0) {
      toastError("Invalid payment amount");
      return;
    }
    setSaving(true);
    try {
      await api.payBill({
        billId: payingBill.id,
        accountId: payAccId,
        amountMinor,
        paidDate: payDate,
        note: null,
      });
      toastSuccess("Bill paid", "Expense recorded and recurring due date updated.");
      setPayingBill(null);
      await api.syncNotifications();
      await refreshAll();
      await loadPayments();
    } catch (err) {
      toastError("Payment failed", String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteBill(id);
      toastSuccess("Bill deleted");
      await refreshAll();
    } catch (err) {
      toastError("Delete failed", String(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Bills & Reminders</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Manage utility, rent, internet, insurance, and loan bills with overdue alerts and payment history
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> Add Bill
        </Button>
      </div>

      {overdueBills.length > 0 && (
        <Card className="flex items-center gap-3 border-rose-500/40 bg-rose-500/10 px-5 py-3.5">
          <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0" />
          <div className="text-xs text-rose-200">
            <strong>{overdueBills.length} overdue bill(s):</strong>{" "}
            {overdueBills.map((b) => b.name).join(", ")}. Please record payment to update status.
          </div>
        </Card>
      )}

      {bills.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title="No bills scheduled"
          description="Track electricity, water, rent, mobile, and insurance bills to avoid late fees."
          actionLabel="Add First Bill"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {bills.map((b) => (
            <Card key={b.id} className="p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--foreground)]">{b.name}</h3>
                      {b.isDemo && <Badge variant="warning">Demo</Badge>}
                    </div>
                    <p className="text-[11px] capitalize text-[var(--foreground-muted)]">
                      {b.billType} • {b.recurrence}
                    </p>
                  </div>
                  <Badge
                    variant={
                      b.status === "overdue" ? "danger" : b.status === "paid" ? "emerald" : "warning"
                    }
                  >
                    {b.status}
                  </Badge>
                </div>

                <div className="mt-4 text-2xl font-bold tabular-nums text-[var(--foreground)]">
                  {fmt(b.amountMinor)}
                </div>
                <div className="mt-1 text-xs text-[var(--foreground-muted)]">
                  Due: {formatDisplayDate(b.dueDate, dateFmt)}
                  {b.accountName ? ` • Default: ${b.accountName}` : ""}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
                {b.status !== "paid" ? (
                  <Button size="sm" onClick={() => openPayModal(b)}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Pay Bill
                  </Button>
                ) : (
                  <Badge variant="emerald">Paid</Badge>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(b.id)}
                  className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                  aria-label={`Delete ${b.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {payments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Bill Payments</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border)]">
            {payments.slice(0, 10).map((p) => (
              <div key={p.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <span className="font-medium text-[var(--foreground)]">
                    Paid via {p.accountName}
                  </span>
                  <span className="ml-2 text-[var(--foreground-muted)]">
                    • {formatDisplayDate(p.paidDate, dateFmt)}
                  </span>
                </div>
                <span className="font-semibold tabular-nums text-rose-400">-{fmt(p.amountMinor)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Create Bill Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Bill Reminder">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Bill Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Electricity Bill" required />
            </div>
            <div>
              <Label>Bill Type</Label>
              <Select value={billType} onChange={(e) => setBillType(e.target.value)}>
                <option value="electricity">Electricity</option>
                <option value="water">Water</option>
                <option value="internet">Internet</option>
                <option value="rent">Rent</option>
                <option value="mobile">Mobile</option>
                <option value="loan">Loan Payment</option>
                <option value="insurance">Insurance</option>
                <option value="custom">Custom</option>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>Amount ({currency})</Label>
              <Input type="text" inputMode="decimal" value={amountStr} onChange={(e) => setAmountStr(e.target.value)} required />
            </div>
            <div>
              <Label>Due Date</Label>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </div>
            <div>
              <Label>Schedule</Label>
              <Select value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
                <option value="once">One-time</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Default Payment Account</Label>
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">Choose when paying</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Expense Category</Label>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Bill
            </Button>
          </div>
        </form>
      </Modal>

      {/* Pay Bill Modal */}
      <Modal
        open={!!payingBill}
        onClose={() => setPayingBill(null)}
        title={`Pay Bill: ${payingBill?.name ?? ""}`}
      >
        <form onSubmit={handlePay} className="space-y-4">
          <div>
            <Label>Pay From Account</Label>
            <Select value={payAccId} onChange={(e) => setPayAccId(e.target.value)} required>
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({fmt(a.currentBalanceMinor)})
                </option>
              ))}
            </Select>
          </div>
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
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayingBill(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Confirm Payment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
