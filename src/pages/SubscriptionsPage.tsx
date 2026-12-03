import * as React from "react";
import { Pencil, Play, Plus, Repeat, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import type { Subscription } from "@/types/finance";
import { formatMinorCurrency, minorToInputString, parseToMinorUnits } from "@/utils/currency";
import { daysUntil, formatDisplayDate, todayIso } from "@/utils/date";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Input, Label, Select } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function SubscriptionsPage() {
  const { subscriptions, accounts, categories, settings, refreshAll } = useVaultStore();
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const expenseCategories = categories.filter((c) => c.kind === "expense");

  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const dateFmt = settings?.dateFormat ?? "DD MMM YYYY";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Subscription | null>(null);
  const [name, setName] = React.useState("");
  const [provider, setProvider] = React.useState("");
  const [amountStr, setAmountStr] = React.useState("");
  const [freq, setFreq] = React.useState<"weekly" | "monthly" | "quarterly" | "yearly">("monthly");
  const [nextDate, setNextDate] = React.useState(todayIso());
  const [categoryId, setCategoryId] = React.useState("cat-exp-subscriptions");
  const [accountId, setAccountId] = React.useState(activeAccounts[0]?.id ?? "");
  const [status, setStatus] = React.useState<"active" | "paused" | "cancelled">("active");
  const [saving, setSaving] = React.useState(false);

  const activeSubs = subscriptions.filter((s) => s.status === "active");
  const yearlyMinor = activeSubs.reduce((sum, s) => {
    const mult =
      s.billingFrequency === "weekly"
        ? 52
        : s.billingFrequency === "monthly"
        ? 12
        : s.billingFrequency === "quarterly"
        ? 4
        : 1;
    return sum + s.amountMinor * mult;
  }, 0);
  const monthlyMinor = Math.round(yearlyMinor / 12);

  const openNew = () => {
    setEditing(null);
    setName("");
    setProvider("");
    setAmountStr("");
    setFreq("monthly");
    setNextDate(todayIso());
    setCategoryId("cat-exp-subscriptions");
    setAccountId(activeAccounts[0]?.id ?? "");
    setStatus("active");
    setModalOpen(true);
  };

  const openEdit = (s: Subscription) => {
    setEditing(s);
    setName(s.name);
    setProvider(s.provider);
    setAmountStr(minorToInputString(s.amountMinor, currency));
    setFreq(s.billingFrequency);
    setNextDate(s.nextPaymentDate);
    setCategoryId(s.categoryId ?? "cat-exp-subscriptions");
    setAccountId(s.accountId);
    setStatus(s.status);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = parseToMinorUnits(amountStr, currency);
    if (!amountMinor || amountMinor <= 0) {
      toastError("Invalid amount", "Enter a valid subscription amount.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        provider: provider.trim(),
        amountMinor,
        billingFrequency: freq,
        nextPaymentDate: nextDate,
        categoryId: categoryId || null,
        accountId,
        status,
        notes: null,
      };
      if (editing) {
        await api.updateSubscription(editing.id, payload);
        toastSuccess("Subscription updated");
      } else {
        await api.createSubscription(payload);
        toastSuccess("Subscription added");
      }
      setModalOpen(false);
      await refreshAll();
    } catch (err) {
      toastError("Save failed", String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRenewNow = async (s: Subscription) => {
    try {
      await api.renewSubscription(s.id);
      toastSuccess("Renewal recorded", `Expense logged on ${s.accountName} and next date advanced.`);
      await refreshAll();
    } catch (err) {
      toastError("Renewal failed", String(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteSubscription(id);
      toastSuccess("Subscription removed");
      await refreshAll();
    } catch (err) {
      toastError("Delete failed", String(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Subscriptions</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Track streaming, software, internet, and mobile plans with annualized cost estimates
          </p>
        </div>
        <Button size="sm" onClick={openNew}>
          <Plus className="h-4 w-4" /> Add Subscription
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="text-xs text-[var(--foreground-muted)]">Active Subscriptions</div>
          <div className="mt-2 text-2xl font-bold text-[var(--foreground)]">{activeSubs.length}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-[var(--foreground-muted)]">Estimated Monthly Cost</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-emerald-400">
            {fmt(monthlyMinor)}
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-[var(--foreground-muted)]">Estimated Yearly Cost</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-amber-400">
            {fmt(yearlyMinor)}
          </div>
        </Card>
      </div>

      {subscriptions.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-6 w-6" />}
          title="No subscriptions tracked"
          description="Add recurring services like Netflix, broadband, or SaaS tools to stay ahead of renewals."
          actionLabel="Add Subscription"
          onAction={openNew}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {subscriptions.map((s) => {
            const days = daysUntil(s.nextPaymentDate);
            return (
              <Card key={s.id} className="p-5 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-[var(--foreground)]">{s.name}</h3>
                        {s.isDemo && <Badge variant="warning">Demo</Badge>}
                      </div>
                      <p className="text-xs text-[var(--foreground-muted)]">{s.provider}</p>
                    </div>
                    <Badge
                      variant={
                        s.status === "active"
                          ? "emerald"
                          : s.status === "paused"
                          ? "warning"
                          : "muted"
                      }
                    >
                      {s.status}
                    </Badge>
                  </div>

                  <div className="mt-4 flex items-baseline justify-between">
                    <span className="text-xl font-bold tabular-nums text-[var(--foreground)]">
                      {fmt(s.amountMinor)}
                    </span>
                    <span className="text-xs capitalize text-[var(--foreground-muted)]">
                      / {s.billingFrequency}
                    </span>
                  </div>

                  <div className="mt-2 text-[11px] text-[var(--foreground-muted)]">
                    Next renewal: {formatDisplayDate(s.nextPaymentDate, dateFmt)}{" "}
                    {s.status === "active" && days >= 0 && days <= 7 && (
                      <span className="text-amber-400 font-medium">(in {days}d)</span>
                    )}
                    <div>Paid from: {s.accountName}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
                  {s.status === "active" ? (
                    <Button size="sm" variant="secondary" onClick={() => handleRenewNow(s)}>
                      <Play className="h-3.5 w-3.5" /> Record Renewal
                    </Button>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(s)}
                      className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-[var(--card-hover)] cursor-pointer"
                      aria-label={`Edit ${s.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(s.id)}
                      className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                      aria-label={`Delete ${s.name}`}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Subscription" : "Add Subscription"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Subscription Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Fiber Internet" required />
            </div>
            <div>
              <Label>Provider</Label>
              <Input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="e.g., Airtel" required />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>Amount ({currency})</Label>
              <Input type="text" inputMode="decimal" value={amountStr} onChange={(e) => setAmountStr(e.target.value)} required />
            </div>
            <div>
              <Label>Billing Cycle</Label>
              <Select
                value={freq}
                onChange={(e) => setFreq(e.target.value as "weekly" | "monthly" | "quarterly" | "yearly")}
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </div>
            <div>
              <Label>Next Payment</Label>
              <Input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} required />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>Payment Account</Label>
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Category</Label>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value as "active" | "paused" | "cancelled")}
              >
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save Changes" : "Add Subscription"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
