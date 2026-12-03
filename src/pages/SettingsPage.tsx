import * as React from "react";
import { Database, Lock, Save, Sparkles, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import type { ApplicationSettings, CurrencyCode } from "@/types/finance";
import { CURRENCIES } from "@/utils/currency";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Label, Select } from "@/components/ui/Input";
import { ConfirmDialog } from "@/components/ui/Modal";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function SettingsPage() {
  const { settings, userProfile, accounts, refreshAll, updateSettingsState, navigate } = useVaultStore();
  const [form, setForm] = React.useState<ApplicationSettings | null>(settings);
  const [profileName, setProfileName] = React.useState(userProfile?.name ?? "");
  const [profileEmail, setProfileEmail] = React.useState(userProfile?.email ?? "");
  const [newPin, setNewPin] = React.useState("");
  const [clearDemoConfirm, setClearDemoConfirm] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setForm(settings);
  }, [settings]);

  React.useEffect(() => {
    if (userProfile) {
      setProfileName(userProfile.name);
      setProfileEmail(userProfile.email ?? "");
    }
  }, [userProfile]);

  if (!form) return null;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateUserProfile(
        profileName.trim() || "VaultNest User",
        profileEmail.trim() || null,
        userProfile?.avatarColor ?? "#10b981"
      );
      await updateSettingsState(form);
      await refreshAll();
      toastSuccess("Settings saved");
    } catch (err) {
      toastError("Save failed", String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSetPin = async () => {
    try {
      await api.setPin(newPin.trim() || null);
      setNewPin("");
      await refreshAll();
      toastSuccess(newPin.trim() ? "PIN lock enabled" : "PIN lock removed");
    } catch (err) {
      toastError("PIN update failed", String(err));
    }
  };

  const handleSeedDemo = async () => {
    try {
      await api.seedDemoData();
      await api.syncNotifications();
      await refreshAll();
      toastSuccess("Demo mode enabled", "Realistic sample accounts and transactions added.");
    } catch (err) {
      toastError("Demo seed failed", String(err));
    }
  };

  const handleClearDemo = async () => {
    try {
      await api.clearDemoData();
      setClearDemoConfirm(false);
      await refreshAll();
      toastSuccess("Demo data cleared", "All sample records removed safely.");
    } catch (err) {
      toastError("Clear failed", String(err));
    }
  };

  const handleMaintenance = async () => {
    try {
      const msg = await api.runDbMaintenance();
      toastSuccess("Database Maintenance", msg);
    } catch (err) {
      toastError("Maintenance failed", String(err));
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Settings</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Configure preferences, security lock, demo data, and database maintenance
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => navigate("backup")}>
          Open Backup & Restore
        </Button>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        <Card className="p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">Profile & Localization</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Profile Name</Label>
              <Input value={profileName} onChange={(e) => setProfileName(e.target.value)} />
            </div>
            <div>
              <Label>Email (Optional, local only)</Label>
              <Input value={profileEmail} onChange={(e) => setProfileEmail(e.target.value)} />
            </div>
            <div>
              <Label>Default Currency</Label>
              <Select
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value as CurrencyCode })}
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Number Format</Label>
              <Select
                value={form.numberFormat}
                onChange={(e) =>
                  setForm({ ...form, numberFormat: e.target.value as "indian" | "international" })
                }
              >
                <option value="indian">Indian (12,34,567.00)</option>
                <option value="international">International (1,234,567.00)</option>
              </Select>
            </div>
            <div>
              <Label>Date Format</Label>
              <Select
                value={form.dateFormat}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dateFormat: e.target.value as ApplicationSettings["dateFormat"],
                  })
                }
              >
                <option value="DD MMM YYYY">03 Dec 2026</option>
                <option value="DD/MM/YYYY">03/12/2026</option>
                <option value="MM/DD/YYYY">12/03/2026</option>
                <option value="YYYY-MM-DD">2026-12-03</option>
              </Select>
            </div>
            <div>
              <Label>Theme</Label>
              <Select
                value={form.theme}
                onChange={(e) => setForm({ ...form, theme: e.target.value as "dark" | "light" })}
              >
                <option value="dark">Dark Navy & Emerald</option>
                <option value="light">Light Crisp Slate</option>
              </Select>
            </div>
            <div>
              <Label>Language</Label>
              <Select
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
              >
                <option value="en">English (Default)</option>
              </Select>
            </div>
            <div>
              <Label>Default Account</Label>
              <Select
                value={form.defaultAccountId ?? ""}
                onChange={(e) => setForm({ ...form, defaultAccountId: e.target.value || null })}
              >
                <option value="">None</option>
                {accounts
                  .filter((a) => !a.isArchived)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </Select>
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">Notifications & Auto-Lock</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["notifyBills", "Bill due & overdue alerts"],
                ["notifySubscriptions", "Subscription renewal reminders"],
                ["notifyBudgets", "Budget threshold alerts (70% / 90% / 100%)"],
                ["notifyGoals", "Savings goal milestones"],
                ["desktopNotifications", "Native Windows desktop notifications"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 pt-2">
            <div>
              <Label>Bill Reminder Lead Time (days)</Label>
              <Input
                type="number"
                min={1}
                max={30}
                value={form.billReminderDays}
                onChange={(e) => setForm({ ...form, billReminderDays: Number(e.target.value) || 5 })}
              />
            </div>
            <div>
              <Label>Auto-Lock After Inactivity (minutes, 0 = off)</Label>
              <Input
                type="number"
                min={0}
                max={120}
                value={form.autoLockMinutes}
                onChange={(e) => setForm({ ...form, autoLockMinutes: Number(e.target.value) || 0 })}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={saving}>
              <Save className="h-4 w-4" /> Save Preferences
            </Button>
          </div>
        </Card>
      </form>

      {/* PIN Security */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            Application PIN Lock ({userProfile?.hasPin ? "Enabled" : "Disabled"})
          </h2>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-60">
            <Label>New PIN (4–12 digits)</Label>
            <Input
              type="password"
              inputMode="numeric"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter new PIN"
              maxLength={12}
            />
          </div>
          <Button type="button" size="sm" onClick={handleSetPin} disabled={newPin.length < 4}>
            {userProfile?.hasPin ? "Update PIN" : "Enable PIN"}
          </Button>
          {userProfile?.hasPin && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                await api.setPin(null);
                await refreshAll();
                toastSuccess("PIN Lock Disabled");
              }}
            >
              Remove PIN
            </Button>
          )}
        </div>
      </Card>

      {/* Demo Mode & Database Maintenance */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card className="p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-[var(--foreground)]">Demo Data Mode</h2>
          </div>
          <p className="text-xs text-[var(--foreground-muted)]">
            Seed clearly labeled sample records to explore VaultNest, or safely wipe all demo entries without affecting real data.
          </p>
          <div className="flex gap-2 pt-1">
            {!settings?.demoModeActive ? (
              <Button size="sm" variant="secondary" onClick={handleSeedDemo}>
                Load Demo Data
              </Button>
            ) : (
              <Button size="sm" variant="danger" onClick={() => setClearDemoConfirm(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Remove Demo Data
              </Button>
            )}
          </div>
        </Card>

        <Card className="p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-[var(--foreground)]">Database Maintenance</h2>
          </div>
          <p className="text-xs text-[var(--foreground-muted)]">
            Run SQLite WAL checkpoint, VACUUM, and ANALYZE to compact storage and optimize query plans.
          </p>
          <Button size="sm" variant="outline" onClick={handleMaintenance}>
            Run Maintenance Now
          </Button>
        </Card>
      </div>

      <ConfirmDialog
        open={clearDemoConfirm}
        onClose={() => setClearDemoConfirm(false)}
        onConfirm={handleClearDemo}
        title="Remove All Demo Data"
        message="This permanently removes all rows tagged as Demo while keeping your user-created accounts and transactions intact."
        confirmLabel="Remove Demo Data"
      />
    </div>
  );
}
