import { ArrowLeft, ArrowDownLeft, ArrowUpRight, ArrowLeftRight } from "lucide-react";
import { useVaultStore } from "@/stores/useVaultStore";
import { formatMinorCurrency } from "@/utils/currency";
import { formatDisplayDate } from "@/utils/date";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export function AccountDetailsPage() {
  const { accounts, transactions, selectedAccountId, settings, navigate } = useVaultStore();
  const account = accounts.find((a) => a.id === selectedAccountId) ?? accounts[0];

  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const dateFmt = settings?.dateFormat ?? "DD MMM YYYY";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  if (!account) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" onClick={() => navigate("accounts")}>
          <ArrowLeft className="h-4 w-4" /> Back to Accounts
        </Button>
        <p className="text-sm text-[var(--foreground-muted)]">No account selected.</p>
      </div>
    );
  }

  const accTxs = transactions.filter((t) => t.accountId === account.id);
  const totalInflow = accTxs
    .filter((t) => t.txType === "income")
    .reduce((sum, t) => sum + t.amountMinor, 0);
  const totalOutflow = accTxs
    .filter((t) => t.txType === "expense")
    .reduce((sum, t) => sum + t.amountMinor, 0);
  const totalTransfers = accTxs
    .filter((t) => t.txType === "transfer_in" || t.txType === "transfer_out")
    .length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate("accounts")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-[var(--foreground)]">{account.name}</h1>
              {account.isArchived && <Badge variant="muted">Archived</Badge>}
            </div>
            <p className="text-xs capitalize text-[var(--foreground-muted)]">
              {account.accountType.replace("_", " ")} • {account.notes || "No notes"}
            </p>
          </div>
        </div>
        {!account.isArchived && (
          <Button size="sm" onClick={() => navigate("transaction-form", { editTx: null })}>
            Add Transaction
          </Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-[var(--foreground-muted)]">Current Balance</div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-[var(--foreground)]">
            {fmt(account.currentBalanceMinor)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--foreground-muted)]">Opening Balance</div>
          <div className="mt-1.5 text-xl font-bold tabular-nums text-[var(--foreground)]">
            {fmt(account.openingBalanceMinor)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--foreground-muted)]">Total Income</div>
          <div className="mt-1.5 text-xl font-bold tabular-nums text-emerald-400">
            {fmt(totalInflow)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--foreground-muted)]">Total Expenses</div>
          <div className="mt-1.5 text-xl font-bold tabular-nums text-rose-400">
            {fmt(totalOutflow)}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            Account Transaction History ({accTxs.length} entries, {totalTransfers} transfer legs)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {accTxs.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--foreground-subtle)]">
              No transactions recorded for this account yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {accTxs.map((tx) => {
                const isInc = tx.txType === "income" || tx.txType === "transfer_in";
                const isTr = tx.txType === "transfer_in" || tx.txType === "transfer_out";
                return (
                  <div key={tx.id} className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                          isTr
                            ? "bg-sky-500/15 text-sky-400"
                            : isInc
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-rose-500/15 text-rose-400"
                        }`}
                      >
                        {isTr ? (
                          <ArrowLeftRight className="h-4 w-4" />
                        ) : isInc ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[var(--foreground)]">
                          {tx.description}
                        </div>
                        <div className="text-[11px] text-[var(--foreground-muted)]">
                          {tx.categoryName ?? (isTr ? "Transfer" : "Uncategorized")} •{" "}
                          {formatDisplayDate(tx.txDate, dateFmt)}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`text-sm font-semibold tabular-nums ${
                        isTr ? "text-sky-400" : isInc ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {isInc ? "+" : "-"}
                      {fmt(tx.amountMinor)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
