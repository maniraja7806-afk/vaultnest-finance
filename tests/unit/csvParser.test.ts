import { describe, expect, it } from "vitest";
import { normalizeCsvDate, parseCsvText } from "@/services/csvParser";

describe("CSV parser and date normalization", () => {
  it("parses quoted CSV fields and ignores blank lines", () => {
    const csv = `Date,Description,Amount,Type\n"2026-12-01","Groceries, Fresh",1250.50,expense\n\n03/12/2026,"Salary ""Dec""",85000,income\n`;
    const parsed = parseCsvText(csv);
    expect(parsed.headers).toEqual(["Date", "Description", "Amount", "Type"]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toEqual(["2026-12-01", "Groceries, Fresh", "1250.50", "expense"]);
    expect(parsed.rows[1]).toEqual(["03/12/2026", 'Salary "Dec"', "85000", "income"]);
  });

  it("normalizes DD/MM/YYYY and DD-MM-YYYY dates to ISO YYYY-MM-DD", () => {
    expect(normalizeCsvDate("2026-12-03")).toBe("2026-12-03");
    expect(normalizeCsvDate("3/12/2026")).toBe("2026-12-03");
    expect(normalizeCsvDate("03-12-2026")).toBe("2026-12-03");
  });
});
