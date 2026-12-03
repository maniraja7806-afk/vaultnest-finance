import type { CurrencyCode } from "@/types/finance";

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  minorDigits: number;
  defaultLocale: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  INR: { code: "INR", symbol: "₹", name: "Indian Rupee", minorDigits: 2, defaultLocale: "en-IN" },
  USD: { code: "USD", symbol: "$", name: "US Dollar", minorDigits: 2, defaultLocale: "en-US" },
  EUR: { code: "EUR", symbol: "€", name: "Euro", minorDigits: 2, defaultLocale: "de-DE" },
  GBP: { code: "GBP", symbol: "£", name: "British Pound", minorDigits: 2, defaultLocale: "en-GB" },
  JPY: { code: "JPY", symbol: "¥", name: "Japanese Yen", minorDigits: 0, defaultLocale: "ja-JP" },
  AUD: { code: "AUD", symbol: "A$", name: "Australian Dollar", minorDigits: 2, defaultLocale: "en-AU" },
  CAD: { code: "CAD", symbol: "C$", name: "Canadian Dollar", minorDigits: 2, defaultLocale: "en-CA" },
  SGD: { code: "SGD", symbol: "S$", name: "Singapore Dollar", minorDigits: 2, defaultLocale: "en-SG" },
  AED: { code: "AED", symbol: "د.إ", name: "UAE Dirham", minorDigits: 2, defaultLocale: "en-AE" },
};

export function getCurrencyConfig(code: string): CurrencyConfig {
  const upper = code.toUpperCase() as CurrencyCode;
  return CURRENCIES[upper] ?? CURRENCIES.INR;
}

/**
 * Formats an integer minor-unit amount (e.g. paise/cents) into a localized currency string
 * using integer-only division/modulo to prevent IEEE-754 floating-point precision drift.
 */
export function formatMinorCurrency(
  minorAmount: number,
  currencyCode: string = "INR",
  numberFormat: "indian" | "international" = "indian",
  options?: { compact?: boolean; showSign?: boolean }
): string {
  const cfg = getCurrencyConfig(currencyCode);
  const safeMinor = Math.trunc(Number.isFinite(minorAmount) ? minorAmount : 0);
  const isNegative = safeMinor < 0;
  const absMinor = Math.abs(safeMinor);

  const scale = cfg.minorDigits === 0 ? 1 : 10 ** cfg.minorDigits;
  const whole = Math.floor(absMinor / scale);
  const frac = absMinor % scale;

  const locale = numberFormat === "indian" ? "en-IN" : "en-US";

  if (options?.compact && whole >= 1000) {
    const numValue = (isNegative ? -1 : 1) * (whole + frac / scale);
    const formattedCompact = new Intl.NumberFormat(locale, {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(numValue);
    return `${options?.showSign && safeMinor > 0 ? "+" : ""}${isNegative ? "-" : ""}${cfg.symbol}${formattedCompact.replace("-", "")}`;
  }

  const formattedWhole = new Intl.NumberFormat(locale, {
    useGrouping: true,
    maximumFractionDigits: 0,
  }).format(whole);

  const fracStr =
    cfg.minorDigits > 0 ? `.${String(frac).padStart(cfg.minorDigits, "0")}` : "";

  const sign = isNegative ? "-" : options?.showSign && safeMinor > 0 ? "+" : "";
  return `${sign}${cfg.symbol}${formattedWhole}${fracStr}`;
}

/**
 * Parses a decimal string (e.g. "1250.75" or "1,250.5") into exact integer minor units
 * using string splitting so 19.99 never becomes 1998.
 */
export function parseToMinorUnits(input: string, currencyCode: string = "INR"): number | null {
  const cfg = getCurrencyConfig(currencyCode);
  const cleaned = input.replace(/[,\s₹$€£¥]/g, "").trim();
  if (!cleaned) return null;

  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return null;

  const sign = match[1] === "-" ? -1 : 1;
  const wholePart = Number.parseInt(match[2], 10);
  if (!Number.isSafeInteger(wholePart)) return null;

  if (cfg.minorDigits === 0) {
    return sign * wholePart;
  }

  const rawFrac = (match[3] ?? "").slice(0, cfg.minorDigits).padEnd(cfg.minorDigits, "0");
  const fracPart = Number.parseInt(rawFrac || "0", 10);
  const scale = 10 ** cfg.minorDigits;
  const total = wholePart * scale + fracPart;
  if (!Number.isSafeInteger(total)) return null;
  return sign * total;
}

export function minorToInputString(minorAmount: number, currencyCode: string = "INR"): string {
  const cfg = getCurrencyConfig(currencyCode);
  const safe = Math.trunc(minorAmount);
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  if (cfg.minorDigits === 0) return `${sign}${abs}`;
  const scale = 10 ** cfg.minorDigits;
  const whole = Math.floor(abs / scale);
  const frac = String(abs % scale).padStart(cfg.minorDigits, "0");
  return `${sign}${whole}.${frac}`;
}
