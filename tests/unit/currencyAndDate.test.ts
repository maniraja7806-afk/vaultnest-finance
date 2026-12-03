import { describe, expect, it } from "vitest";
import { formatMinorCurrency, parseToMinorUnits, minorToInputString } from "@/utils/currency";
import { formatDisplayDate, resolveDatePreset } from "@/utils/date";

describe("Currency formatting and minor-unit parsing", () => {
  it("formats INR in Indian numbering system accurately", () => {
    expect(formatMinorCurrency(123456789, "INR", "indian")).toBe("₹12,34,567.89");
    expect(formatMinorCurrency(-50050, "INR", "indian")).toBe("-₹500.50");
    expect(formatMinorCurrency(0, "INR", "indian")).toBe("₹0.00");
  });

  it("formats USD, EUR, GBP, and JPY correctly", () => {
    expect(formatMinorCurrency(125099, "USD", "international")).toBe("$1,250.99");
    expect(formatMinorCurrency(4200, "EUR", "international")).toBe("€42.00");
    expect(formatMinorCurrency(999, "GBP", "international")).toBe("£9.99");
    expect(formatMinorCurrency(1500, "JPY", "international")).toBe("¥1,500");
  });

  it("parses decimal strings into exact integer minor units without floating-point error", () => {
    expect(parseToMinorUnits("19.99", "INR")).toBe(1999);
    expect(parseToMinorUnits("1,25,000.5", "INR")).toBe(12500050);
    expect(parseToMinorUnits("₹42.05", "INR")).toBe(4205);
    expect(parseToMinorUnits("1500", "JPY")).toBe(1500);
    expect(parseToMinorUnits("", "INR")).toBeNull();
    expect(parseToMinorUnits("abc", "INR")).toBeNull();
  });

  it("converts minor units back to clean decimal input strings", () => {
    expect(minorToInputString(1999, "INR")).toBe("19.99");
    expect(minorToInputString(500, "JPY")).toBe("500");
  });
});

describe("Date formatting and range presets", () => {
  it("formats ISO dates in all configured user formats", () => {
    expect(formatDisplayDate("2026-12-03", "DD/MM/YYYY")).toBe("03/12/2026");
    expect(formatDisplayDate("2026-12-03", "MM/DD/YYYY")).toBe("12/03/2026");
    expect(formatDisplayDate("2026-12-03", "YYYY-MM-DD")).toBe("2026-12-03");
    expect(formatDisplayDate("2026-12-03", "DD MMM YYYY")).toBe("03 Dec 2026");
  });

  it("resolves date presets deterministically", () => {
    const ref = new Date(2026, 11, 3); // Dec 3, 2026 (Thursday)
    expect(resolveDatePreset("today", undefined, undefined, ref)).toEqual({
      startDate: "2026-12-03",
      endDate: "2026-12-03",
    });
    expect(resolveDatePreset("this_week", undefined, undefined, ref)).toEqual({
      startDate: "2026-11-30",
      endDate: "2026-12-06",
    });
    expect(resolveDatePreset("this_month", undefined, undefined, ref)).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
    });
    expect(resolveDatePreset("last_month", undefined, undefined, ref)).toEqual({
      startDate: "2026-11-01",
      endDate: "2026-11-30",
    });
    expect(resolveDatePreset("this_year", undefined, undefined, ref)).toEqual({
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
  });
});
