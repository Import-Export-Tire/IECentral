import type { DayProfit } from "@/lib/tire-profit/Models/daily";
import type { LineTotals } from "@/lib/tire-profit/Models/lines";

export type MoneySide = "in" | "out";
export type Totals = Omit<DayProfit, "date" | "marketplace">;

export const PERIOD_COLUMNS = [
  { key: "period", label: "Period", title: "Week or month in this range", col: "mp-col-period", cell: "mp-period" },
  { key: "sales", label: "Sales", title: "Marketplace sale and return lines in OEA", col: "mp-col-qty", cell: "mp-num" },
  { key: "revenue", label: "Revenue", title: "What the marketplaces paid. Tap for % kept.", col: "mp-col-money", cell: "mp-num" },
  { key: "cogs", label: "COGS", title: "What those tires cost", col: "mp-col-money", cell: "mp-num" },
  { key: "shipping", label: "Shipping", title: "FedEx marketplace charges", col: "mp-col-money", cell: "mp-num" },
  { key: "fees", label: "Fees", title: "Posted marketplace fees. Tap for % of revenue.", col: "mp-col-money", cell: "mp-num" },
  { key: "other", label: "Other", title: "Fees and leftovers that did not match an order", col: "mp-col-money", cell: "mp-num" },
  { key: "claims", label: "Claims", title: "FedEx claim payments matched to an order", col: "mp-col-money", cell: "mp-num" },
  { key: "net", label: "Net", title: "Revenue minus COGS, shipping, fees, and other, plus claims", col: "mp-col-money", cell: "mp-num mp-net" },
] as const;

export const TIRE_COLUMNS = [
  { key: "item", label: "Tire", title: "OEA item id", col: "mp-col-period", cell: "mp-period" },
  { key: "description", label: "Size", title: "OEA item description", col: "mp-col-desc", cell: "mp-clip" },
  { key: "sales", label: "Lines", title: "Sale and return lines for this tire", col: "mp-col-qty", cell: "mp-num" },
  { key: "qty", label: "Qty", title: "Units on those lines", col: "mp-col-qty", cell: "mp-num" },
  { key: "revenue", label: "Revenue", title: "What the marketplace paid. Tap for % kept.", col: "mp-col-money", cell: "mp-num" },
  { key: "cogs", label: "COGS", title: "What those tires cost", col: "mp-col-money", cell: "mp-num" },
  { key: "shipping", label: "Shipping", title: "FedEx on this order, on this tire when the label SKU matches", col: "mp-col-money", cell: "mp-num" },
  { key: "fees", label: "Fees", title: "Posted fees on this order. Tap for % of revenue.", col: "mp-col-money", cell: "mp-num" },
  { key: "claims", label: "Claims", title: "Paid FedEx claims on this order", col: "mp-col-money", cell: "mp-num" },
  { key: "net", label: "Net", title: "Revenue minus COGS, shipping, and fees, plus claims", col: "mp-col-money", cell: "mp-num mp-net" },
] as const;

export const LINE_COLUMNS = [
  { key: "date", label: "Date", title: "OEA activity date", col: "mp-col-period", cell: "mp-period" },
  { key: "store", label: "Store", title: "Amazon, Walmart, or eBay", col: "mp-col-kind", cell: "mp-clip" },
  { key: "item", label: "Tire", title: "OEA item id", col: "mp-col-id", cell: "mp-clip" },
  { key: "order", label: "Order", title: "Marketplace order / PO", col: "mp-col-id", cell: "mp-clip" },
  { key: "invoice", label: "Invoice", title: "OEA invoice", col: "mp-col-id", cell: "mp-clip" },
  { key: "kind", label: "Kind", title: "Sale or return", col: "mp-col-kind", cell: "mp-clip" },
  { key: "qty", label: "Qty", title: "Units on this line", col: "mp-col-qty", cell: "mp-num" },
  { key: "revenue", label: "Revenue", title: "What the marketplace paid. Tap for % kept.", col: "mp-col-money", cell: "mp-num" },
  { key: "cogs", label: "COGS", title: "What this line cost", col: "mp-col-money", cell: "mp-num" },
  { key: "shipping", label: "Shipping", title: "This line’s share of the order’s FedEx", col: "mp-col-money", cell: "mp-num" },
  { key: "fees", label: "Fees", title: "This line’s share of posted fees. Tap for % of revenue.", col: "mp-col-money", cell: "mp-num" },
  { key: "claims", label: "Claims", title: "This line’s share of paid claims", col: "mp-col-money", cell: "mp-num" },
  { key: "net", label: "Net", title: "Revenue minus COGS, shipping, and fees, plus claims", col: "mp-col-money", cell: "mp-num mp-net" },
] as const;

export const PERIOD_MONEY: { key: keyof Totals; side: MoneySide }[] = [
  { key: "revenue", side: "in" },
  { key: "cogs", side: "out" },
  { key: "shipping", side: "out" },
  { key: "fees", side: "out" },
  { key: "other", side: "out" },
  { key: "claims", side: "in" },
  { key: "net", side: "in" },
];

export const TIRE_MONEY: { key: keyof LineTotals; side: MoneySide }[] = [
  { key: "revenue", side: "in" },
  { key: "cogs", side: "out" },
  { key: "shipping", side: "out" },
  { key: "fees", side: "out" },
  { key: "claims", side: "in" },
  { key: "net", side: "in" },
];

export function keptPct(net: number, revenue: number) {
  if (!revenue) return null;
  return (net / revenue) * 100;
}

export function feePct(fees: number, revenue: number) {
  if (!revenue) return null;
  return (fees / revenue) * 100;
}

export function formatRate(value: number | null) {
  if (value == null) return "—";
  return `${value.toFixed(1)}%`;
}
