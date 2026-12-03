import * as React from "react";
import { Download, FileText } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, saveTextWithDialog } from "@/services/api";
import { exportAnalyticsReportToPdf } from "@/services/pdfExport";
import { useVaultStore } from "@/stores/useVaultStore";
import type { AnalyticsReport, DateRangePreset } from "@/types/finance";
import { formatMinorCurrency } from "@/utils/currency";
import { resolveDatePreset } from "@/utils/date";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { toastError, toastSuccess } from "@/components/ui/ToastContainer";

export function ReportsPage() {
  const { settings } = useVaultStore();
  const [preset, setPreset] = React.useState<DateRangePreset>("this_year");
  const initialRange = resolveDatePreset("this_year");
  const [startDate, setStartDate] = React.useState(initialRange.startDate);
  const [endDate, setEndDate] = React.useState(initialRange.endDate);
  const [report, setReport] = React.useState<AnalyticsReport | null>(null);
  const [loading, setLoading] = React.useState(false);

  const currency = settings?.currency ?? "INR";
  const numFmt = settings?.numberFormat ?? "indian";
  const fmt = (minor: number) => formatMinorCurrency(minor, currency, numFmt);

  const loadReport = React.useCallback(async (s: string, e: string) => {
    setLoading(true);
    try {
      const data = await api.getAnalyticsReport(s, e);
      setReport(data);
    } catch (err) {
      toastError("Failed to generate report", String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadReport(startDate, endDate);
  }, [loadReport, startDate, endDate]);

  const handlePreset = (p: DateRangePreset) => {
    setPreset(p);
    if (p !== "custom") {
      const r = resolveDatePreset(p);
      setStartDate(r.startDate);
      setEndDate(r.endDate);
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await api.exportCsv({ startDate, endDate, limit: 5000 });
      const saved = await saveTextWithDialog(
        `vaultnest-report-${startDate}-to-${endDate}.csv`,
        csv,
        "CSV File",
        ["csv"]
      );
      if (saved) toastSuccess("Report CSV exported");
    } catch (err) {
      toastError("CSV export failed", String(err));
    }
  };

  const handleExportPdf = async () => {
    if (!report || !settings) return;
    try {
      const saved = await exportAnalyticsReportToPdf(report, settings);
      if (saved) toastSuccess("PDF report saved");
    } catch (err) {
      toastError("PDF export failed", String(err));
    }
  };

  const trendData = (report?.monthlyTrends ?? []).map((m) => ({
    name: m.label,
    Income: Math.round(m.incomeMinor / 100),
    Expenses: Math.round(m.expenseMinor / 100),
    Net: Math.round(m.netMinor / 100),
  }));

  const categoryData = (report?.categoryBreakdown ?? []).slice(0, 8).map((c) => ({
    name: c.categoryName,
    Amount: Math.round(c.amountMinor / 100),
    color: c.color,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)]">Reports & Analytics</h1>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Cash flow trends, category spending, account performance, and CSV/PDF exports
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Button size="sm" onClick={handleExportPdf} disabled={!report}>
            <FileText className="h-4 w-4" /> Export PDF
          </Button>
        </div>
      </div>

      {/* Range selector */}
      <div className="flex flex-wrap items-center gap-2">
        {(["this_month", "last_month", "last_3_months", "this_year", "custom"] as DateRangePreset[]).map(
          (p) => (
            <button
              key={p}
              type="button"
              onClick={() => handlePreset(p)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                preset === p
                  ? "bg-emerald-500 text-slate-950 font-semibold"
                  : "border border-[var(--border)] bg-[var(--card)] text-[var(--foreground-muted)]"
              }`}
            >
              {p.replace(/_/g, " ")}
            </button>
          )
        )}
        {preset === "custom" && (
          <div className="flex items-center gap-2 ml-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-xs"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-xs"
            />
          </div>
        )}
      </div>

      {loading && !report ? (
        <Card className="p-8 text-center text-xs text-[var(--foreground-muted)]">
          Calculating analytics...
        </Card>
      ) : (
        report && (
          <>
            {/* Summary KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-5">
                <div className="text-xs text-[var(--foreground-muted)]">Period Income</div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-emerald-400">
                  {fmt(report.totalIncomeMinor)}
                </div>
                <div className="mt-1 text-[11px] text-[var(--foreground-subtle)]">
                  vs prior period:{" "}
                  <span className="font-semibold text-[var(--foreground)]">
                    {report.periodComparison.incomeChangePercent >= 0 ? "+" : ""}
                    {report.periodComparison.incomeChangePercent.toFixed(1)}%
                  </span>
                </div>
              </Card>
              <Card className="p-5">
                <div className="text-xs text-[var(--foreground-muted)]">Period Expenses</div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-rose-400">
                  {fmt(report.totalExpenseMinor)}
                </div>
                <div className="mt-1 text-[11px] text-[var(--foreground-subtle)]">
                  vs prior period:{" "}
                  <span className="font-semibold text-[var(--foreground)]">
                    {report.periodComparison.expenseChangePercent >= 0 ? "+" : ""}
                    {report.periodComparison.expenseChangePercent.toFixed(1)}%
                  </span>
                </div>
              </Card>
              <Card className="p-5">
                <div className="text-xs text-[var(--foreground-muted)]">Net Cash Flow</div>
                <div
                  className={`mt-2 text-2xl font-bold tabular-nums ${
                    report.netCashFlowMinor >= 0 ? "text-sky-400" : "text-rose-400"
                  }`}
                >
                  {fmt(report.netCashFlowMinor)}
                </div>
                <div className="mt-1 text-[11px] text-[var(--foreground-subtle)]">
                  Savings rate: {report.savingsRatePercent.toFixed(1)}%
                </div>
              </Card>
              <Card className="p-5">
                <div className="text-xs text-[var(--foreground-muted)]">Annualized Subscriptions</div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-amber-400">
                  {fmt(report.subscriptionYearlyMinor)}
                </div>
                <div className="mt-1 text-[11px] text-[var(--foreground-subtle)]">
                  ~{fmt(report.subscriptionMonthlyMinor)} / month
                </div>
              </Card>
            </div>

            {/* Charts */}
            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>12-Month Cash Flow & Savings Trend</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                        <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0f172a",
                            borderColor: "#334155",
                            borderRadius: "10px",
                            fontSize: "12px",
                          }}
                        />
                        <Area type="monotone" dataKey="Income" stroke="#10b981" fill="#10b981" fillOpacity={0.18} />
                        <Area type="monotone" dataKey="Expenses" stroke="#f43f5e" fill="#f43f5e" fillOpacity={0.18} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Highest Spending Categories</CardTitle>
                </CardHeader>
                <CardContent>
                  {categoryData.length === 0 ? (
                    <div className="flex h-72 items-center justify-center text-xs text-[var(--foreground-subtle)]">
                      No expense data in selected period.
                    </div>
                  ) : (
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={categoryData} layout="vertical" margin={{ left: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" horizontal={false} />
                          <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                          <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={11} width={100} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0f172a",
                              borderColor: "#334155",
                              borderRadius: "10px",
                              fontSize: "12px",
                            }}
                          />
                          <Bar dataKey="Amount" radius={[0, 6, 6, 0]}>
                            {categoryData.map((c, idx) => (
                              <Cell key={idx} fill={c.color} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Account Performance Table */}
            <Card>
              <CardHeader>
                <CardTitle>Account-Wise Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border)] text-[var(--foreground-muted)]">
                    <tr>
                      <th className="py-2.5 font-medium">Account</th>
                      <th className="py-2.5 font-medium">Type</th>
                      <th className="py-2.5 font-medium text-right">Period Income</th>
                      <th className="py-2.5 font-medium text-right">Period Expenses</th>
                      <th className="py-2.5 font-medium text-right">Current Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {report.accountBreakdown.map((a) => (
                      <tr key={a.accountId}>
                        <td className="py-2.5 font-medium text-[var(--foreground)]">{a.accountName}</td>
                        <td className="py-2.5 capitalize text-[var(--foreground-muted)]">
                          <Badge variant="muted">{a.accountType.replace("_", " ")}</Badge>
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-emerald-400">
                          {fmt(a.incomeMinor)}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-rose-400">
                          {fmt(a.expenseMinor)}
                        </td>
                        <td className="py-2.5 text-right font-semibold tabular-nums text-[var(--foreground)]">
                          {fmt(a.balanceMinor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )
      )}
    </div>
  );
}
