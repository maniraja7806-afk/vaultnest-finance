import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { AnalyticsReport, ApplicationSettings } from "@/types/finance";
import { formatMinorCurrency } from "@/utils/currency";
import { saveBinaryWithDialog } from "@/services/api";

export async function exportAnalyticsReportToPdf(
  report: AnalyticsReport,
  settings: ApplicationSettings
): Promise<boolean> {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const fmt = (minor: number) =>
    formatMinorCurrency(minor, settings.currency, settings.numberFormat);

  doc.setFillColor(10, 17, 32);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 86, "F");

  doc.setTextColor(16, 185, 129);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("VaultNest – Financial Analytics Report", 40, 38);

  doc.setTextColor(203, 213, 225);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Period: ${report.startDate} to ${report.endDate}  |  Currency: ${settings.currency}`, 40, 58);

  autoTable(doc, {
    startY: 105,
    head: [["Metric", "Value"]],
    body: [
      ["Total Income", fmt(report.totalIncomeMinor)],
      ["Total Expenses", fmt(report.totalExpenseMinor)],
      ["Net Cash Flow", fmt(report.netCashFlowMinor)],
      ["Savings Rate", `${report.savingsRatePercent.toFixed(1)}%`],
      ["Est. Monthly Subscriptions", fmt(report.subscriptionMonthlyMinor)],
      ["Est. Yearly Subscriptions", fmt(report.subscriptionYearlyMinor)],
    ],
    theme: "grid",
    headStyles: { fillColor: [16, 185, 129], textColor: [10, 17, 32] },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260;

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("Category-Wise Expense Breakdown", 40, afterSummaryY + 26);

  autoTable(doc, {
    startY: afterSummaryY + 34,
    head: [["Category", "Transactions", "Share", "Amount"]],
    body:
      report.categoryBreakdown.length > 0
        ? report.categoryBreakdown.map((c) => [
            c.categoryName,
            String(c.txCount),
            `${c.percent.toFixed(1)}%`,
            fmt(c.amountMinor),
          ])
        : [["No expense records in selected period", "0", "0%", fmt(0)]],
    theme: "striped",
    headStyles: { fillColor: [15, 23, 42], textColor: [248, 250, 252] },
  });

  const afterCatY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 450;

  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("Account-Wise Balances & Period Flow", 40, afterCatY + 26);

  autoTable(doc, {
    startY: afterCatY + 34,
    head: [["Account", "Type", "Income", "Expenses", "Current Balance"]],
    body:
      report.accountBreakdown.length > 0
        ? report.accountBreakdown.map((a) => [
            a.accountName,
            a.accountType,
            fmt(a.incomeMinor),
            fmt(a.expenseMinor),
            fmt(a.balanceMinor),
          ])
        : [["No accounts configured", "-", fmt(0), fmt(0), fmt(0)]],
    theme: "striped",
    headStyles: { fillColor: [15, 23, 42], textColor: [248, 250, 252] },
  });

  const arrayBuffer = doc.output("arraybuffer");
  const bytes = new Uint8Array(arrayBuffer);
  return saveBinaryWithDialog(
    `vaultnest-report-${report.startDate}-to-${report.endDate}.pdf`,
    bytes,
    "PDF Document",
    ["pdf"]
  );
}
