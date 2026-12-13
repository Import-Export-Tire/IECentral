import { describe, expect, it } from "vitest";
import { dayCount, eachDay, monthsInRange, parseDay } from "./dates";

describe("parseDay", () => {
  it("reads JMK M/D/YY, FedEx YYYYMMDD, Nancy month names, and claims D/M/Y", () => {
    expect(parseDay("10/1/26")).toBe("2026-10-01");
    expect(parseDay("01/02/18")).toBe("2018-01-02");
    expect(parseDay("20260209")).toBe("2026-02-09");
    expect(parseDay("2026-01-30")).toBe("2026-01-30");
    expect(parseDay("Aug 11, 2026 10:27:18 AM PDT")).toBe("2026-08-11");
    expect(parseDay("15/04/2025", true)).toBe("2025-04-15");
    expect(parseDay("15/04/2025")).toBe("2025-04-15");
    expect(parseDay("")).toBeNull();
  });

  it("counts inclusive calendar days", () => {
    expect(dayCount("2026-06-01", "2026-06-15")).toBe(15);
    expect(eachDay("2026-06-01", "2026-06-03")).toEqual(["2026-06-01", "2026-06-02", "2026-06-03"]);
    expect(monthsInRange("2026-01-15", "2026-03-02")).toEqual(["2026-01", "2026-02", "2026-03"]);
  });
});
