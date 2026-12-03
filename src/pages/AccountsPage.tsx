import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  CreditCard,
  Eye,
  Landmark,
  Pencil,
  Plus,
  Smartphone,
  Wallet,
} from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import type { Account, AccountType } from "@/types/finance";
import { formatMinorCurrency, parseToMinorUnits } from "@/utils/currency";
import { todayIso } from "@/utils/date";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Input, Label, Select, Textarea } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

const ACCOUNT_TYPES: Array<{ value: AccountType; label: string }> = [
  { value: "savings", label: "Savings Account" },
  { value: "current", label: "Current Account" },
  { value: "bank", label: "Bank Account" },
  { value: "cash_wallet", label: "Cash Wallet" },
  { value: "digital_wallet", label: "Digital Wallet" },
  { value: "credit_card", label: "Credit Card" },
  { value: "custom", label: "Custom Account" },
];

const COLORS = ["#10b981", "#38bdf8", "#8b5cf6", "#f59e0b", "#ec4899", "#ef4444", "#14b8a6"];

function AccountIcon({ type }: { type: string }) {
  if (type === "credit_card") return <CreditCard className="h-5 w-5" />;
  if (type === "digital_wallet") return <Smartphone className="h-5 w-5" />;
  if (type === "savings" || type === "bank" || type === "current") return <Landmark className="h-5 w-5" />;
  return <Wallet className="h-5 w-5" />;
}

