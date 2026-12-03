import * as React from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { api } from "@/services/api";
import { useVaultStore } from "@/stores/useVaultStore";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export function PinLockScreen() {
  const { userProfile, setLocked } = useVaultStore();
  const [pin, setPin] = React.useState("");
  const [error, setError] = React.useState("");
  const [checking, setChecking] = React.useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) {
      setError("Enter your PIN.");
      return;
    }
    setChecking(true);
    setError("");
    try {
      const ok = await api.verifyPin(pin);
      if (ok) {
        setPin("");
        setLocked(false);
      } else {
        setError("Incorrect PIN. Please try again.");
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060911] p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-[#0d1424] p-7 shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-center text-lg font-bold text-white">VaultNest Locked</h1>
        <p className="mt-1 text-center text-xs text-slate-400">
          Signed in as <span className="text-slate-200 font-medium">{userProfile?.name ?? "User"}</span>. Enter your PIN to unlock local financial data.
        </p>

        <form onSubmit={handleUnlock} className="mt-6 space-y-4">
          <Input
            type="password"
            inputMode="numeric"
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Enter PIN"
            aria-label="Application PIN"
            className="text-center tracking-widest text-base"
          />
          {error && <p className="text-center text-xs text-rose-400">{error}</p>}
          <Button type="submit" className="w-full" loading={checking}>
            <ShieldCheck className="h-4 w-4" />
            Unlock VaultNest
          </Button>
        </form>
      </div>
    </div>
  );
}
