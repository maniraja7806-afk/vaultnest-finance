import * as React from "react";
import { Pencil, PieChart, Plus, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import type { Budget } from "@/types/finance";
import { formatMinorCurrency, minorToInputString, parseToMinorUnits } from "@/utils/currency";
import { formatDisplayDate, resolveDatePreset } from "@/utils/date";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Modal } from "@/components/ui/Modal";
import { Input, Label, Select } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function BudgetsPage() {
  const { budgets, categories, settings, refreshAll } = useVaultStore();
  const expenseCategories = categories.filter((c) => c.kind === "expense");

  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const dateFmt = settings?.dateFormat ?? "DD MMM YYYY";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const defaultMonth = resolveDatePreset("this_month");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Budget | null>(null);
  const [name, setName] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [periodType, setPeriodType] = React.useState<"monthly" | "weekly" | "custom">("monthly");
  const [startDate, setStartDate] = React.useState(defaultMonth.startDate);
  const [endDate, setEndDate] = React.useState(defaultMonth.endDate);
  const [allocatedStr, setAllocatedStr] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const openNew = () => {
    const m = resolveDatePreset("this_month");
    setEditing(null);
    setName("");
    setCategoryId("");
    setPeriodType("monthly");
    setStartDate(m.startDate);
    setEndDate(m.endDate);
    setAllocatedStr("");
    setModalOpen(true);
  };

  const openEdit = (b: Budget) => {
    setEditing(b);
    setName(b.name);
    setCategoryId(b.categoryId ?? "");
    setPeriodType(b.periodType);
    setStartDate(b.startDate);
    setEndDate(b.endDate);
    setAllocatedStr(minorToInputString(b.allocatedMinor, currency));
    setModalOpen(true);
  };

  const handlePeriodChange = (p: "monthly" | "weekly" | "custom") => {
    setPeriodType(p);
    if (p === "monthly") {
      const m = resolveDatePreset("this_month");
      setStartDate(m.startDate);
      setEndDate(m.endDate);
    } else if (p === "weekly") {
      const w = resolveDatePreset("this_week");
      setStartDate(w.startDate);
      setEndDate(w.endDate);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const allocatedMinor = parseToMinorUnits(allocatedStr, currency);
    if (!allocatedMinor || allocatedMinor <= 0) {
      toastError("Invalid amount", "Enter a budget allocation greater than zero.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        categoryId: categoryId || null,
        periodType,
        startDate,
        endDate,
        allocatedMinor,
      };
      if (editing) {
        await api.updateBudget(editing.id, payload);
        toastSuccess("Budget updated", `${name.trim()} recalculated.`);
      } else {
        await api.createBudget(payload);
        toastSuccess("Budget created", "Alerts trigger automatically at 70%, 90%, and 100%.");
      }
      setModalOpen(false);
      await refreshAll();
    } catch (err) {
      toastError("Failed to save budget", String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteBudget(id);
      toastSuccess("Budget deleted");
      await refreshAll();
    } catch (err) {
      toastError("Delete failed", String(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Budget Planner</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Track monthly, weekly, or custom spending caps with 70% / 90% / 100% threshold alerts (transfers excluded)
          </p>
        </div>
        <Button size="sm" onClick={openNew}>
          <Plus className="h-4 w-4" /> Create Budget
        </Button>
      </div>

      {budgets.length === 0 ? (
        <EmptyState
          icon={<PieChart className="h-6 w-6" />}
          title="No budgets configured"
          description="Set spending limits for Food, Shopping, or your overall monthly budget to get early warning alerts."
          actionLabel="Create First Budget"
          onAction={openNew}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {budgets.map((b) => {
            const statusBadge =
              b.percentConsumed >= 100 ? (
                <Badge variant="danger">Exceeded ({b.percentConsumed.toFixed(0)}%)</Badge>
              ) : b.percentConsumed >= 90 ? (
                <Badge variant="warning">Critical ({b.percentConsumed.toFixed(0)}%)</Badge>
              ) : b.percentConsumed >= 70 ? (
                <Badge variant="warning">70%+ Alert ({b.percentConsumed.toFixed(0)}%)</Badge>
              ) : (
                <Badge variant="emerald">On Track ({b.percentConsumed.toFixed(0)}%)</Badge>
              );

            return (
              <Card key={b.id} className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--foreground)]">{b.name}</h3>
                      {b.isDemo && <Badge variant="warning">Demo</Badge>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--foreground-muted)]">
                      {b.categoryName ?? "All Expense Categories"} • {b.periodType} •{" "}
                      {formatDisplayDate(b.startDate, dateFmt)} – {formatDisplayDate(b.endDate, dateFmt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {statusBadge}
                    <button
                      type="button"
                      onClick={() => openEdit(b)}
                      className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-[var(--card-hover)] cursor-pointer"
                      aria-label={`Edit ${b.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(b.id)}
                      className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                      aria-label={`Delete ${b.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-baseline justify-between text-xs">
                    <span className="text-[var(--foreground-muted)]">
                      Spent: <strong className="text-[var(--foreground)] tabular-nums">{fmt(b.spentMinor)}</strong>
                    </span>
                    <span className="text-[var(--foreground-muted)]">
                      Allocated: <strong className="text-[var(--foreground)] tabular-nums">{fmt(b.allocatedMinor)}</strong>
                    </span>
                  </div>
                  <ProgressBar value={b.percentConsumed} className="h-2.5" />
                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span className={b.remainingMinor >= 0 ? "text-emerald-400" : "text-rose-400"}>
                      {b.remainingMinor >= 0
                        ? `${fmt(b.remainingMinor)} remaining`
                        : `${fmt(Math.abs(b.remainingMinor))} over budget`}
                    </span>
                    <span className="text-[var(--foreground-subtle)]">
                      Thresholds: 70% • 90% • 100%
                    </span>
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
        title={editing ? "Edit Budget" : "Create Budget"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <Label>Budget Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Monthly Groceries" required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Category Scope</Label>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">All Categories (Overall)</option>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Period Type</Label>
              <Select
                value={periodType}
                onChange={(e) => handlePeriodChange(e.target.value as "monthly" | "weekly" | "custom")}
              >
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom Period</option>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Start Date</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </div>
            <div>
              <Label>End Date</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
            </div>
          </div>
          <div>
            <Label>Allocated Amount ({currency})</Label>
            <Input
              type="text"
              inputMode="decimal"
              value={allocatedStr}
              onChange={(e) => setAllocatedStr(e.target.value)}
              placeholder="0.00"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save Changes" : "Create Budget"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
