import * as React from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { api, pickTextFile, type CsvImportRowInput, type CsvPreviewRow } from "@/services/api";
import { normalizeCsvDate, parseCsvText } from "@/services/csvParser";
import { useVaultStore } from "@/stores/useVaultStore";
import { formatMinorCurrency, parseToMinorUnits } from "@/utils/currency";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Label, Select } from "@/components/ui/Input";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function ImportPage() {
  const { accounts, categories, settings, refreshAll, navigate } = useVaultStore();
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const [fileName, setFileName] = React.useState("");
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [rawRows, setRawRows] = React.useState<string[][]>([]);

  const [dateCol, setDateCol] = React.useState(0);
  const [descCol, setDescCol] = React.useState(1);
  const [amountCol, setAmountCol] = React.useState(2);
  const [typeCol, setTypeCol] = React.useState<number>(-1);
  const [defaultType, setDefaultType] = React.useState<"expense" | "income">("expense");

  const [accountId, setAccountId] = React.useState(activeAccounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = React.useState("");
  const [skipDuplicates, setSkipDuplicates] = React.useState(true);
  const [preview, setPreview] = React.useState<CsvPreviewRow[]>([]);
  const [mappedRows, setMappedRows] = React.useState<CsvImportRowInput[]>([]);
  const [busy, setBusy] = React.useState(false);

  const handleLoadText = (name: string, text: string) => {
    const parsed = parseCsvText(text);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      toastError("Empty CSV", "The selected file has no header or data rows.");
      return;
    }
    setFileName(name);
    setHeaders(parsed.headers);
    setRawRows(parsed.rows);
    setPreview([]);

    // Best-effort column auto-detection
    const lower = parsed.headers.map((h) => h.toLowerCase());
    const dIdx = lower.findIndex((h) => h.includes("date"));
    const descIdx = lower.findIndex((h) => h.includes("desc") || h.includes("narration") || h.includes("memo"));
    const amtIdx = lower.findIndex((h) => h.includes("amount") || h.includes("value"));
    const tIdx = lower.findIndex((h) => h.includes("type"));

    setDateCol(dIdx >= 0 ? dIdx : 0);
    setDescCol(descIdx >= 0 ? descIdx : Math.min(1, parsed.headers.length - 1));
    setAmountCol(amtIdx >= 0 ? amtIdx : Math.min(2, parsed.headers.length - 1));
    setTypeCol(tIdx);
  };

  const handlePickNative = async () => {
    const picked = await pickTextFile("Select CSV Statement", ["csv", "txt"]);
    if (picked) handleLoadText(picked.name, picked.content);
  };

  const handleBrowserFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleLoadText(file.name, text);
  };

  const handleGeneratePreview = async () => {
    if (!accountId) {
      toastError("Select an account", "Choose a target account before previewing.");
      return;
    }
    const built: CsvImportRowInput[] = rawRows.map((cols) => {
      const rawDate = cols[dateCol] ?? "";
      const rawDesc = cols[descCol] ?? "";
      const rawAmt = cols[amountCol] ?? "";
      const rawType = typeCol >= 0 ? (cols[typeCol] ?? "").toLowerCase() : "";

      let txType = defaultType;
      if (rawType.includes("inc") || rawType.includes("credit") || rawType === "cr") {
        txType = "income";
      } else if (rawType.includes("exp") || rawType.includes("debit") || rawType === "dr") {
        txType = "expense";
      }

      const parsedMinor = parseToMinorUnits(rawAmt, currency);
      if (parsedMinor !== null && parsedMinor < 0 && typeCol < 0) {
        txType = "expense";
      }

      return {
        txDate: normalizeCsvDate(rawDate),
        txType,
        description: rawDesc,
        amountMinor: Math.abs(parsedMinor ?? 0),
        accountId,
        categoryId: categoryId || null,
        paymentMethod: "other",
        notes: `Imported from ${fileName}`,
      };
    });

    setBusy(true);
    try {
      const prev = await api.previewCsvImport(built);
      setMappedRows(built);
      setPreview(prev);
    } catch (err) {
      toastError("Preview failed", String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCommitImport = async () => {
    const hasErrors = preview.some((p) => p.validationError);
    if (hasErrors) {
      toastError("Validation errors", "Fix or remove invalid rows in your CSV before importing.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.commitCsvImport(mappedRows, skipDuplicates);
      toastSuccess(
        "CSV Import Complete",
        `Imported ${res.importedCount} transaction(s), skipped ${res.skippedDuplicates} duplicate(s).`
      );
      await refreshAll();
      navigate("transactions");
    } catch (err) {
      toastError("Import failed", String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--foreground)]">Import Transactions (CSV)</h1>
        <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
          Map columns, validate amounts & dates, detect duplicates, and preview before saving to SQLite
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--foreground)]">
                {fileName || "Choose a CSV file"}
              </div>
              <div className="text-xs text-[var(--foreground-muted)]">
                {rawRows.length > 0 ? `${rawRows.length} data row(s) detected` : "Supports standard bank & expense CSV exports"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handlePickNative}>
              <Upload className="h-4 w-4" /> Browse File
            </Button>
            <label className="inline-flex cursor-pointer items-center rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--card-hover)]">
              Select Local CSV
              <input type="file" accept=".csv,.txt" onChange={handleBrowserFile} className="hidden" />
            </label>
          </div>
        </div>

        {headers.length > 0 && (
          <div className="border-t border-[var(--border)] pt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <Label>Date Column</Label>
                <Select value={dateCol} onChange={(e) => setDateCol(Number(e.target.value))}>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Description Column</Label>
                <Select value={descCol} onChange={(e) => setDescCol(Number(e.target.value))}>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Amount Column</Label>
                <Select value={amountCol} onChange={(e) => setAmountCol(Number(e.target.value))}>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Type Column (Optional)</Label>
                <Select value={typeCol} onChange={(e) => setTypeCol(Number(e.target.value))}>
                  <option value={-1}>Use default type below</option>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Default Type</Label>
                <Select
                  value={defaultType}
                  onChange={(e) => setDefaultType(e.target.value as "expense" | "income")}
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </Select>
              </div>
              <div>
                <Label>Target Account</Label>
                <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Assign Category (Optional)</Label>
                <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.kind})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                />
                Automatically skip matching duplicate transactions
              </label>
              <Button size="sm" onClick={handleGeneratePreview} loading={busy}>
                Preview & Validate Import
              </Button>
            </div>
          </div>
        )}
      </Card>

      {preview.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
            <div className="text-sm font-semibold text-[var(--foreground)]">
              Import Preview ({preview.length} rows)
            </div>
            <Button size="sm" onClick={handleCommitImport} loading={busy}>
              <CheckCircle2 className="h-4 w-4" /> Commit Import
            </Button>
          </div>
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--background-elevated)] text-[var(--foreground-muted)]">
                <tr>
                  <th className="px-4 py-2.5">#</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Description</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {preview.map((row) => (
                  <tr key={row.rowNumber}>
                    <td className="px-4 py-2.5 text-[var(--foreground-muted)]">{row.rowNumber}</td>
                    <td className="px-4 py-2.5">{row.txDate}</td>
                    <td className="px-4 py-2.5 capitalize">{row.txType}</td>
                    <td className="px-4 py-2.5">{row.description}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmt(row.amountMinor)}</td>
                    <td className="px-4 py-2.5">
                      {row.validationError ? (
                        <Badge variant="danger">
                          <AlertTriangle className="h-3 w-3" /> {row.validationError}
                        </Badge>
                      ) : row.isDuplicate ? (
                        <Badge variant="warning">Duplicate</Badge>
                      ) : (
                        <Badge variant="emerald">Ready</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
