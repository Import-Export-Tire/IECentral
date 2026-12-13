import { describe, expect, it } from "vitest";
import { joinCoverage, joinProfit } from "./join";

describe("joinProfit", () => {
  it("builds Terry's order P&L and margin", () => {
    const report = joinProfit(
      [
        {
          itemId: "LXST",
          description: "tire",
          accountId: "3671",
          marketplace: "WALMART",
          invoiceId: "C01FEN",
          orderId: "12912761416",
          purpose: "Sld",
          qty: -2,
          unitCost: 32.33,
          cogs: 64.66,
          unitSell: 65.58,
          revenue: 131.16,
          activityDate: "10/1/26",
          isReturn: false,
        },
      ],
      [{ trackingId: "1", orderId: "12912761416", sku: "LXST", netCharge: 20, isPickup: false, description: "" }],
      [{ invoiceId: "C01FEN", orderId: "", fee: 10, note: "" }]
    );
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0].grossProfit).toBe(66.5);
    expect(report.rows[0].netProfit).toBe(36.5);
    expect(report.rows[0].margin).toBeCloseTo(36.5 / 131.16, 5);
    expect(report.totals.other).toBe(0);
  });

  it("lets a fee refund reduce marketplace cost", () => {
    const report = joinProfit(
      [
        {
          itemId: "LXST",
          description: "tire",
          accountId: "3671",
          marketplace: "AMAZON",
          invoiceId: "C0FS3K",
          orderId: "114-5631672-8341055",
          purpose: "Sld",
          qty: -1,
          unitCost: 100,
          cogs: 100,
          unitSell: 152.04,
          revenue: 152.04,
          activityDate: "8/11/26",
          isReturn: false,
        },
      ],
      [],
      [
        { invoiceId: "C0FS3K", orderId: "114-5631672-8341055", fee: 16.95, note: "Order" },
        { invoiceId: "C0FS3K", orderId: "114-5631672-8341055", fee: -5, note: "Refund" },
      ]
    );
    expect(report.rows[0].fees).toBe(11.95);
    expect(report.rows[0].missingFees).toBe(false);
  });

  it("leaves a FedEx pickup out of marketplace profit", () => {
    const report = joinProfit(
      [],
      [{ trackingId: "9", orderId: "", sku: "", netCharge: 18.5, isPickup: true, description: "Regularly Scheduled Pickup" }],
      []
    );
    expect(report.other).toEqual([]);
    expect(report.totals.other).toBe(0);
    expect(report.totals.netProfit).toBe(0);
  });

  it("adds a paid FedEx claim through tracking to the PO", () => {
    const sale = {
      itemId: "LXST",
      description: "tire",
      accountId: "3168",
      marketplace: "Amazon",
      invoiceId: "C0LOST",
      orderId: "114-7528243-7373018",
      purpose: "Sld",
      qty: -1,
      unitCost: 100,
      cogs: 100,
      unitSell: 300,
      revenue: 300,
      activityDate: "10/4/26",
      isReturn: false,
    };
    const report = joinProfit(
      [sale],
      [{ trackingId: "384024746753", orderId: "114-7528243-7373018", sku: "LXST", netCharge: 20, isPickup: false, description: "" }],
      [{ invoiceId: "C0LOST", orderId: "114-7528243-7373018", fee: 30, note: "" }],
      [
        {
          trackingId: "384024746753",
          orderId: "",
          claimNumber: "C-262013715",
          status: "PAY",
          paid: 100,
          asked: 150,
          isPaid: true,
          payerAccount: "119692466",
        },
        {
          trackingId: "384024746753",
          orderId: "",
          claimNumber: "C-DENIED",
          status: "DECLINE",
          paid: 0,
          asked: 150,
          isPaid: false,
          payerAccount: "119692466",
        },
      ]
    );
    expect(report.rows[0].claims).toBe(100);
    expect(report.rows[0].netProfit).toBe(250);
    expect(report.totals.claims).toBe(100);
    expect(report.totals.netProfit).toBe(250);
  });

  it("diagram: delivered order nets 150", () => {
    const report = joinProfit(
      [
        {
          itemId: "LXST",
          description: "tire",
          accountId: "3168",
          marketplace: "Amazon",
          invoiceId: "C0OK",
          orderId: "111-0000000-0000001",
          purpose: "Sld",
          qty: -1,
          unitCost: 100,
          cogs: 100,
          unitSell: 300,
          revenue: 300,
          activityDate: "10/1/26",
          isReturn: false,
        },
      ],
      [{ trackingId: "1", orderId: "111-0000000-0000001", sku: "LXST", netCharge: 20, isPickup: false, description: "" }],
      [{ invoiceId: "C0OK", orderId: "111-0000000-0000001", fee: 30, note: "" }]
    );
    expect(report.rows[0].netProfit).toBe(150);
    expect(report.totals.netProfit).toBe(150);
    expect(joinCoverage(report)).toEqual({
      orders: 1,
      ready: 1,
      waitingShipping: 0,
      waitingFees: 0,
      waitingBoth: 0,
      other: 0,
      otherShipping: 0,
      otherFee: 0,
      otherClaim: 0,
    });
  });

  it("diagram: lost package after Adj/RS nets 80", () => {
    const sale = {
      itemId: "LXST",
      description: "tire",
      accountId: "3168",
      marketplace: "Amazon",
      invoiceId: "C0LOST",
      orderId: "111-0000000-0000002",
      purpose: "Sld",
      qty: -1,
      unitCost: 100,
      cogs: 100,
      unitSell: 300,
      revenue: 300,
      activityDate: "10/4/26",
      isReturn: false,
    };
    const report = joinProfit(
      [sale, { ...sale, purpose: "Adj/RS", isReturn: true, qty: 1 }],
      [{ trackingId: "384024746753", orderId: "111-0000000-0000002", sku: "LXST", netCharge: 20, isPickup: false, description: "" }],
      [{ invoiceId: "C0LOST", orderId: "111-0000000-0000002", fee: 0, note: "" }],
      [
        {
          trackingId: "384024746753",
          orderId: "",
          claimNumber: "C-CAP",
          status: "PAY",
          paid: 100,
          asked: 300,
          isPaid: true,
          payerAccount: "119692466",
        },
      ]
    );
    expect(report.rows[0].revenue).toBe(0);
    expect(report.rows[0].cogs).toBe(0);
    expect(report.rows[0].shipping).toBe(20);
    expect(report.rows[0].fees).toBe(0);
    expect(report.rows[0].claims).toBe(100);
    expect(report.rows[0].netProfit).toBe(80);
    expect(report.totals.netProfit).toBe(80);
  });

  it("leaves an unmatched paid claim out", () => {
    const report = joinProfit(
      [],
      [],
      [],
      [
        {
          trackingId: "999",
          orderId: "",
          claimNumber: "C-ORPHAN",
          status: "PAY",
          paid: 80,
          asked: 150,
          isPaid: true,
          payerAccount: "119692466",
        },
      ]
    );
    expect(report.other).toEqual([]);
    expect(report.totals.claims).toBe(0);
    expect(report.totals.netProfit).toBe(0);
    expect(joinCoverage(report).otherClaim).toBe(0);
  });
});

