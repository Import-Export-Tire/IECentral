import { describe, expect, it } from "vitest";
import { looksLikeNancyRec, parseFeeRows, parseNancySheets } from "./fees";
import { pickRecSheet } from "../Foundation/parse";

const nancyOrder = {
  "order id": "114-5631672-8341055",
  "date/time": "Aug 11, 2026 10:27:18 AM PDT",
  type: "Order",
  " product sales ": " 152.04 ",
  " Regulatory Fee ": " 1.75 ",
  " selling fees ": " (15.20)",
  __EMPTY: " 16.95 ",
  " Fees ": " (16.95)",
  " other ": " -   ",
  " total ": " 136.84 ",
  __EMPTY_1: "C0FS3K",
};

describe("parseFeeRows", () => {
  it("reads Nancy Amazon Working rows, including unlabeled Inv Id", () => {
    expect(looksLikeNancyRec([nancyOrder])).toBe(true);
    const lines = parseFeeRows([
      nancyOrder,
      {
        ...nancyOrder,
        "order id": "113-5804920-7510626",
        type: "Refund",
        " Fees ": " 5.00 ",
        " other ": " -   ",
        __EMPTY_1: "C0FZ9A",
      },
      {
        ...nancyOrder,
        type: "Shipping Services",
        " Fees ": " -   ",
        " other ": " (12.50)",
        __EMPTY_1: "",
      },
      {
        ...nancyOrder,
        type: "Order",
        " Fees ": " -   ",
        " other ": " -   ",
        __EMPTY_1: "C0FUFK",
      },
    ]);
    expect(lines).toEqual([
      { invoiceId: "C0FS3K", orderId: "114-5631672-8341055", fee: 16.95, note: "Order", date: "2026-08-11" },
      { invoiceId: "C0FZ9A", orderId: "113-5804920-7510626", fee: -5, note: "Refund", date: "2026-08-11" },
      { invoiceId: "", orderId: "114-5631672-8341055", fee: 12.5, note: "Shipping Services", date: "2026-08-11" },
    ]);
  });

  it("reads Fees w/Rec the same way as Fees", () => {
    const rows = [
      {
        "order id": "111-0000000-0000001",
        type: "Order",
        " selling fees ": " (23.65)",
        " Regulatory Fee ": " 5.00 ",
        " Fees w/Rec ": " (28.65)",
        " other ": " -   ",
        __EMPTY: "C0F8H9",
      },
    ];
    expect(looksLikeNancyRec(rows)).toBe(true);
    expect(parseFeeRows(rows)).toEqual([
      { invoiceId: "C0F8H9", orderId: "111-0000000-0000001", fee: 28.65, note: "Order", date: "" },
    ]);
  });

  it("reads Amazon payments Working rows", () => {
    const rows = [
      {
        Date: "4/11/26",
        "Transaction type": "Order Payment",
        "Order ID": "114-9588171-1979413",
        " Amazon fees ": " (30.16)",
        " Other ": " -   ",
        __EMPTY: "C0BDGB",
      },
    ];
    expect(looksLikeNancyRec(rows)).toBe(true);
    expect(parseFeeRows(rows)).toEqual([
      {
        invoiceId: "C0BDGB",
        orderId: "114-9588171-1979413",
        fee: 30.16,
        note: "Order Payment",
        date: "2026-04-11",
      },
    ]);
  });

  it("picks Workingg over a raw Amazon dump named Working", () => {
    const dump = {
      name: "Working",
      rows: [
        {
          "date/time": "Jun 1, 2026 4:23:48 AM PDT",
          "settlement id": "26740633271",
          type: "Order",
          "order id": "112-7692643-2217016",
          sku: "ATT50066",
          "selling fees": "(25.60)",
        },
      ],
    };
    const rec = {
      name: "Workingg",
      rows: [
        {
          "order id": "112-7692643-2217016",
          type: "Order",
          " selling fees ": " (25.60)",
          " other ": " -   ",
        },
      ],
    };
    expect(pickRecSheet([dump, rec]).name).toBe("Workingg");
    const lines = parseNancySheets([dump, rec]);
    expect(lines).toEqual([
      {
        invoiceId: "",
        orderId: "112-7692643-2217016",
        fee: 25.6,
        note: "Order",
        date: "2026-06-01",
      },
    ]);
  });
});
