import { describe, expect, it } from "vitest";
import { daysForStores, profitByDay, sumDays } from "./daily";

describe("profitByDay", () => {
  it("puts sell/buy, shipping, fees, and a paid claim on their own dates", () => {
    const days = profitByDay(
      [
        {
          itemId: "LXST",
          description: "tire",
          accountId: "3168",
          marketplace: "Amazon",
          invoiceId: "C0OK",
          orderId: "111-1",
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
      [{ trackingId: "T1", orderId: "111-1", sku: "LXST", netCharge: 20, isPickup: false, description: "", date: "2026-10-02" }],
      [{ invoiceId: "C0OK", orderId: "111-1", fee: 30, note: "", date: "2026-10-03" }],
      [
        {
          trackingId: "T1",
          orderId: "",
          claimNumber: "C-1",
          status: "PAY",
          paid: 100,
          asked: 150,
          isPaid: true,
          payerAccount: "119692466",
          date: "2026-10-04",
        },
      ]
    );
    expect(days.map((row) => [row.date, row.net])).toEqual([
      ["2026-10-01", 200],
      ["2026-10-02", -20],
      ["2026-10-03", -30],
      ["2026-10-04", 100],
    ]);
    expect(sumDays(days).net).toBe(250);
  });

  it("leaves pickups, wholesale shipments, and Essey out of marketplace profit", () => {
    const days = profitByDay(
      [
        {
          itemId: "LXST",
          description: "tire",
          accountId: "3168",
          marketplace: "Amazon",
          invoiceId: "C0OK",
          orderId: "111-3060746-3176201",
          purpose: "Sld",
          qty: -1,
          unitCost: 80,
          cogs: 80,
          unitSell: 200,
          revenue: 200,
          activityDate: "2/1/26",
          isReturn: false,
        },
      ],
      [
        { trackingId: "9", orderId: "", sku: "", netCharge: 18.5, isPickup: true, description: "Regularly Scheduled Pickup", date: "2026-02-01" },
        { trackingId: "8", orderId: "WHOLESALE", sku: "", netCharge: 50, isPickup: false, description: "", date: "2026-02-01" },
        {
          trackingId: "7",
          orderId: "111-3060746-3176201",
          sku: "",
          shipper: "ESSEY TIRE CENTER",
          netCharge: 40,
          isPickup: false,
          description: "",
          date: "2026-02-01",
        },
      ],
      [],
      [
        {
          trackingId: "7",
          orderId: "",
          claimNumber: "C-ESSEY",
          status: "PAY",
          paid: 40,
          asked: 40,
          isPaid: true,
          payerAccount: "119692466",
          shipper: "ESSEY TIRE CENTER",
          date: "2026-02-02",
        },
      ]
    );
    expect(sumDays(days).shipping).toBe(0);
    expect(sumDays(days).claims).toBe(0);
    expect(sumDays(days).other).toBe(0);
    expect(days.some((row) => row.date === "2026-02-02")).toBe(false);
  });

  it("leaves an unmatched paid claim out", () => {
    const days = profitByDay(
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
          date: "2025-04-16",
        },
      ]
    );
    expect(days).toEqual([]);
  });

  it("splits Amazon and Walmart on the same day", () => {
    const days = profitByDay(
      [
        {
          itemId: "A",
          description: "tire",
          accountId: "3168",
          marketplace: "Amazon",
          invoiceId: "C0A",
          orderId: "111-1",
          purpose: "Sld",
          qty: -1,
          unitCost: 100,
          cogs: 100,
          unitSell: 300,
          revenue: 300,
          activityDate: "10/1/26",
          isReturn: false,
        },
        {
          itemId: "W",
          description: "tire",
          accountId: "3671",
          marketplace: "Walmart",
          invoiceId: "C0W",
          orderId: "129-1",
          purpose: "Sld",
          qty: -1,
          unitCost: 50,
          cogs: 50,
          unitSell: 90,
          revenue: 90,
          activityDate: "10/1/26",
          isReturn: false,
        },
      ],
      [],
      [],
      []
    );
    expect(days.map((row) => [row.marketplace, row.net])).toEqual([
      ["amazon", 200],
      ["walmart", 40],
    ]);
    expect(sumDays(daysForStores(days, ["amazon"])).net).toBe(200);
    expect(sumDays(daysForStores(days, "all")).net).toBe(240);
  });

  it("matches shipping when the order number is in a later reference", () => {
    const days = profitByDay(
      [
        {
          itemId: "LXST",
          description: "tire",
          accountId: "3168",
          marketplace: "Amazon",
          invoiceId: "C0OK",
          orderId: "111-3060746-3176201",
          purpose: "Sld",
          qty: -1,
          unitCost: 80,
          cogs: 80,
          unitSell: 200,
          revenue: 200,
          activityDate: "10/1/26",
          isReturn: false,
        },
      ],
      [
        {
          trackingId: "T1",
          orderId: "40706510/36581736",
          orderIds: ["40706510/36581736", "111-3060746-3176201"],
          sku: "",
          netCharge: 28.52,
          isPickup: false,
          description: "",
          date: "2026-10-02",
        },
      ],
      [],
      []
    );
    expect(sumDays(days).shipping).toBe(28.52);
    expect(days.find((row) => row.date === "2026-10-02")?.marketplace).toBe("amazon");
  });

  it("matches a FedEx order when OEA adds a trailing _1", () => {
    const days = profitByDay(
      [
        {
          itemId: "LXST",
          description: "tire",
          accountId: "3168",
          marketplace: "Amazon",
          invoiceId: "C0OK",
          orderId: "111-3060746-3176201_1",
          purpose: "Sld",
          qty: -1,
          unitCost: 80,
          cogs: 80,
          unitSell: 200,
          revenue: 200,
          activityDate: "10/1/26",
          isReturn: false,
        },
      ],
      [
        {
          trackingId: "T1",
          orderId: "111-3060746-3176201",
          sku: "",
          netCharge: 20,
          isPickup: false,
          description: "",
          date: "2026-10-02",
        },
      ],
      [],
      []
    );
    expect(sumDays(days).shipping).toBe(20);
  });

  it("leaves shipping off an order with no FedEx bill", () => {
    const sale = {
      itemId: "LXST",
      description: "tire",
      accountId: "3168",
      marketplace: "Amazon",
      invoiceId: "C0OK",
      purpose: "Sld",
      qty: -1,
      unitCost: 80,
      cogs: 80,
      unitSell: 200,
      revenue: 200,
      activityDate: "10/1/26",
      isReturn: false,
    };
    const days = profitByDay(
      [
        { ...sale, orderId: "111-1", invoiceId: "C1" },
        { ...sale, orderId: "111-2", invoiceId: "C2" },
      ],
      [
        {
          trackingId: "T1",
          orderId: "111-1",
          sku: "",
          netCharge: 30,
          isPickup: false,
          description: "",
          date: "2026-10-02",
        },
      ],
      [],
      []
    );
    expect(sumDays(days).shipping).toBe(30);
    expect(days.find((row) => row.date === "2026-10-01")?.shipping || 0).toBe(0);
  });

  it("keeps an unmatched marketplace charge in the total without giving it to other orders", () => {
    const sale = {
      itemId: "LXST",
      description: "tire",
      accountId: "3168",
      marketplace: "Amazon",
      invoiceId: "C0OK",
      purpose: "Sld",
      qty: -1,
      unitCost: 80,
      cogs: 80,
      unitSell: 200,
      revenue: 200,
      activityDate: "6/2/26",
      isReturn: false,
    };
    const days = profitByDay(
      [
        { ...sale, orderId: "111-1", invoiceId: "C1", activityDate: "6/1/26" },
        { ...sale, orderId: "111-2", invoiceId: "C2" },
        { ...sale, orderId: "111-3", invoiceId: "C3", accountId: "1119", marketplace: "eBay", activityDate: "6/3/26" },
      ],
      [
        {
          trackingId: "T1",
          orderId: "111-1",
          sku: "",
          netCharge: 30,
          isPickup: false,
          description: "",
          date: "2026-06-02",
        },
        {
          trackingId: "T-LEFT",
          orderId: "259393",
          sku: "",
          store: "ebay",
          netCharge: 20,
          isPickup: false,
          description: "",
          date: "2026-06-04",
        },
        {
          trackingId: "T-DEALER",
          orderId: "23689031",
          sku: "",
          netCharge: 80,
          isPickup: false,
          description: "",
          date: "2026-06-04",
        },
        {
          trackingId: "PICK",
          orderId: "",
          sku: "",
          netCharge: 18.5,
          isPickup: true,
          description: "Weekly Pickup",
          date: "2026-06-04",
        },
      ],
      [],
      []
    );
    expect(sumDays(days).shipping).toBe(50);
    expect(days.find((row) => row.date === "2026-06-02")?.shipping).toBe(30);
    expect(days.filter((row) => row.marketplace === "ebay").reduce((sum, row) => sum + row.shipping, 0)).toBe(20);
  });
});
