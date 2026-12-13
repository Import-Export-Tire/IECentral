/** Tire and Line rows. Real SKUs only. Hub leftovers and GL bookings stay on Month/Week. */
import { parseDay, inRange } from "../Foundation/dates";
import { compactId, money } from "../Foundation/money";
import { marketplaceIdFor, STORE_LABELS, type MarketplaceId, type OeaLine, type StoreId } from "./oea";
import { isEsseyShipper, matchedFedexOrder, type FedexLine } from "./fedex";
import type { FeeLine } from "./fees";
import type { ClaimLine } from "./claims";
import {
  addCatalogEntry,
  applyHubTireNames,
  emptyCatalog,
  isHubItem,
  orderSkuKey,
  type TireCatalog,
} from "./hubTires";

export type SheetView = "tire" | "line";

export type TireLine = {
  date: string;
  store: MarketplaceId;
  itemId: string;
  description: string;
  orderId: string;
  invoiceId: string;
  kind: "sale" | "return";
  qty: number;
  sales: number;
  revenue: number;
  cogs: number;
  shipping: number;
  fees: number;
  claims: number;
  net: number;
};

export type TireSku = {
  itemId: string;
  description: string;
  store: MarketplaceId | "mixed";
  lines: number;
  qty: number;
  sales: number;
  revenue: number;
  cogs: number;
  shipping: number;
  fees: number;
  claims: number;
  net: number;
};

export type LineTotals = {
  sales: number;
  qty: number;
  revenue: number;
  cogs: number;
  shipping: number;
  fees: number;
  claims: number;
  net: number;
};

export type LineQuery = {
  from: string;
  to: string;
  store: "all" | StoreId;
  view: SheetView;
  q?: string;
  item?: string;
  offset?: number;
  limit?: number;
};

type MutableLine = TireLine & { orderKey: string; invoiceKey: string; itemKey: string };

function keyOf(value: string): string {
  return compactId(value);
}

function bareOrderKey(value: string): string {
  return keyOf(value).replace(/_\d+$/, "");
}

function allocate(amount: number, weights: number[]): number[] {
  const n = weights.length;
  if (!n) return [];
  const abs = weights.map((weight) => Math.abs(weight));
  const sum = abs.reduce((total, weight) => total + weight, 0);
  const parts: number[] = [];
  let used = 0;
  for (let i = 0; i < n; i++) {
    if (i === n - 1) {
      parts.push(money(amount - used) || 0);
      continue;
    }
    const share = money(sum ? (amount * abs[i]) / sum : amount / n) || 0;
    parts.push(share);
    used += share;
  }
  return parts;
}

function emptyTotals(): LineTotals {
  return { sales: 0, qty: 0, revenue: 0, cogs: 0, shipping: 0, fees: 0, claims: 0, net: 0 };
}

function stamp(row: { revenue: number; cogs: number; shipping: number; fees: number; claims: number; net: number }) {
  row.revenue = money(row.revenue) || 0;
  row.cogs = money(row.cogs) || 0;
  row.shipping = money(row.shipping) || 0;
  row.fees = money(row.fees) || 0;
  row.claims = money(row.claims) || 0;
  row.net = money(row.revenue - row.cogs - row.shipping - row.fees + row.claims) || 0;
  return row;
}

function haystack(line: TireLine): string {
  const store = line.store === "unassigned" ? "" : STORE_LABELS[line.store];
  return `${line.itemId} ${line.description} ${line.orderId} ${line.invoiceId} ${store} ${line.date}`.toLowerCase();
}

/** Tire/Line is SKUs. GL fee bookings, company PTTY lines, and unlabeled dropship programs stay on Month/Week. */
export function isTireSkuRow(line: { itemId: string; description: string }): boolean {
  const item = (line.itemId || "").trim();
  const desc = (line.description || "").trim();
  if (!item && !desc) return false;
  if (isHubItem(item)) return false;
  const itemKey = item.toUpperCase();
  if (itemKey.startsWith("PTTY")) return false;
  if (itemKey === "MISC") return false;
  if (desc.startsWith("~") || desc.startsWith("=")) return false;
  return true;
}

function mostCommonSku(shipments: FedexLine[], knownOrders: Set<string>): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  (shipments || []).forEach((line) => {
    if (isEsseyShipper(line.shipper) || !line.sku) return;
    const orderKey = orderSkuKey(matchedFedexOrder(line, (key) => knownOrders.has(orderSkuKey(key))));
    if (!orderKey) return;
    const bySku = counts.get(orderKey) || new Map<string, number>();
    bySku.set(line.sku, (bySku.get(line.sku) || 0) + 1);
    counts.set(orderKey, bySku);
  });
  const chosen = new Map<string, string>();
  counts.forEach((bySku, orderKey) => {
    let best = "";
    let n = 0;
    bySku.forEach((count, sku) => {
      if (count > n) {
        best = sku;
        n = count;
      }
    });
    if (best) chosen.set(orderKey, best);
  });
  return chosen;
}

