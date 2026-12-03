import * as React from "react";
import { Plus, Tags, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Input, Label, Select } from "@/components/ui/Input";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

const CAT_COLORS = ["#10b981", "#f97316", "#38bdf8", "#8b5cf6", "#ec4899", "#ef4444", "#eab308", "#14b8a6"];

export function CategoriesPage() {
  const { categories, refreshAll } = useVaultStore();
  const [modalOpen, setModalOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState<"expense" | "income">("expense");
  const [color, setColor] = React.useState("#10b981");
  const [saving, setSaving] = React.useState(false);

  const expenseCats = categories.filter((c) => c.kind === "expense");
  const incomeCats = categories.filter((c) => c.kind === "income");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await api.createCategory({ name: name.trim(), kind, color, icon: "tag" });
      toastSuccess("Category added", `${name.trim()} created.`);
      setModalOpen(false);
      setName("");
      await refreshAll();
    } catch (err) {
      toastError("Failed to create category", String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, catName: string) => {
    try {
      await api.deleteCategory(id);
      toastSuccess("Category deleted", `${catName} removed.`);
      await refreshAll();
    } catch (err) {
      toastError("Cannot delete category", String(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Categories</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Organize income sources and expense buckets with custom categories
          </p>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" /> New Custom Category
        </Button>
      </div>

      <div className="space-y-5">
        <div>
          <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
            Expense Categories ({expenseCats.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {expenseCats.map((c) => (
              <Card key={c.id} className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-950"
                    style={{ backgroundColor: c.color }}
                  >
                    <Tags className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--foreground)]">{c.name}</div>
                    <div className="text-[10px] text-[var(--foreground-subtle)]">
                      {c.isDefault ? "Default" : "Custom"}
                    </div>
                  </div>
                </div>
                {!c.isDefault ? (
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id, c.name)}
                    aria-label={`Delete ${c.name}`}
                    className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <Badge variant="muted">Core</Badge>
                )}
              </Card>
            ))}
          </div>
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
            Income Categories ({incomeCats.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {incomeCats.map((c) => (
              <Card key={c.id} className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-950"
                    style={{ backgroundColor: c.color }}
                  >
                    <Tags className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--foreground)]">{c.name}</div>
                    <div className="text-[10px] text-[var(--foreground-subtle)]">
                      {c.isDefault ? "Default" : "Custom"}
                    </div>
                  </div>
                </div>
                {!c.isDefault ? (
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id, c.name)}
                    aria-label={`Delete ${c.name}`}
                    className="rounded p-1.5 text-[var(--foreground-muted)] hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <Badge variant="muted">Core</Badge>
                )}
              </Card>
            ))}
          </div>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Custom Category">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <Label>Category Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Pet Care" required />
          </div>
          <div>
            <Label>Type</Label>
            <Select value={kind} onChange={(e) => setKind(e.target.value as "expense" | "income")}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </Select>
          </div>
          <div>
            <Label>Color</Label>
            <div className="flex gap-2">
              {CAT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full cursor-pointer ${
                    color === c ? "ring-2 ring-white ring-offset-2 ring-offset-slate-900" : ""
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create Category
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
