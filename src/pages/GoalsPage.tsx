import * as React from "react";
import { ArrowDownCircle, ArrowUpCircle, History, Plus, Target, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import type { SavingsContribution, SavingsGoal } from "@/types/finance";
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

export function GoalsPage() {
  const { goals, accounts, settings, refreshAll } = useVaultStore();
  const activeAccounts = accounts.filter((a) => !a.isArchived);

  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const dateFmt = settings?.dateFormat ?? "DD MMM YYYY";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [goalType, setGoalType] = React.useState("emergency_fund");
  const [targetStr, setTargetStr] = React.useState("");
  const [targetDate, setTargetDate] = React.useState("");
  const [assocAccId, setAssocAccId] = React.useState(activeAccounts[0]?.id ?? "");

  const [txGoal, setTxGoal] = React.useState<SavingsGoal | null>(null);
  const [txKind, setTxKind] = React.useState<"contribute" | "withdraw">("contribute");
  const [txAmount, setTxAmount] = React.useState("");
  const [txDate, setTxDate] = React.useState(todayIso());
  const [fromAccId, setFromAccId] = React.useState("");
  const [toAccId, setToAccId] = React.useState("");
  const [txNote, setTxNote] = React.useState("");

  const [historyGoal, setHistoryGoal] = React.useState<SavingsGoal | null>(null);
  const [historyItems, setHistoryItems] = React.useState<SavingsContribution[]>([]);
  const [saving, setSaving] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetMinor = parseToMinorUnits(targetStr, currency);
    if (!targetMinor || targetMinor <= 0) {
      toastError("Invalid target", "Target amount must be greater than zero.");
      return;
    }
    setSaving(true);
    try {
      await api.createGoal({
        name: name.trim(),
        goalType,
        targetMinor,
        targetDate: targetDate || null,
        associatedAccountId: assocAccId || null,
        color: "#10b981",
        icon: "target",
      });
      toastSuccess("Savings goal created", `${name.trim()} added.`);
      setCreateOpen(false);
      setName("");
      setTargetStr("");
      await refreshAll();
    } catch (err) {
      toastError("Failed to create goal", String(err));
    } finally {
      setSaving(false);
    }
  };

  const openContribModal = (goal: SavingsGoal, kind: "contribute" | "withdraw") => {
    setTxGoal(goal);
    setTxKind(kind);
    setTxAmount("");
    setTxDate(todayIso());
    setFromAccId("");
    setToAccId(goal.associatedAccountId ?? "");
    setTxNote("");
  };

  const handleContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txGoal) return;
    const amountMinor = parseToMinorUnits(txAmount, currency);
    if (!amountMinor || amountMinor <= 0) {
      toastError("Invalid amount", "Amount must be greater than zero.");
      return;
    }
    setSaving(true);
    try {
      await api.goalContribution({
        goalId: txGoal.id,
        accountId: fromAccId || null,
        destinationAccountId: toAccId || null,
        kind: txKind,
        amountMinor,
        contributionDate: txDate,
        note: txNote.trim() || null,
      });
      toastSuccess(
        txKind === "contribute" ? "Contribution recorded" : "Withdrawal recorded",
        "Goal progress updated without double-counting expenses."
      );
      setTxGoal(null);
      await refreshAll();
    } catch (err) {
      toastError("Operation failed", String(err));
    } finally {
      setSaving(false);
    }
  };

  const openHistory = async (goal: SavingsGoal) => {
    setHistoryGoal(goal);
    try {
      const list = await api.listGoalContributions(goal.id);
      setHistoryItems(list);
    } catch (err) {
      toastError("Failed to load history", String(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteGoal(id);
      toastSuccess("Savings goal removed");
      await refreshAll();
    } catch (err) {
      toastError("Delete failed", String(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Savings Goals</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Plan targets for laptops, education, emergency reserves, and travel without double-counting expenses
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New Goal
        </Button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="No savings goals yet"
          description="Set a target amount and target date to track your progress toward milestones."
          actionLabel="Create Savings Goal"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((g) => (
            <Card key={g.id} className="p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--foreground)]">{g.name}</h3>
                      {g.isDemo && <Badge variant="warning">Demo</Badge>}
                    </div>
                    <p className="mt-0.5 text-[11px] capitalize text-[var(--foreground-muted)]">
                      {g.goalType.replace("_", " ")}
                      {g.targetDate ? ` • Target: ${formatDisplayDate(g.targetDate, dateFmt)}` : ""}
                    </p>
                  </div>
                  <Badge variant={g.status === "completed" ? "emerald" : "info"}>
                    {g.percentComplete.toFixed(0)}%
                  </Badge>
                </div>

                <div className="mt-4">
                  <div className="flex items-baseline justify-between text-xs mb-1.5">
                    <span className="font-bold text-emerald-400 tabular-nums">
                      {fmt(g.currentSavedMinor)}
                    </span>
                    <span className="text-[var(--foreground-muted)] tabular-nums">
                      of {fmt(g.targetMinor)}
                    </span>
                  </div>
                  <ProgressBar
                    value={g.percentComplete}
                    colorClass={g.status === "completed" ? "bg-emerald-500" : "bg-sky-500"}
                  />
                  {g.associatedAccountName && (
                    <div className="mt-2 text-[11px] text-[var(--foreground-subtle)]">
                      Linked Account: {g.associatedAccountName}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <div className="flex items-center gap-1.5">
                  <Button size="sm" onClick={() => openContribModal(g, "contribute")}>
                    <ArrowUpCircle className="h-3.5 w-3.5" /> Contribute
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openContribModal(g, "withdraw")}>
                    <ArrowDownCircle className="h-3.5 w-3.5" /> Withdraw
                  </Button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openHistory(g)}
                    className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-[var(--card-hover)] cursor-pointer"
                    aria-label={`History for ${g.name}`}
                  >
                    <History className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(g.id)}
                    className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                    aria-label={`Delete ${g.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create Goal Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Savings Goal">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <Label>Goal Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Emergency Fund" required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Category</Label>
              <Select value={goalType} onChange={(e) => setGoalType(e.target.value)}>
                <option value="emergency_fund">Emergency Fund</option>
                <option value="laptop">New Laptop</option>
                <option value="college_fees">College Fees</option>
                <option value="vehicle">Vehicle</option>
                <option value="vacation">Vacation</option>
                <option value="personal">Personal Savings</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <div>
              <Label>Target Amount ({currency})</Label>
              <Input
                type="text"
                inputMode="decimal"
                value={targetStr}
                onChange={(e) => setTargetStr(e.target.value)}
                placeholder="50000"
                required
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Target Date (Optional)</Label>
              <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </div>
            <div>
              <Label>Associated Savings Account</Label>
              <Select value={assocAccId} onChange={(e) => setAssocAccId(e.target.value)}>
                <option value="">None (Earmarked)</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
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
              Create Goal
            </Button>
          </div>
        </form>
      </Modal>

      {/* Contribute / Withdraw Modal */}
      <Modal
        open={!!txGoal}
        onClose={() => setTxGoal(null)}
        title={txKind === "contribute" ? `Contribute to ${txGoal?.name}` : `Withdraw from ${txGoal?.name}`}
        description="Optionally select two distinct accounts to perform an internal account transfer without counting as spending."
      >
        <form onSubmit={handleContribution} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Amount ({currency})</Label>
              <Input
                type="text"
                inputMode="decimal"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                required
              />
            </div>
            <div>
              <Label>Date</Label>
              <Input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} required />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Source Account (Optional transfer)</Label>
              <Select value={fromAccId} onChange={(e) => setFromAccId(e.target.value)}>
                <option value="">Earmark only (no account transfer)</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Savings Account (Optional transfer)</Label>
              <Select value={toAccId} onChange={(e) => setToAccId(e.target.value)}>
                <option value="">None</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label>Note</Label>
            <Input value={txNote} onChange={(e) => setTxNote(e.target.value)} placeholder="Monthly savings transfer" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setTxGoal(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Confirm
            </Button>
          </div>
        </form>
      </Modal>

      {/* Contribution History Modal */}
      <Modal
        open={!!historyGoal}
        onClose={() => setHistoryGoal(null)}
        title={`Goal History: ${historyGoal?.name ?? ""}`}
      >
        {historyItems.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--foreground-muted)]">
            No contributions or withdrawals recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {historyItems.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <div className="font-medium capitalize text-[var(--foreground)]">
                    {item.kind} {item.transferId ? "(Linked Transfer)" : "(Earmarked)"}
                  </div>
                  <div className="text-[11px] text-[var(--foreground-muted)]">
                    {formatDisplayDate(item.contributionDate, dateFmt)}
                    {item.note ? ` • ${item.note}` : ""}
                  </div>
                </div>
                <span
                  className={`font-semibold tabular-nums ${
                    item.kind === "contribute" ? "text-emerald-400" : "text-amber-400"
                  }`}
                >
                  {item.kind === "contribute" ? "+" : "-"}
                  {fmt(item.amountMinor)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