function catalogFromLines(lines: Array<{ itemId: string; description: string }>, extra?: TireCatalog): TireCatalog {
  const catalog = emptyCatalog();
  extra?.byMfg.forEach((list, key) => catalog.byMfg.set(key, list.slice()));
  extra?.byKey.forEach((name, key) => catalog.byKey.set(key, name));
  lines.forEach((line) => {
    if (!isHubItem(line.itemId)) addCatalogEntry(catalog, { itemId: line.itemId, description: line.description });
  });
  return catalog;
}

export function buildTireLines(
  sales: OeaLine[],
  shipments: FedexLine[],
  fees: FeeLine[],
  claims: ClaimLine[] = [],
  catalog?: TireCatalog
): TireLine[] {
  const lines: MutableLine[] = [];
  const byOrder = new Map<string, number[]>();
  const byInvoice = new Map<string, number[]>();
  const orders = new Set<string>();

  (sales || []).forEach((line) => {
    const date = parseDay(line.activityDate) || "";
    if (!date) return;
    const sign = line.isReturn ? -1 : 1;
    const orderKey = bareOrderKey(line.orderId);
    const invoiceKey = keyOf(line.invoiceId);
    const index = lines.length;
    lines.push({
      date,
      store: marketplaceIdFor(line.accountId, line.marketplace),
      itemId: line.itemId,
      description: line.description,
      orderId: line.orderId,
      invoiceId: line.invoiceId,
      kind: line.isReturn ? "return" : "sale",
      qty: Math.abs(line.qty || 0),
      sales: 1,
      revenue: sign * (line.revenue || 0),
      cogs: sign * (line.cogs || 0),
      shipping: 0,
      fees: 0,
      claims: 0,
      net: 0,
      orderKey,
      invoiceKey,
      itemKey: keyOf(line.itemId),
    });
    if (orderKey) {
      orders.add(orderKey);
      const list = byOrder.get(orderKey) || [];
      list.push(index);
      byOrder.set(orderKey, list);
    }
    if (invoiceKey) {
      const list = byInvoice.get(invoiceKey) || [];
      list.push(index);
      byInvoice.set(invoiceKey, list);
    }
  });

  const shipping = lines.map(() => 0);
  const feeAmt = lines.map(() => 0);
  const claimAmt = lines.map(() => 0);
  const orderShip = new Map<string, number>();
  const skuShip = new Map<string, number>();
  const orderFee = new Map<string, number>();
  const orderClaim = new Map<string, number>();

  function bump(map: Map<string, number>, key: string, amount: number) {
    if (!key || !amount) return;
    map.set(key, (map.get(key) || 0) + amount);
  }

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
    if (!orderKey || !byOrder.has(orderKey)) return;
    const skuKey = keyOf(line.sku);
    const members = byOrder.get(orderKey) || [];
    const skuHits = skuKey ? members.filter((index) => lines[index].itemKey === skuKey) : [];
    if (skuHits.length) bump(skuShip, `${orderKey}::${skuKey}`, line.netCharge);
    else bump(orderShip, orderKey, line.netCharge);
  });

  (fees || []).forEach((line) => {
    if (!line.fee) return;
    const orderKey = bareOrderKey(line.orderId);
    const invoiceKey = keyOf(line.invoiceId);
    if (orderKey && byOrder.has(orderKey)) {
      bump(orderFee, orderKey, line.fee);
      return;
    }
    if (invoiceKey && byInvoice.has(invoiceKey)) {
      const members = byInvoice.get(invoiceKey) || [];
      const host = lines[members[0]]?.orderKey;
      if (host) bump(orderFee, host, line.fee);
      else {
        const shares = allocate(
          line.fee,
          members.map((index) => lines[index].revenue)
        );
        members.forEach((index, i) => {
          feeAmt[index] = money((feeAmt[index] || 0) + shares[i]) || 0;
        });
      }
    }
  });

  (claims || []).forEach((line) => {
    if (!line.isPaid || !line.paid || isEsseyShipper(line.shipper)) return;
    const trackingKey = keyOf(line.trackingId);
    const fromTrack = trackingKey ? trackingToOrder.get(trackingKey) : "";
    const fromRef = bareOrderKey(line.orderId);
    const orderKey = (fromTrack && byOrder.has(fromTrack) && fromTrack) || (fromRef && byOrder.has(fromRef) && fromRef) || "";
    if (orderKey) bump(orderClaim, orderKey, line.paid);
  });

  skuShip.forEach((amount, key) => {
    const split = key.indexOf("::");
    const orderKey = key.slice(0, split);
    const itemKey = key.slice(split + 2);
    const members = (byOrder.get(orderKey) || []).filter((index) => lines[index].itemKey === itemKey);
    if (!members.length) return;
    const shares = allocate(
      amount,
      members.map((index) => lines[index].revenue)
    );
    members.forEach((index, i) => {
      shipping[index] = money((shipping[index] || 0) + shares[i]) || 0;
    });
  });

  function spread(map: Map<string, number>, target: number[]) {
    map.forEach((amount, orderKey) => {
      const members = byOrder.get(orderKey) || [];
      if (!members.length) return;
      const shares = allocate(
        amount,
        members.map((index) => lines[index].revenue)
      );
      members.forEach((index, i) => {
        target[index] = money((target[index] || 0) + shares[i]) || 0;
      });
    });
  }

  spread(orderShip, shipping);
  spread(orderFee, feeAmt);
  spread(orderClaim, claimAmt);

  const built = lines.map((line, index) => {
    line.shipping = shipping[index] || 0;
    line.fees = feeAmt[index] || 0;
    line.claims = claimAmt[index] || 0;
    stamp(line);
    return {
      date: line.date,
      store: line.store,
      itemId: line.itemId,
      description: line.description,
      orderId: line.orderId,
      invoiceId: line.invoiceId,
      kind: line.kind,
      qty: line.qty,
      sales: line.sales,
      revenue: line.revenue,
      cogs: line.cogs,
      shipping: line.shipping,
      fees: line.fees,
      claims: line.claims,
      net: line.net,
    };
  });
  applyHubTireNames(built, mostCommonSku(shipments, orders), catalogFromLines(built, catalog));
  return built;
}