export function AccountsPage() {
  const { accounts, settings, refreshAll, navigate } = useVaultStore();
  const [showArchived, setShowArchived] = React.useState(false);

  const [accountModalOpen, setAccountModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Account | null>(null);
  const [name, setName] = React.useState("");
  const [accountType, setAccountType] = React.useState<AccountType>("savings");
  const [openingBalance, setOpeningBalance] = React.useState("0");
  const [color, setColor] = React.useState("#10b981");
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const [transferModalOpen, setTransferModalOpen] = React.useState(false);
  const [fromId, setFromId] = React.useState("");
  const [toId, setToId] = React.useState("");
  const [transferAmount, setTransferAmount] = React.useState("");
  const [transferDate, setTransferDate] = React.useState(todayIso());
  const [transferDesc, setTransferDesc] = React.useState("");

  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const visibleAccounts = showArchived ? accounts : activeAccounts;
  const totalBalance = activeAccounts.reduce((acc, a) => acc + a.currentBalanceMinor, 0);

  const openNewAccount = () => {
    setEditing(null);
    setName("");
    setAccountType("savings");
    setOpeningBalance("0");
    setColor("#10b981");
    setNotes("");
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc: Account) => {
    setEditing(acc);
    setName(acc.name);
    setAccountType(acc.accountType);
    setColor(acc.color);
    setNotes(acc.notes ?? "");
    setAccountModalOpen(true);
  };

  const openTransfer = () => {
    if (activeAccounts.length < 2) {
      toastError("Need 2 active accounts", "Create at least two active accounts to perform a transfer.");
      return;
    }
    setFromId(activeAccounts[0].id);
    setToId(activeAccounts[1].id);
    setTransferAmount("");
    setTransferDate(todayIso());
    setTransferDesc("");
    setTransferModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toastError("Validation error", "Account name is required.");
      return;
    }
    setSubmitting(true);
    try {
      if (editing) {
        await api.updateAccount({
          id: editing.id,
          name: name.trim(),
          accountType,
          color,
          icon: accountType === "credit_card" ? "credit-card" : "wallet",
          notes: notes.trim() || null,
        });
        toastSuccess("Account updated", `${name.trim()} saved.`);
      } else {
        const openingMinor = parseToMinorUnits(openingBalance || "0", currency);
        if (openingMinor === null) {
          toastError("Invalid balance", "Enter a valid opening balance amount.");
          setSubmitting(false);
          return;
        }
        await api.createAccount({
          name: name.trim(),
          accountType,
          currency,
          openingBalanceMinor: openingMinor,
          color,
          icon: accountType === "credit_card" ? "credit-card" : "wallet",
          notes: notes.trim() || null,
        });
        toastSuccess("Account created", `${name.trim()} added.`);
      }
      setAccountModalOpen(false);
      await refreshAll();
    } catch (err) {
      toastError("Operation failed", String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleArchive = async (acc: Account) => {
    try {
      await api.setAccountArchived(acc.id, !acc.isArchived);
      toastSuccess(
        acc.isArchived ? "Account restored" : "Account archived",
        acc.isArchived
          ? `${acc.name} is active again.`
          : `${acc.name} archived. Historical transactions remain preserved.`
      );
      await refreshAll();
    } catch (err) {
      toastError("Archive failed", String(err));
    }
  };

  const handleSaveTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = parseToMinorUnits(transferAmount, currency);
    if (!amountMinor || amountMinor <= 0) {
      toastError("Invalid amount", "Enter a transfer amount greater than zero.");
      return;
    }
    setSubmitting(true);
    try {
      await api.createTransfer({
        fromAccountId: fromId,
        toAccountId: toId,
        amountMinor,
        txDate: transferDate,
        description: transferDesc.trim() || "Account Transfer",
        notes: null,
      });
      toastSuccess("Transfer completed", "Linked debit & credit entries recorded without altering income or expenses.");
      setTransferModalOpen(false);
      await refreshAll();
    } catch (err) {
      toastError("Transfer failed", String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Accounts</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Active net balance across accounts:{" "}
            <span className="font-semibold text-emerald-400 tabular-nums">{fmt(totalBalance)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? "Hide Archived" : "Show Archived"}
          </Button>
          <Button variant="secondary" size="sm" onClick={openTransfer}>
            <ArrowLeftRight className="h-4 w-4" />
            Transfer Money
          </Button>
          <Button size="sm" onClick={openNewAccount}>
            <Plus className="h-4 w-4" />
            Add Account
          </Button>
        </div>
      </div>

      {visibleAccounts.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title="No accounts found"
          description="Add your bank accounts, cash wallet, credit cards, or digital wallets to track every rupee accurately."
          actionLabel="Add Account"
          onAction={openNewAccount}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleAccounts.map((acc) => (
            <Card key={acc.id} className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-950"
                      style={{ backgroundColor: acc.color }}
                    >
                      <AccountIcon type={acc.accountType} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-semibold text-[var(--foreground)]">
                          {acc.name}
                        </h3>
                        {acc.isDemo && <Badge variant="warning">Demo</Badge>}
                        {acc.isArchived && <Badge variant="muted">Archived</Badge>}
                      </div>
                      <p className="text-[11px] capitalize text-[var(--foreground-muted)]">
                        {acc.accountType.replace("_", " ")} • {acc.currency}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <div className="text-[11px] text-[var(--foreground-subtle)]">Current Balance</div>
                  <div
                    className={`mt-0.5 text-2xl font-bold tabular-nums ${
                      acc.currentBalanceMinor >= 0 ? "text-[var(--foreground)]" : "text-rose-400"
                    }`}
                  >
                    {fmt(acc.currentBalanceMinor)}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--foreground-muted)] tabular-nums">
                    Opening: {fmt(acc.openingBalanceMinor)}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => navigate("account-details", { accountId: acc.id })}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Details
                </Button>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openEditAccount(acc)}
                    aria-label={`Edit ${acc.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleToggleArchive(acc)}
                    aria-label={acc.isArchived ? `Restore ${acc.name}` : `Archive ${acc.name}`}
                  >
                    {acc.isArchived ? (
                      <ArchiveRestore className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Archive className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Account Modal */}
      <Modal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        title={editing ? "Edit Account" : "Create Account"}
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          <div>
            <Label>Account Name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., SBI Savings"
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Account Type</Label>
              <Select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as AccountType)}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>
            {!editing && (
              <div>
                <Label>Opening Balance</Label>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                />
              </div>
            )}
          </div>
          <div>
            <Label>Accent Color</Label>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full transition-transform cursor-pointer ${
                    color === c ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900" : ""
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div>
            <Label>Notes (Optional)</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Branch, last 4 digits, etc." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAccountModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {editing ? "Save Changes" : "Create Account"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title="Account Transfer"
        description="Creates linked debit and credit entries without counting as income or expense."
      >
        <form onSubmit={handleSaveTransfer} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>From Account</Label>
              <Select value={fromId} onChange={(e) => setFromId(e.target.value)}>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({fmt(a.currentBalanceMinor)})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>To Account</Label>
              <Select value={toId} onChange={(e) => setToId(e.target.value)}>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({fmt(a.currentBalanceMinor)})
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Amount</Label>
              <Input
                type="text"
                inputMode="decimal"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="0.00"
                required
              />
            </div>
            <div>
              <Label>Transfer Date</Label>
              <Input type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} required />
            </div>
          </div>
          <div>
            <Label>Description</Label>
            <Input
              value={transferDesc}
              onChange={(e) => setTransferDesc(e.target.value)}
              placeholder="e.g., Monthly wallet load"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setTransferModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Complete Transfer
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
