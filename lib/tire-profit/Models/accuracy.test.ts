import { describe, expect, it } from "vitest";
import { formatAccuracy, groupCoverage, periodAccuracy } from "./accuracy";
import type { DayProfit, SourceSpan } from "./daily";

function span(from: string, to: string): SourceSpan {
  return { from, to, rows: 1, files: ["x"] };
}

describe("periodAccuracy", () => {
  it("is 100% when every group covers the whole month", () => {
    const result = periodAccuracy("2026-05-01", "2026-05-31", {
      oea: span("2018-01-02", "2026-10-30"),
      fedex: span("2025-08-25", "2026-11-02"),
      fees: span("2026-01-12", "2026-10-05"),
      claims: span("2024-11-21", "2026-10-26"),
    });
    expect(result.complete).toBe(true);
    expect(formatAccuracy(result.score)).toBe("100%");
    expect(result.groups.every((group) => group.status === "full")).toBe(true);
  });

  it("is sell/buy only for 2018", () => {
    const result = periodAccuracy("2018-03-01", "2018-03-31", {
      oea: span("2018-01-02", "2026-10-30"),
      fedex: span("2025-08-25", "2026-11-02"),
      fees: span("2026-01-12", "2026-10-05"),
      claims: span("2024-11-21", "2026-10-26"),
    });
    expect(result.score).toBe(0.4);
    expect(result.summary).toMatch(/only sell\/buy/i);
  });

  it("names the file that stops inside the month", () => {
    const result = periodAccuracy("2026-10-01", "2026-10-31", {
      oea: span("2018-01-02", "2026-10-30"),
      fedex: span("2025-08-25", "2026-11-02"),
      fees: span("2026-01-12", "2026-10-05"),
      claims: span("2024-11-21", "2026-10-26"),
    });
    expect(result.groups.find((group) => group.key === "fees")?.note).toBe("Stops Oct 5, 2026");
    expect(result.groups.find((group) => group.key === "fedex")?.note).toBe("Covers this range");
    expect(result.summary).toMatch(/Accounting stops Oct 5, 2026/);
    expect(result.summary).not.toMatch(/still posting/i);
  });

  it("treats a Nancy hole with OEA sales as missing days", () => {
    const fees = new Set<string>();
    const oea = new Set<string>();
    for (let day = 1; day <= 30; day += 1) {
      const stamp = `2026-06-${String(day).padStart(2, "0")}`;
      oea.add(stamp);
      if (day >= 16) fees.add(stamp);
    }
    const cover = groupCoverage(
      "2026-06-01",
      "2026-06-30",
      span("2026-01-12", "2026-10-05"),
      { activeDates: fees, requireActivity: oea, holeDays: 7 }
    );
    expect(cover.coveredDays).toBe(15);
    expect(cover.status).toBe("partial");
  });

  it("counts Walmart and eBay sales as missing when only Amazon recs are in", () => {
    const days: DayProfit[] = [];
    for (let day = 1; day <= 10; day += 1) {
      const date = `2026-09-${String(day).padStart(2, "0")}`;
      for (const marketplace of ["amazon", "walmart", "ebay"] as const) {
        days.push({
          date,
          marketplace,
          revenue: 100,
          cogs: 40,
          shipping: 0,
          fees: marketplace === "amazon" ? 10 : 0,
          claims: 0,
          other: 0,
          net: 50,
          sales: 1,
        });
      }
    }
    const result = periodAccuracy(
      "2026-09-01",
      "2026-09-30",
      {
        oea: span("2018-01-02", "2026-10-30"),
        fedex: span("2025-08-25", "2026-11-02"),
        fees: span("2026-01-12", "2026-10-05"),
        claims: span("2024-11-21", "2026-10-26"),
      },
      {},
      days
    );
    const fees = result.groups.find((group) => group.key === "fees");
    expect(fees?.ratio).toBeCloseTo(1 / 3);
    expect(fees?.note).toBe("Amazon only. No Walmart or eBay recs");
    expect(result.summary).toMatch(/Accounting: Amazon only/);
  });

  it("counts claims as complete for the year when a later filing is in the file", () => {
    const result = periodAccuracy("2026-01-01", "2026-11-02", {
      oea: span("2018-01-02", "2026-10-30"),
      fedex: span("2025-08-25", "2026-11-02"),
      fees: span("2026-01-12", "2026-10-05"),
      claims: span("2024-11-21", "2026-11-13"),
    });
    const claims = result.groups.find((group) => group.key === "claims");
    expect(claims?.status).toBe("full");
    expect(formatAccuracy(claims?.ratio || 0)).toBe("100%");
    expect(claims?.note).toBe("Covers this range");
  });
});
