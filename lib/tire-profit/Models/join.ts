/** Order-level join for tests. The live Sheet uses lines.ts. */
import { compactId, money } from "../Foundation/money";
import type { OeaLine } from "./oea";
import { isEsseyShipper, matchedFedexOrder, type FedexLine } from "./fedex";
import type { FeeLine } from "./fees";
import type { ClaimLine } from "./claims";

export type ProfitRow = {
  orderId: string;
  invoiceId: string;
  marketplace: string;
  itemId: string;
  description: string;
  revenue: number;
  cogs: number;
  shipping: number | null;
  fees: number | null;
  claims: number;
  grossProfit: number;
  netProfit: number | null;
  margin: number | null;
  missingShipping: boolean;
  missingFees: boolean;
};

export type OtherCost = {
  kind: "shipping" | "fee" | "claim";
  label: string;
  amount: number;
  note: string;
};

export type ProfitReport = {
  rows: ProfitRow[];
  other: OtherCost[];
  totals: {
    revenue: number;
    cogs: number;
    grossProfit: number;
    shipping: number;
    fees: number;
    claims: number;
    other: number;
    netProfit: number;
    margin: number | null;
  };
};

function keyOf(value: string): string {
  return compactId(value);
}

export function joinProfit(
  sales: OeaLine[],
  shipments: FedexLine[],
  fees: FeeLine[],
  claims: ClaimLine[] = []
): ProfitReport {
  const byOrder = new Map<string, ProfitRow>();

  function rowFor(orderId: string, invoiceId: string, marketplace: string): ProfitRow {
    const key = keyOf(orderId) || keyOf(invoiceId);
    const existing = byOrder.get(key);
    if (existing) return existing;
    const created: ProfitRow = {
      orderId,
      invoiceId,
      marketplace,
      itemId: "",
      description: "",
      revenue: 0,
      cogs: 0,
      shipping: null,
      fees: null,
      claims: 0,
      grossProfit: 0,
      netProfit: null,
      margin: null,
      missingShipping: true,
      missingFees: true,
    };
    byOrder.set(key, created);
    return created;
  }

  (sales || []).forEach((line) => {
    const row = rowFor(line.orderId, line.invoiceId, line.marketplace || line.accountId);
    if (!row.invoiceId) row.invoiceId = line.invoiceId;
    if (!row.orderId) row.orderId = line.orderId;
    if (!row.itemId) row.itemId = line.itemId;
    if (!row.description) row.description = line.description;
    const sign = line.isReturn ? -1 : 1;
    row.revenue += sign * line.revenue;
    row.cogs += sign * line.cogs;
  });

  const trackingToOrder = new Map<string, string>();
  (shipments || []).forEach((line) => {
    if (isEsseyShipper(line.shipper) || line.isPickup) return;
    const tracking = keyOf(line.trackingId);
    const orderKey = matchedFedexOrder(line, (key) => byOrder.has(key));
    if (tracking && orderKey) trackingToOrder.set(tracking, orderKey);
  });

  (shipments || []).forEach((line) => {
    if (isEsseyShipper(line.shipper) || line.isPickup) return;
    const key = matchedFedexOrder(line, (orderKey) => byOrder.has(orderKey));
    const row = key ? byOrder.get(key) : undefined;
    if (!row) return;
    row.shipping = money((row.shipping || 0) + line.netCharge);
    row.missingShipping = false;
  });

  const usedFee = new Set<number>();
  (fees || []).forEach((line, index) => {
    const orderKey = keyOf(line.orderId);
    const invoiceKey = keyOf(line.invoiceId);
    let row: ProfitRow | undefined;
    if (orderKey) row = byOrder.get(orderKey);
    if (!row && invoiceKey) {
      row = Array.from(byOrder.values()).find((item) => keyOf(item.invoiceId) === invoiceKey);
    }
    if (!row) return;
    usedFee.add(index);
    row.fees = money((row.fees || 0) + line.fee);
    row.missingFees = false;
  });

  (claims || []).forEach((line) => {
    if (!line.isPaid || !line.paid || isEsseyShipper(line.shipper)) return;
    const trackingKey = keyOf(line.trackingId);
    const orderKey = trackingKey ? trackingToOrder.get(trackingKey) : undefined;
    const refKey = keyOf(line.orderId);
    const row = (orderKey && byOrder.get(orderKey)) || (refKey ? byOrder.get(refKey) : undefined);
    if (!row) return;
    row.claims = money((row.claims || 0) + line.paid) || 0;
  });

  const rows = Array.from(byOrder.values()).map((row) => {
    row.revenue = money(row.revenue) || 0;
    row.cogs = money(row.cogs) || 0;
    row.claims = money(row.claims) || 0;
    row.grossProfit = money(row.revenue - row.cogs) || 0;
    if (row.shipping != null && row.fees != null) {
      row.netProfit = money(row.revenue - row.cogs - row.shipping - row.fees + row.claims);
      row.margin = row.revenue ? (row.netProfit || 0) / row.revenue : null;
    }
    return row;
  });
  rows.sort((a, b) => (a.netProfit ?? Infinity) - (b.netProfit ?? Infinity));

  const other: OtherCost[] = [];
  (fees || []).forEach((line, index) => {
    if (usedFee.has(index)) return;
    if (!line.fee) return;
    other.push({
      kind: "fee",
      label: line.invoiceId || line.orderId || "Fee",
      amount: line.fee,
      note: line.note || "No matching OEA07V invoice",
    });
  });
  const shipping = rows.reduce((sum, row) => sum + (row.shipping || 0), 0);
  const feeTotal = rows.reduce((sum, row) => sum + (row.fees || 0), 0);
  const claimTotal = rows.reduce((sum, row) => sum + (row.claims || 0), 0);
  const otherTotal = other.reduce((sum, item) => sum + item.amount, 0);
  const revenue = rows.reduce((sum, row) => sum + row.revenue, 0);
  const cogs = rows.reduce((sum, row) => sum + row.cogs, 0);
  const netProfit = money(revenue - cogs - shipping - feeTotal - otherTotal + claimTotal) || 0;

  return {
    rows,
    other,
    totals: {
      revenue: money(revenue) || 0,
      cogs: money(cogs) || 0,
      grossProfit: money(revenue - cogs) || 0,
      shipping: money(shipping) || 0,
      fees: money(feeTotal) || 0,
      claims: money(claimTotal) || 0,
      other: money(otherTotal) || 0,
      netProfit,
      margin: revenue ? netProfit / revenue : null,
    },
  };
}

export type JoinCoverage = {
  orders: number;
  ready: number;
  waitingShipping: number;
  waitingFees: number;
  waitingBoth: number;
  other: number;
  otherShipping: number;
  otherFee: number;
  otherClaim: number;
};

/** How many order rows can print Profit, and what is still sitting in Other. */
export function joinCoverage(report: ProfitReport): JoinCoverage {
  let ready = 0;
  let waitingShipping = 0;
  let waitingFees = 0;
  let waitingBoth = 0;
  for (const row of report.rows) {
    if (!row.missingShipping && !row.missingFees) ready += 1;
    else if (row.missingShipping && row.missingFees) waitingBoth += 1;
    else if (row.missingShipping) waitingShipping += 1;
    else waitingFees += 1;
  }
  let otherShipping = 0;
  let otherFee = 0;
  let otherClaim = 0;
  for (const item of report.other) {
    if (item.kind === "shipping") otherShipping += 1;
    else if (item.kind === "fee") otherFee += 1;
    else otherClaim += 1;
  }
  return {
    orders: report.rows.length,
    ready,
    waitingShipping,
    waitingFees,
    waitingBoth,
    other: report.other.length,
    otherShipping,
    otherFee,
    otherClaim,
  };
}
