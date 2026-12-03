import type { ApplicationSettings, DateRangePreset } from "@/types/finance";

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function formatDisplayDate(
  isoDate: string | null | undefined,
  format: ApplicationSettings["dateFormat"] = "DD MMM YYYY"
): string {
  if (!isoDate) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const [, yyyy, mm, dd] = match;
  const monthIdx = Number.parseInt(mm, 10) - 1;
  const mon = MONTHS_SHORT[monthIdx] ?? mm;

  switch (format) {
    case "DD/MM/YYYY":
      return `${dd}/${mm}/${yyyy}`;
    case "MM/DD/YYYY":
      return `${mm}/${dd}/${yyyy}`;
    case "YYYY-MM-DD":
      return `${yyyy}-${mm}-${dd}`;
    case "DD MMM YYYY":
    default:
      return `${dd} ${mon} ${yyyy}`;
  }
}

export function resolveDatePreset(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  referenceDate: Date = new Date()
): { startDate: string; endDate: string } {
  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth();
  const d = referenceDate.getDate();

  switch (preset) {
    case "today": {
      const today = toIsoDate(new Date(y, m, d));
      return { startDate: today, endDate: today };
    }
    case "this_week": {
      const dayOfWeek = referenceDate.getDay(); // 0=Sun..6=Sat
      const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const start = new Date(y, m, d + mondayOffset);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
    case "this_month": {
      const start = new Date(y, m, 1);
      const end = new Date(y, m + 1, 0);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
    case "last_month": {
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 0);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
    case "last_3_months": {
      const start = new Date(y, m - 2, 1);
      const end = new Date(y, m + 1, 0);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
    case "this_year": {
      return {
        startDate: `${y}-01-01`,
        endDate: `${y}-12-31`,
      };
    }
    case "custom": {
      const fallback = resolveDatePreset("this_month", undefined, undefined, referenceDate);
      return {
        startDate: customStart || fallback.startDate,
        endDate: customEnd || fallback.endDate,
      };
    }
  }
}

export function daysUntil(isoDate: string, reference: Date = new Date()): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return 0;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const base = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
  return Math.round((target.getTime() - base.getTime()) / (1000 * 60 * 60 * 24));
}