export function rollTireSkus(lines: TireLine[]): TireSku[] {
  const byItem = new Map<string, TireSku>();
  lines.forEach((line) => {
    const key = keyOf(line.itemId) || line.description || "(no item)";
    const existing = byItem.get(key);
    if (!existing) {
      byItem.set(key, {
        itemId: line.itemId || "(no item)",
        description: line.description,
        store: line.store,
        lines: 1,
        qty: line.qty,
        sales: line.sales,
        revenue: line.revenue,
        cogs: line.cogs,
        shipping: line.shipping,
        fees: line.fees,
        claims: line.claims,
        net: 0,
      });
      return;
    }
    existing.lines += 1;
    existing.qty += line.qty;
    existing.sales += line.sales;
    existing.revenue += line.revenue;
    existing.cogs += line.cogs;
    existing.shipping += line.shipping;
    existing.fees += line.fees;
    existing.claims += line.claims;
    if (existing.store !== line.store) existing.store = "mixed";
    if (!existing.description && line.description) existing.description = line.description;
  });
  return Array.from(byItem.values())
    .map((row) => stamp(row))
    .sort((a, b) => Math.abs(b.revenue) - Math.abs(a.revenue) || a.itemId.localeCompare(b.itemId));
}

export function sumTireLines(lines: Pick<TireLine, keyof LineTotals>[]): LineTotals {
  const totals = emptyTotals();
  lines.forEach((row) => {
    totals.sales += row.sales;
    totals.qty += row.qty;
    totals.revenue += row.revenue;
    totals.cogs += row.cogs;
    totals.shipping += row.shipping;
    totals.fees += row.fees;
    totals.claims += row.claims;
  });
  stamp(totals);
  return totals;
}

export function filterTireLines(lines: TireLine[], query: LineQuery): TireLine[] {
  const needle = (query.q || "").trim().toLowerCase();
  const itemKey = keyOf(query.item || "");
  return lines.filter((line) => {
    if (!isTireSkuRow(line)) return false;
    if (!inRange(line.date, query.from, query.to)) return false;
    if (query.store !== "all" && line.store !== query.store) return false;
    if (itemKey && keyOf(line.itemId) !== itemKey) return false;
    if (needle && !haystack(line).includes(needle)) return false;
    return true;
  });
}

export function querySheetDepth(lines: TireLine[], query: LineQuery) {
  const filtered = filterTireLines(lines, query);
  const offset = Math.max(0, query.offset || 0);
  const limit = Math.min(500, Math.max(1, query.limit || 200));
  if (query.view === "tire") {
    const skus = rollTireSkus(filtered);
    return {
      view: "tire" as const,
      rows: skus.slice(offset, offset + limit),
      totalRows: skus.length,
      nextOffset: offset + limit < skus.length ? offset + limit : null,
      totals: sumTireLines(skus),
    };
  }
  const rows = [...filtered].sort((a, b) => a.date.localeCompare(b.date) || a.orderId.localeCompare(b.orderId) || a.itemId.localeCompare(b.itemId));
  return {
    view: "line" as const,
    rows: rows.slice(offset, offset + limit),
    totalRows: rows.length,
    nextOffset: offset + limit < rows.length ? offset + limit : null,
    totals: sumTireLines(rows),
  };
}
