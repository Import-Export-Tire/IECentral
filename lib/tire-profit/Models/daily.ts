/** One calendar day of marketplace P&L. Official period totals for Month and Week. */
import { parseDay, minDay, maxDay } from "../Foundation/dates";
import { compactId, money } from "../Foundation/money";
import { marketplaceIdFor, type MarketplaceId, type OeaLine, type StoreId } from "./oea";
import { isEsseyShipper, isMarketplaceShipment, matchedFedexOrder, type FedexLine } from "./fedex";
import type { FeeLine } from "./fees";
import type { ClaimLine } from "./claims";

export const HISTORY_SCHEMA = 10;

export type DayProfit = {
  date: string;
  marketplace: MarketplaceId;
  revenue: number;
  cogs: number;
  shipping: number;
  fees: number;
  claims: number;
  other: number;
  net: number;
  sales: number;
};

export type SourceSpan = {
  from: string | null;
  to: string | null;
  rows: number;
  files: string[];
};

export type ProfitHistory = {
  schema?: number;
  builtAt: string;
  days: DayProfit[];
  totals: Omit<DayProfit, "date" | "marketplace">;
  coverage: {
    oea: SourceSpan;
    fedex: SourceSpan;
    fees: SourceSpan;
    claims: SourceSpan;
  };
};

export function emptyDay(date: string, marketplace: MarketplaceId = "unassigned"): DayProfit {
  return {
    date,
    marketplace,
    revenue: 0,
    cogs: 0,
    shipping: 0,
    fees: 0,
    claims: 0,
    other: 0,
    net: 0,
    sales: 0,
  };
}

function keyOf(value: string): string {
  return compactId(value);
}

/** OEA often stores the marketplace order with a trailing _1. FedEx prints it without that. */
function bareOrderKey(value: string): string {
  return keyOf(value).replace(/_\d+$/, "");
}

function finalize(row: DayProfit): DayProfit {
  row.revenue = money(row.revenue) || 0;
  row.cogs = money(row.cogs) || 0;
  row.shipping = money(row.shipping) || 0;
  row.fees = money(row.fees) || 0;
  row.claims = money(row.claims) || 0;
  row.other = money(row.other) || 0;
  row.net = money(row.revenue - row.cogs - row.shipping - row.fees - row.other + row.claims) || 0;
  return row;
}

/**
 * One calendar day of marketplace P&L, dated from each source:
 * OEA activity, FedEx ship date, Nancy date/time, claim payment date.
 * Split by Amazon / Walmart / eBay when the order is on a marketplace account.
 */
