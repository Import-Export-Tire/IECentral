import { describe, expect, it } from "vitest";
import { buildTireLines, isTireSkuRow, querySheetDepth, rollTireSkus } from "./lines";
import type { OeaLine } from "./oea";

function sale(overrides: Partial<OeaLine> = {}): OeaLine {
  return {
    itemId: "LXST",
    description: "ST235/80R16",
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
    ...overrides,
  };
}

describe("buildTireLines", () => {
  it("puts a FedEx SKU charge on that tire, not its order-mate", () => {
    const rows = buildTireLines(
      [
        sale(),
        sale({ itemId: "OTHER", description: "other", invoiceId: "C01FEO", revenue: 100, cogs: 40, qty: -1 }),
      ],
      [{ trackingId: "1", orderId: "12912761416", sku: "LXST", netCharge: 20, isPickup: false, description: "" }],
      [{ invoiceId: "C01FEN", orderId: "12912761416", fee: 10, note: "" }]
    );
    const lxst = rows.find((row) => row.itemId === "LXST");
    const other = rows.find((row) => row.itemId === "OTHER");
    expect(lxst?.shipping).toBe(20);
    expect(other?.shipping).toBe(0);
    expect(lxst?.fees && other?.fees).toBeTruthy();
    expect(Math.abs((lxst?.fees || 0) + (other?.fees || 0) - 10)).toBeLessThan(0.02);
    expect(lxst?.net).toBe(lxst ? lxst.revenue - lxst.cogs - lxst.shipping - lxst.fees : 0);
  });

  it("splits an unmatched order charge across the tires on that PO", () => {
    const rows = buildTireLines(
      [sale({ revenue: 100, cogs: 40, qty: -1 }), sale({ itemId: "B", description: "b", revenue: 100, cogs: 40, qty: -1 })],
      [{ trackingId: "2", orderId: "12912761416", sku: "", netCharge: 30, isPickup: false, description: "" }],
      []
    );
    expect(rows.map((row) => row.shipping).sort()).toEqual([15, 15]);
  });

  it("leaves pickups off the tire", () => {
    const rows = buildTireLines(
      [sale()],
      [{ trackingId: "9", orderId: "12912761416", sku: "LXST", netCharge: 18.5, isPickup: true, description: "Regularly Scheduled Pickup" }],
      []
    );
    expect(rows[0].shipping).toBe(0);
  });

  it("rolls SKUs and keeps every line", () => {
    const rows = buildTireLines(
      [sale(), sale({ activityDate: "10/2/26", invoiceId: "C02" })],
      [],
      []
    );
    const skus = rollTireSkus(rows);
    expect(skus).toHaveLength(1);
    expect(skus[0].lines).toBe(2);
    expect(skus[0].qty).toBe(4);
    expect(skus[0].revenue).toBeCloseTo(262.32, 2);
  });

  it("lists Tire Hub dropship by the actual tire, not TH", () => {
    const rows = buildTireLines(
      [
        sale({
          itemId: "TH",
          description: "TH DROPSHIP",
          orderId: "26-15218-71908",
          invoiceId: "L130UR",
          revenue: 861.98,
          cogs: 562,
        }),
        sale({
          itemId: "TH",
          description: "TH DROPSHIP",
          orderId: "26-99999-11111",
          invoiceId: "L130US",
          revenue: 200,
          cogs: 100,
        }),
        sale({ itemId: "BS007157[", description: "275/50R22 111T BR ALENZA AS 02", orderId: "111-1", invoiceId: "X1" }),
      ],
      [
        { trackingId: "1", orderId: "26-15218-71908", sku: "BR 007157 (1)", netCharge: 40, isPickup: false, description: "" },
        { trackingId: "2", orderId: "26-99999-11111", sku: "BR 001475 (1)", netCharge: 20, isPickup: false, description: "" },
      ],
      []
    );
    const th = rows.filter((row) => row.itemId === "TH");
    const alenza = rows.filter((row) => row.itemId === "BS007157[");
    const leftover = rows.find((row) => row.itemId === "BR001475");
    expect(th).toHaveLength(0);
    expect(alenza).toHaveLength(2);
    expect(leftover?.description).toBe("BR 001475");
    expect(alenza.find((row) => row.invoiceId === "L130UR")?.shipping).toBe(40);
    const skus = rollTireSkus(rows);
    expect(skus.find((row) => row.itemId === "TH")).toBeUndefined();
    expect(skus.find((row) => row.itemId === "BS007157[")?.lines).toBe(2);
  });
});

describe("tire sheet rows", () => {
  it("keeps a real tire and drops fees, GL, and unlabeled hub programs", () => {
    expect(isTireSkuRow({ itemId: "LXST2071845040[", description: "235/45ZR18/XL 98W LXUHP-207" })).toBe(true);
    expect(isTireSkuRow({ itemId: "BR001475", description: "BR 001475" })).toBe(true);
    expect(isTireSkuRow({ itemId: "PTTY:EBAY FEES", description: "~EBAY FEES" })).toBe(false);
    expect(isTireSkuRow({ itemId: "PTTY:FEDX CLAIM", description: "~FEDX CLAIMS" })).toBe(false);
    expect(isTireSkuRow({ itemId: "TH", description: "TH DROPSHIP" })).toBe(false);
    expect(isTireSkuRow({ itemId: "STH", description: "SHIP TO HOME" })).toBe(false);
    expect(isTireSkuRow({ itemId: "MISC", description: "=ENTER THE DETAILS" })).toBe(false);
  });

  it("omits those rows from Tire view", () => {
    const result = querySheetDepth(
      [
        {
          date: "2026-01-05",
          store: "ebay",
          itemId: "PTTY:EBAY FEES",
          description: "~EBAY FEES",
          orderId: "",
          invoiceId: "L1062Y",
          kind: "sale",
          qty: 1,
          sales: 1,
          revenue: 502.74,
          cogs: 0,
          shipping: 0,
          fees: 0,
          claims: 0,
          net: 502.74,
        },
        {
          date: "2026-01-05",
          store: "ebay",
          itemId: "LXST",
          description: "ST235/80R16",
          orderId: "26-1",
          invoiceId: "L1",
          kind: "sale",
          qty: 2,
          sales: 1,
          revenue: 131.16,
          cogs: 64.66,
          shipping: 0,
          fees: 0,
          claims: 0,
          net: 66.5,
        },
      ],
      { from: "2026-01-01", to: "2026-01-31", store: "all", view: "tire" }
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ itemId: "LXST" });
    expect(result.totals.revenue).toBeCloseTo(131.16, 2);
  });
});
