import * as React from "react";
import { ArrowLeft, CheckCircle2, Paperclip } from "lucide-react";
import { api, pickAttachmentFile } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import type { PaymentMethod, RecurrenceRule } from "@/types/finance";
import { minorToInputString, parseToMinorUnits } from "@/utils/currency";
import { todayIso } from "@/utils/date";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Label, Select, Textarea } from "@/components/ui/Input";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function TransactionFormPage() {
  const { accounts, categories, settings, editingTransaction, navigate, refreshAll } = useVaultStore();
  const activeAccounts = accounts.filter((a) => !a.isArchived);

  const isEditing = !!editingTransaction;
  const currency = settings?.currency ?? "INR";

  const [mode, setMode] = React.useState<"expense" | "income" | "transfer">(
    editingTransaction?.txType === "income" ? "income" : "expense"
  );
  const [accountId, setAccountId] = React.useState(
    editingTransaction?.accountId || settings?.defaultAccountId || activeAccounts[0]?.id || ""
  );
  const [toAccountId, setToAccountId] = React.useState(activeAccounts[1]?.id || "");
  const [categoryId, setCategoryId] = React.useState(editingTransaction?.categoryId || "");
  const [amountStr, setAmountStr] = React.useState(
    editingTransaction ? minorToInputString(editingTransaction.amountMinor, currency) : ""
  );
  const [txDate, setTxDate] = React.useState(editingTransaction?.txDate || todayIso());
  const [description, setDescription] = React.useState(editingTransaction?.description || "");
  const [paymentMethod, setPaymentMethod] = React.useState(
    editingTransaction?.paymentMethod || "upi"
  );
  const [tagsStr, setTagsStr] = React.useState(editingTransaction?.tags.join(", ") || "");
  const [notes, setNotes] = React.useState(editingTransaction?.notes || "");
  const [isRecurring, setIsRecurring] = React.useState(editingTransaction?.isRecurring ?? false);
  const [recurrenceRule, setRecurrenceRule] = React.useState(
    editingTransaction?.recurrenceRule || "monthly"
  );
  const [attachmentPath, setAttachmentPath] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const filteredCategories = categories.filter(
    (c) => c.kind === (mode === "income" ? "income" : "expense")
  );

  React.useEffect(() => {
    if (!isEditing && filteredCategories.length > 0) {
      const exists = filteredCategories.some((c) => c.id === categoryId);
      if (!exists) setCategoryId(filteredCategories[0].id);
    }
  }, [mode, isEditing, filteredCategories, categoryId]);

  const handleAttach = async () => {
    const picked = await pickAttachmentFile();
    if (picked) setAttachmentPath(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const amountMinor = parseToMinorUnits(amountStr, currency);
    if (!amountMinor || amountMinor <= 0) {
      toastError("Invalid amount", "Please enter a valid amount greater than zero.");
      return;
    }
    if (!accountId) {
      toastError("Account required", "Create or select an active account first.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "transfer" && !isEditing) {
        await api.createTransfer({
          fromAccountId: accountId,
          toAccountId,
          amountMinor,
          txDate,
          description: description.trim() || "Account Transfer",
          notes: notes.trim() || null,
        });
        toastSuccess("Transfer recorded", "Account balances updated atomically.");
      } else if (isEditing && editingTransaction) {
        await api.updateTransaction({
          id: editingTransaction.id,
          txType: mode,
          accountId,
          categoryId: categoryId || null,
          amountMinor,
          txDate,
          description: description.trim(),
          notes: notes.trim() || null,
          paymentMethod,
          tags: tagsStr
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          isRecurring,
          recurrenceRule: isRecurring ? recurrenceRule : null,
        });
        toastSuccess("Transaction updated", "Affected account balances recalculated.");
      } else {
        await api.createTransaction({
          txType: mode,
          accountId,
          categoryId: categoryId || null,
          amountMinor,
          txDate,
          description: description.trim(),
          notes: notes.trim() || null,
          paymentMethod,
          tags: tagsStr
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          isRecurring,
          recurrenceRule: isRecurring ? recurrenceRule : null,
          attachmentPath,
        });
        toastSuccess(
          mode === "income" ? "Income recorded" : "Expense recorded",
          "Account balance and budgets updated."
        );
      }

      await refreshAll();
      navigate("transactions");
    } catch (err) {
      toastError("Failed to save transaction", String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => navigate("transactions")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">
            {isEditing ? "Edit Transaction" : "New Transaction"}
          </h1>
          <p className="text-xs text-[var(--foreground-muted)]">
            Every save runs inside an atomic SQLite transaction with exact minor-unit math.
          </p>
        </div>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Type Switcher */}
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--background)] p-1 border border-[var(--border)]">
            {(["expense", "income", ...(isEditing ? [] : ["transfer"])] as Array<"expense" | "income" | "transfer">).map(
              (t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setMode(t)}
                  className={`rounded-lg py-2 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    mode === t
                      ? t === "income"
                        ? "bg-emerald-500 text-slate-950"
                        : t === "expense"
                        ? "bg-rose-500 text-white"
                        : "bg-sky-500 text-slate-950"
                      : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {t}
                </button>
              )
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Amount ({currency})</Label>
              <Input
                type="text"
                inputMode="decimal"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="0.00"
                required
              />
            </div>
            <div>
              <Label>Date</Label>
              <Input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} required />
            </div>
          </div>

          <div>
            <Label>Description</Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                mode === "income"
                  ? "e.g., Monthly Salary, Freelance Milestone"
                  : mode === "transfer"
                  ? "e.g., Wallet Top-up"
                  : "e.g., Grocery Store, Metro Pass"
              }
              required={mode !== "transfer"}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>{mode === "transfer" ? "From Account" : "Account"}</Label>
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>

            {mode === "transfer" ? (
              <div>
                <Label>To Account</Label>
                <Select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} required>
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              <div>
                <Label>Category</Label>
                <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Uncategorized</option>
                  {filteredCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          {mode !== "transfer" && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Payment Method</Label>
                  <Select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="debit_card">Debit Card</option>
                    <option value="credit_card">Credit Card</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="net_banking">Net Banking</option>
                    <option value="wallet">Digital Wallet</option>
                    <option value="other">Other</option>
                  </Select>
                </div>
                <div>
                  <Label>Tags (comma separated)</Label>
                  <Input
                    value={tagsStr}
                    onChange={(e) => setTagsStr(e.target.value)}
                    placeholder="e.g., groceries, essential"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--background-elevated)] p-3.5">
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--foreground)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                  />
                  Recurring {mode}
                </label>
                {isRecurring && (
                  <Select
                    value={recurrenceRule}
                    onChange={(e) => setRecurrenceRule(e.target.value as RecurrenceRule)}
                    className="w-40 py-1 text-xs"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="yearly">Yearly</option>
                  </Select>
                )}
              </div>

              {!isEditing && (
                <div className="flex items-center justify-between rounded-xl border border-dashed border-[var(--border-strong)] p-3.5">
                  <div className="text-xs text-[var(--foreground-muted)] truncate">
                    {attachmentPath
                      ? `Attached: ${attachmentPath.split(/[\\/]/).pop()}`
                      : "Attach optional receipt image or PDF"}
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={handleAttach}>
                    <Paperclip className="h-3.5 w-3.5" />
                    {attachmentPath ? "Change File" : "Attach Receipt"}
                  </Button>
                </div>
              )}
            </>
          )}

          <div>
            <Label>Notes (Optional)</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Reference ID, vendor details, or remarks"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={() => navigate("transactions")}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              <CheckCircle2 className="h-4 w-4" />
              {isEditing ? "Save Changes" : "Save Entry"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
