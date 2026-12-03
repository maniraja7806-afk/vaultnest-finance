import * as React from "react";
import { Download, HardDriveDownload, ShieldAlert, Upload } from "lucide-react";
import { api, pickTextFile, saveTextWithDialog } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Input";
import { ConfirmDialog } from "@/components/ui/Modal";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function BackupPage() {
  const { settings, updateSettingsState, refreshAll } = useVaultStore();
  const [backupDir, setBackupDir] = React.useState(settings?.backupDirectory ?? "");
  const [autoBackup, setAutoBackup] = React.useState(settings?.autoBackupEnabled ?? false);
  const [pendingRestoreJson, setPendingRestoreJson] = React.useState<string | null>(null);
  const [pendingRestoreName, setPendingRestoreName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const handleExportJson = async () => {
    setBusy(true);
    try {
      const json = await api.exportJsonBackup();
      const dateStr = new Date().toISOString().slice(0, 10);
      const saved = await saveTextWithDialog(
        `vaultnest-backup-${dateStr}.json`,
        json,
        "VaultNest JSON Backup",
        ["json"]
      );
      if (saved) {
        if (settings) {
          await updateSettingsState({ ...settings, lastBackupAt: new Date().toISOString() });
        }
        toastSuccess("Backup exported", "Full JSON snapshot saved safely.");
      }
    } catch (err) {
      toastError("Backup failed", String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleQuickBackupToFolder = async () => {
    if (!backupDir.trim()) {
      toastError("Backup folder required", "Specify a local backup directory path first.");
      return;
    }
    setBusy(true);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const sep = backupDir.includes("\\") ? "\\" : "/";
      const target = `${backupDir.replace(/[\\/]+$/, "")}${sep}vaultnest-backup-${dateStr}.json`;
      await api.saveJsonBackupToFile(target);
      await refreshAll();
      toastSuccess("Backup saved", `Snapshot written to ${target}`);
    } catch (err) {
      toastError("Backup write failed", String(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePickRestoreNative = async () => {
    const picked = await pickTextFile("Select VaultNest JSON Backup", ["json"]);
    if (picked) {
      setPendingRestoreName(picked.name);
      setPendingRestoreJson(picked.content);
    }
  };

  const handleBrowserRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingRestoreName(file.name);
    setPendingRestoreJson(await file.text());
  };

  const confirmRestore = async () => {
    if (!pendingRestoreJson) return;
    setBusy(true);
    try {
      await api.restoreJsonBackup(pendingRestoreJson);
      setPendingRestoreJson(null);
      await refreshAll();
      toastSuccess("Backup restored", "All accounts, transactions, budgets, and goals restored.");
    } catch (err) {
      toastError("Restore failed", String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBackupPrefs = async () => {
    if (!settings) return;
    await updateSettingsState({
      ...settings,
      backupDirectory: backupDir.trim(),
      autoBackupEnabled: autoBackup,
    });
    toastSuccess("Backup preferences updated");
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--foreground)]">Backup & Restore</h1>
        <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
          Create portable JSON snapshots of your entire SQLite ledger and restore safely with transactional integrity
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <HardDriveDownload className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--foreground)]">Export Full JSON Backup</h2>
              <p className="text-xs text-[var(--foreground-muted)]">
                Last backup: {settings?.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleString() : "Never"}
              </p>
            </div>
          </div>
          <Button size="sm" onClick={handleExportJson} loading={busy}>
            <Download className="h-4 w-4" /> Export Backup File
          </Button>
        </div>

        <div className="border-t border-[var(--border)] pt-4 space-y-3">
          <Label>Default Backup Directory</Label>
          <div className="flex flex-wrap gap-2">
            <Input
              value={backupDir}
              onChange={(e) => setBackupDir(e.target.value)}
              className="flex-1 min-w-[240px]"
            />
            <Button variant="secondary" size="sm" onClick={handleQuickBackupToFolder} loading={busy}>
              Save Snapshot Here
            </Button>
          </div>
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
              <input
                type="checkbox"
                checked={autoBackup}
                onChange={(e) => setAutoBackup(e.target.checked)}
              />
              Enable automatic backup preference reminder
            </label>
            <Button variant="outline" size="sm" onClick={handleSaveBackupPrefs}>
              Save Backup Preferences
            </Button>
          </div>
        </div>
      </Card>

      <Card className="p-6 space-y-4 border-amber-500/30">
        <div className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">Restore From JSON Backup</h2>
            <p className="mt-1 text-xs text-[var(--foreground-muted)]">
              Restoring replaces current financial records atomically inside an SQLite transaction. VaultNest will ask for explicit confirmation before overwriting any data.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handlePickRestoreNative}>
            <Upload className="h-4 w-4" /> Choose Backup JSON
          </Button>
          <label className="inline-flex cursor-pointer items-center rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--card-hover)]">
            Select Local JSON
            <input type="file" accept=".json" onChange={handleBrowserRestore} className="hidden" />
          </label>
        </div>
      </Card>

      <ConfirmDialog
        open={!!pendingRestoreJson}
        onClose={() => setPendingRestoreJson(null)}
        onConfirm={confirmRestore}
        title="Confirm Backup Restoration"
        message={`Restore "${pendingRestoreName}"? This will replace your current accounts, transactions, budgets, goals, bills, and debts with the backup contents.`}
        confirmLabel="Overwrite & Restore"
        loading={busy}
      />
    </div>
  );
}
