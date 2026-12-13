import { describe, expect, it } from "vitest";
import { applyAdditions, daysFromFees, daysFromOea, integrateFile, type AddedFile } from "./integrate";
import type { ProfitHistory } from "../Models/daily";
import type { OeaLine } from "../Models/oea";

function history(): ProfitHistory {
  return {
    schema: 2,
    builtAt: "2026-11-01T00:00:00.000Z",
    days: [
      {
        date: "2026-10-01",
        marketplace: "amazon",
        revenue: 100,
        cogs: 40,
        shipping: 10,
        fees: 5,
        claims: 0,
        other: 0,
        net: 45,
        sales: 1,
      },
    ],
    totals: { revenue: 100, cogs: 40, shipping: 10, fees: 5, claims: 0, other: 0, net: 45, sales: 1 },
    coverage: {
      oea: { from: "2026-10-01", to: "2026-10-01", rows: 1, files: ["old.csv"] },
      fedex: { from: "2026-10-01", to: "2026-10-01", rows: 1, files: ["fedex.csv"] },
      fees: { from: "2026-01-12", to: "2026-10-05", rows: 10, files: ["nancy.xlsx"] },
      claims: { from: "2026-10-01", to: "2026-10-01", rows: 1, files: ["claims.csv"] },
    },
  };
}

describe("applyAdditions", () => {
  it("keeps the old day and extends fees with the dropped file", () => {
    const file: AddedFile = {
      id: "fees-1",
      slot: "fees",
      name: "nancy-oct.xlsx",
      rows: 1,
      from: "2026-10-20",
      to: "2026-10-20",
      days: daysFromFees([{ invoiceId: "A1", orderId: "1", fee: 8, date: "2026-10-20" }], "amazon"),
    };
    const next = applyAdditions(history(), [file]);
    const old = next.days.find((row) => row.date === "2026-10-01");
    const added = next.days.find((row) => row.date === "2026-10-20");
    expect(old?.revenue).toBe(100);
    expect(added?.fees).toBe(8);
    expect(added?.marketplace).toBe("amazon");
    expect(next.coverage.fees.to).toBe("2026-10-20");
    expect(next.coverage.fees.from).toBe("2026-01-12");
    expect(next.coverage.fees.files).toContain("nancy-oct.xlsx");
    expect(next.totals.revenue).toBe(100);
  });

  it("adds a sale on its marketplace without erasing shipping already there", () => {
    const line: OeaLine = {
      itemId: "T1",
      description: "Tire",
      accountId: "3168",
      marketplace: "Amazon",
      invoiceId: "A100",
      orderId: "PO1",
      purpose: "Sld",
      qty: 1,
      unitCost: 20,
      cogs: 20,
      unitSell: 50,
      revenue: 50,
      activityDate: "10/01/2026",
      isReturn: false,
    };
    const file: AddedFile = {
      id: "oea-1",
      slot: "oea",
      name: "oea.csv",
      rows: 1,
      from: "2026-10-01",
      to: "2026-10-01",
      days: daysFromOea([line]),
    };
    const next = applyAdditions(history(), [file]);
    const day = next.days.find((row) => row.date === "2026-10-01" && row.marketplace === "amazon");
    expect(day?.revenue).toBe(150);
    expect(day?.cogs).toBe(60);
    expect(day?.shipping).toBe(10);
    expect(day?.net).toBe(75);
  });

  it("extends claims coverage through a later open claim without adding a claim already on file", async () => {
    const csv = [
      "Payer Account,TrackingId,ClaimNumber,ClaimStatus,Total Amount Paid,Payment Date (dd/mm/yyyy),Claim Resolution Date (dd/mm/yyyy),Claim File Date (dd/mm/yyyy),Ship Date (dd/mm/yyyy)",
      "119692466,1,C-PAID,PAY,100.00,27/10/2026,26/10/2026,14/10/2026,01/10/2026",
      "119692466,2,C-OPEN,,,,,13/11/2026,02/11/2026",
    ].join("\n");
    const file = new File([csv], "claims.csv", { type: "text/csv" });
    const added = await integrateFile("claims", file, { skipClaimNumbers: new Set(["C-PAID"]) });
    expect(added.days).toHaveLength(0);
    expect(added.to).toBe("2026-11-13");
    expect(added.claimNumbers).toEqual(["C-PAID", "C-OPEN"]);
    const next = applyAdditions(history(), [added]);
    expect(next.coverage.claims.to).toBe("2026-11-13");
    expect(next.totals.claims).toBe(0);
    expect(next.days.some((row) => row.date === "2026-11-13")).toBe(false);
  });
});
