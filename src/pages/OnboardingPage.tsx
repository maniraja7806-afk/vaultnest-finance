import * as React from "react";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import { CURRENCIES, parseToMinorUnits } from "@/utils/currency";
import type { CurrencyCode } from "@/types/finance";
import { Button } from "@/components/ui/Button";
import { Input, Label, Select } from "@/components/ui/Input";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function OnboardingPage() {
  const { settings, updateSettingsState, refreshAll, navigate } = useVaultStore();
  const [step, setStep] = React.useState<1 | 2 | 3>(1);

  const [name, setName] = React.useState("Personal Vault");
  const [currency, setCurrency] = React.useState<CurrencyCode>(settings?.currency ?? "INR");
  const [numberFormat, setNumberFormat] = React.useState<"indian" | "international">(
    settings?.numberFormat ?? "indian"
  );

  const [setupMode, setSetupMode] = React.useState<"fresh" | "demo">("fresh");
  const [accountName, setAccountName] = React.useState("Primary Bank Account");
  const [accountType, setAccountType] = React.useState("savings");
  const [openingBalance, setOpeningBalance] = React.useState("25000");

  const [pin, setPin] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const handleComplete = async () => {
    setSaving(true);
    try {
      await api.updateUserProfile(name.trim() || "VaultNest User", null, "#10b981");

      if (pin.trim().length > 0) {
        await api.setPin(pin.trim());
      }

      if (setupMode === "demo") {
        await api.seedDemoData();
      } else if (accountName.trim().length > 0) {
        const minor = parseToMinorUnits(openingBalance || "0", currency) ?? 0;
        const created = await api.createAccount({
          name: accountName.trim(),
          accountType,
          currency,
          openingBalanceMinor: minor,
          color: "#10b981",
          icon: "landmark",
          notes: "Initial setup account",
        });
        if (settings) {
          await updateSettingsState({
            ...settings,
            currency,
            numberFormat,
            defaultAccountId: created.id,
            onboardingCompleted: true,
          });
        }
      }

      if (settings && setupMode === "demo") {
        await updateSettingsState({
          ...settings,
          currency,
          numberFormat,
          demoModeActive: true,
          onboardingCompleted: true,
        });
      } else if (settings && accountName.trim().length === 0) {
        await updateSettingsState({
          ...settings,
          currency,
          numberFormat,
          onboardingCompleted: true,
        });
      }

      await api.syncNotifications();
      await refreshAll();
      toastSuccess("Welcome to VaultNest!", "Your offline personal finance workspace is ready.");
      navigate("dashboard");
    } catch (err) {
      toastError("Setup failed", String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--background)] p-6">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-2xl rounded-2xl border border-[var(--border-strong)] bg-[var(--card)] p-8 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[var(--foreground)]">
                Welcome to VaultNest
              </h1>
              <p className="text-xs text-[var(--foreground-muted)]">
                Offline-first Personal Finance Management Suite
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--foreground-muted)]">
            <span className={step >= 1 ? "text-emerald-400" : ""}>1. Profile</span>
            <span>•</span>
            <span className={step >= 2 ? "text-emerald-400" : ""}>2. Accounts</span>
            <span>•</span>
            <span className={step >= 3 ? "text-emerald-400" : ""}>3. Security</span>
          </div>
        </div>

        {step === 1 && (
          <div className="mt-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                Personalize your ledger
              </h2>
              <p className="mt-1 text-xs text-[var(--foreground-muted)]">
                All data stays locally on your Windows PC inside an encrypted-at-OS-level SQLite database.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label>Your Name / Workspace Label</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Aarav Sharma" />
              </div>
              <div>
                <Label>Default Currency</Label>
                <Select
                  value={currency}
                  onChange={(e) => {
                    const next = e.target.value as CurrencyCode;
                    setCurrency(next);
                    setNumberFormat(next === "INR" ? "indian" : "international");
                  }}
                >
                  {Object.values(CURRENCIES).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol}) — {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Number Grouping Format</Label>
                <Select
                  value={numberFormat}
                  onChange={(e) => setNumberFormat(e.target.value as "indian" | "international")}
                >
                  <option value="indian">Indian (12,34,567.00)</option>
                  <option value="international">International (1,234,567.00)</option>
                </Select>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <Button onClick={() => setStep(2)}>
                Continue <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                How would you like to start?
              </h2>
              <p className="mt-1 text-xs text-[var(--foreground-muted)]">
                Create your own real financial account or explore with realistic labeled demo data first.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSetupMode("fresh")}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                  setupMode === "fresh"
                    ? "border-emerald-500 bg-emerald-500/10"
                    : "border-[var(--border-strong)] hover:bg-[var(--card-hover)]"
                }`}
              >
                <Wallet className="h-5 w-5 text-emerald-400" />
                <div className="mt-2 text-sm font-semibold text-[var(--foreground)]">Start Fresh</div>
                <p className="mt-1 text-xs text-[var(--foreground-muted)]">
                  Create your first bank, cash, or wallet account with exact opening balance.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSetupMode("demo")}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                  setupMode === "demo"
                    ? "border-emerald-500 bg-emerald-500/10"
                    : "border-[var(--border-strong)] hover:bg-[var(--card-hover)]"
                }`}
              >
                <Sparkles className="h-5 w-5 text-amber-400" />
                <div className="mt-2 text-sm font-semibold text-[var(--foreground)]">Explore Demo Mode</div>
                <p className="mt-1 text-xs text-[var(--foreground-muted)]">
                  Load clearly labeled sample accounts, budgets, bills, and goals. Removable anytime.
                </p>
              </button>
            </div>

            {setupMode === "fresh" && (
              <div className="grid gap-4 rounded-xl border border-[var(--border)] bg-[var(--background-elevated)] p-4 sm:grid-cols-3">
                <div>
                  <Label>Account Name</Label>
                  <Input value={accountName} onChange={(e) => setAccountName(e.target.value)} />
                </div>
                <div>
                  <Label>Account Type</Label>
                  <Select value={accountType} onChange={(e) => setAccountType(e.target.value)}>
                    <option value="savings">Savings Account</option>
                    <option value="current">Current Account</option>
                    <option value="bank">Bank Account</option>
                    <option value="cash_wallet">Cash Wallet</option>
                    <option value="digital_wallet">Digital Wallet</option>
                    <option value="credit_card">Credit Card</option>
                  </Select>
                </div>
                <div>
                  <Label>Opening Balance ({CURRENCIES[currency].symbol})</Label>
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button onClick={() => setStep(3)}>
                Continue <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  Optional Application PIN Lock
                </h2>
                <p className="mt-1 text-xs text-[var(--foreground-muted)]">
                  Protect VaultNest on shared computers with a 4–12 digit PIN (hashed locally with a random salt). Leave blank to skip.
                </p>
              </div>
            </div>

            <div className="max-w-xs">
              <Label>PIN (Optional, 4-12 digits)</Label>
              <Input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                placeholder="Leave blank to skip"
                maxLength={12}
              />
            </div>

            <div className="flex justify-between pt-4">
              <Button variant="outline" onClick={() => setStep(2)}>
                Back
              </Button>
              <Button onClick={handleComplete} loading={saving}>
                <CheckCircle2 className="h-4 w-4" />
                Launch VaultNest
              </Button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
