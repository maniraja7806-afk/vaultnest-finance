import { Database, Lock, ShieldCheck, Wallet } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card className="p-7">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <ShieldCheck className="h-8 w-8" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-[var(--foreground)]">VaultNest</h1>
              <Badge variant="emerald">v1.0.0</Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--foreground-muted)]">
              Personal Finance Management Suite for Windows Desktop
            </p>
          </div>
        </div>

        <p className="mt-5 text-xs leading-relaxed text-[var(--foreground-muted)]">
          VaultNest is built for individuals, students, employees, and families who want complete visibility over their money without uploading sensitive financial history to third-party servers.
        </p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5 space-y-2">
          <Database className="h-5 w-5 text-emerald-400" />
          <h2 className="text-sm font-semibold text-[var(--foreground)]">100% Local SQLite</h2>
          <p className="text-xs text-[var(--foreground-muted)]">
            Normalized 16-table SQLite database with WAL mode, migrations, and zero external telemetry.
          </p>
        </Card>
        <Card className="p-5 space-y-2">
          <Wallet className="h-5 w-5 text-sky-400" />
          <h2 className="text-sm font-semibold text-[var(--foreground)]">Minor-Unit Precision</h2>
          <p className="text-xs text-[var(--foreground-muted)]">
            All monetary math runs in integer minor units (paise/cents) in Rust to eliminate rounding drift.
          </p>
        </Card>
        <Card className="p-5 space-y-2">
          <Lock className="h-5 w-5 text-amber-400" />
          <h2 className="text-sm font-semibold text-[var(--foreground)]">Privacy & PIN Lock</h2>
          <p className="text-xs text-[var(--foreground-muted)]">
            Salted SHA-256 PIN lock, configurable inactivity auto-lock, and portable JSON backups.
          </p>
        </Card>
      </div>

      <Card className="p-5 text-xs text-[var(--foreground-muted)] space-y-1.5">
        <div className="font-semibold text-[var(--foreground)]">Technology Stack</div>
        <div>Desktop Runtime: Tauri 2 (Rust Backend)</div>
        <div>Frontend: React 19 + TypeScript + Vite + Tailwind CSS + Zustand + Recharts + Framer Motion</div>
        <div>Database: Bundled SQLite via rusqlite with transactional integrity</div>
      </Card>
    </div>
  );
}