export function profitByDay(
  sales: OeaLine[],
  shipments: FedexLine[],
  fees: FeeLine[],
  claims: ClaimLine[] = []
): DayProfit[] {
  const byDay = new Map<string, DayProfit>();
  function day(date: string, marketplace: MarketplaceId): DayProfit | null {
    if (!date) return null;
    const key = `${date}::${marketplace}`;
    const existing = byDay.get(key);
    if (existing) return existing;
    const created = emptyDay(date, marketplace);
    byDay.set(key, created);
    return created;
  }

  const orders = new Set<string>();
  const invoices = new Set<string>();
  const orderMarket = new Map<string, MarketplaceId>();
  const invoiceMarket = new Map<string, MarketplaceId>();
  (sales || []).forEach((line) => {
    const date = parseDay(line.activityDate) || "";
    const marketplace = marketplaceIdFor(line.accountId, line.marketplace);
    const row = day(date, marketplace);
    if (!row) return;
    const sign = line.isReturn ? -1 : 1;
    row.revenue += sign * line.revenue;
    row.cogs += sign * line.cogs;
    row.sales += 1;
    const orderKey = bareOrderKey(line.orderId);
    const invoiceKey = keyOf(line.invoiceId);
    if (orderKey) {
      orders.add(orderKey);
      orderMarket.set(orderKey, marketplace);
    }
    if (invoiceKey) {
      invoices.add(invoiceKey);
      invoiceMarket.set(invoiceKey, marketplace);
    }
  });

  const trackingToOrder = new Map<string, string>();
  (shipments || []).forEach((line) => {
    if (isEsseyShipper(line.shipper)) return;
    const tracking = keyOf(line.trackingId);
    const orderKey = bareOrderKey(matchedFedexOrder(line, (key) => orders.has(bareOrderKey(key))));
    if (tracking && orderKey) trackingToOrder.set(tracking, orderKey);
  });

  (shipments || []).forEach((line) => {
    if (!line.netCharge || isEsseyShipper(line.shipper) || line.isPickup) return;
    const orderKey = bareOrderKey(matchedFedexOrder(line, (key) => orders.has(bareOrderKey(key))));
    const store = orderKey ? orderMarket.get(orderKey) : undefined;
    if (orderKey && (store === "amazon" || store === "walmart" || store === "ebay")) {
      const row = day(line.date || "", store);
      if (row) row.shipping += line.netCharge;
      return;
    }
    if (!isMarketplaceShipment(line)) return;
    const named = line.store === "amazon" || line.store === "walmart" || line.store === "ebay" ? line.store : "unassigned";
    const row = day(line.date || "", named);
    if (row) row.shipping += line.netCharge;
  });

  (fees || []).forEach((line) => {
    if (!line.fee) return;
    const orderKey = bareOrderKey(line.orderId);
    const invoiceKey = keyOf(line.invoiceId);
    const matchedOrder = orderKey && orders.has(orderKey);
    const matchedInvoice = invoiceKey && invoices.has(invoiceKey);
    const marketplace = matchedOrder
      ? orderMarket.get(orderKey) || "unassigned"
      : matchedInvoice
        ? invoiceMarket.get(invoiceKey) || "unassigned"
        : "unassigned";
    const row = day(line.date || "", marketplace);
    if (!row) return;
    if (matchedOrder || matchedInvoice) row.fees += line.fee;
    else row.other += line.fee;
  });

  (claims || []).forEach((line) => {
    if (!line.isPaid || !line.paid || isEsseyShipper(line.shipper)) return;
    const trackingKey = keyOf(line.trackingId);
    const orderKey = trackingKey ? trackingToOrder.get(trackingKey) : undefined;
    const refKey = bareOrderKey(line.orderId);
    const matchedKey = (orderKey && orders.has(orderKey) && orderKey) || (refKey && orders.has(refKey) && refKey) || "";
    const marketplace = matchedKey ? orderMarket.get(matchedKey) : undefined;
    if (marketplace !== "amazon" && marketplace !== "walmart" && marketplace !== "ebay") return;
    const row = day(line.date || "", marketplace);
    if (row) row.claims += line.paid;
  });

  return Array.from(byDay.values())
    .map(finalize)
    .sort((a, b) => a.date.localeCompare(b.date) || a.marketplace.localeCompare(b.marketplace));
}

export function sumDays(days: DayProfit[]): Omit<DayProfit, "date" | "marketplace"> {
  const totals = { revenue: 0, cogs: 0, shipping: 0, fees: 0, claims: 0, other: 0, net: 0, sales: 0 };
  days.forEach((row) => {
    totals.revenue += row.revenue;
    totals.cogs += row.cogs;
    totals.shipping += row.shipping;
    totals.fees += row.fees;
    totals.claims += row.claims;
    totals.other += row.other;
    totals.net += row.net;
    totals.sales += row.sales;
  });
  return {
    revenue: money(totals.revenue) || 0,
    cogs: money(totals.cogs) || 0,
    shipping: money(totals.shipping) || 0,
    fees: money(totals.fees) || 0,
    claims: money(totals.claims) || 0,
    other: money(totals.other) || 0,
    net: money(totals.net) || 0,
    sales: totals.sales,
  };
}

export function collapseByDate(days: DayProfit[]): DayProfit[] {
  const byDate = new Map<string, DayProfit>();
  days.forEach((row) => {
    const existing = byDate.get(row.date);
    if (!existing) {
      byDate.set(row.date, { ...row });
      return;
    }
    existing.revenue += row.revenue;
    existing.cogs += row.cogs;
    existing.shipping += row.shipping;
    existing.fees += row.fees;
    existing.claims += row.claims;
    existing.other += row.other;
    existing.net += row.net;
    existing.sales += row.sales;
  });
  return Array.from(byDate.values()).map(finalize).sort((a, b) => a.date.localeCompare(b.date));
}

export function hasStoreSplit(days: DayProfit[]): boolean {
  return days.some((row) => row.marketplace === "amazon" || row.marketplace === "walmart" || row.marketplace === "ebay");
}

export function daysForStores(days: DayProfit[], stores: "all" | Iterable<StoreId>): DayProfit[] {
  if (stores === "all" || !hasStoreSplit(days)) return days;
  const selected = new Set(stores);
  if (!selected.size) return days;
  return days.filter((row) => selected.has(row.marketplace as StoreId));
}

export function spanOf(dates: string[], files: string[] = [], rows = dates.length): SourceSpan {
  return { from: minDay(dates), to: maxDay(dates), rows, files };
}
