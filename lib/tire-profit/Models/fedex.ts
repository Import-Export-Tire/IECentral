/** FedEx detailed bill. Marketplace charges on ship date. Essey pickup is Other, not Shipping. */
import { parseDay } from "../Foundation/dates";
import { compactId, money } from "../Foundation/money";
import type { MarketplaceId } from "./oea";
import { headerKey, pick, type SheetRow } from "../Foundation/parse";

export type FedexLine = {
  trackingId: string;
  orderId: string;
  /** Every reference on the row. The marketplace order is sometimes the PO column and sometimes Ref#2. */
  orderIds?: string[];
  sku: string;
  shipper?: string;
  /** The label names a store but not an order, as when Ref#3 is the word eBay. */
  store?: MarketplaceId;
  netCharge: number;
  isPickup: boolean;
  description: string;
  date?: string;
};

const ORDER_COLUMNS = [
  "Original Ref#3/PO Number",
  "Updated Ref#3/PO Number",
  "Original Ref#2",
  "Updated Ref#2",
];

function column(row: SheetRow, name: string): string {
  const want = headerKey(name);
  for (const key of Object.keys(row)) {
    if (headerKey(key) === want) return String(row[key] ?? "").trim();
  }
  return "";
}

/** Store names show up in a reference column and are not order numbers. */
function orderCandidates(row: SheetRow): string[] {
  const values: string[] = [];
  const seen = new Set<string>();
  for (const name of ORDER_COLUMNS) {
    const value = column(row, name);
    if (!value || /^(amazon|walmart|ebay)$/i.test(value)) continue;
    const key = compactId(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    values.push(value);
  }
  return values;
}

function namedStore(row: SheetRow): MarketplaceId | undefined {
  for (const name of ORDER_COLUMNS) {
    const value = column(row, name);
    if (/^amazon$/i.test(value)) return "amazon";
    if (/^walmart$/i.test(value)) return "walmart";
    if (/^ebay$/i.test(value)) return "ebay";
  }
  return undefined;
}

export function fedexOrderIds(line: Pick<FedexLine, "orderId" | "orderIds">): string[] {
  const raw = line.orderIds?.length ? line.orderIds : [line.orderId];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const value of raw) {
    const key = compactId(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    ids.push(key);
  }
  return ids;
}

/** Essey is a separate business on the same FedEx account. It is not marketplace profit. */
export function isEsseyShipper(name?: string): boolean {
  return /essey/i.test(name || "");
}

const AMAZON_ORDER = /\d{3}-\d{7}-\d{7}/;
const EBAY_ORDER = /\d{2}-\d{5}-\d{5}/;
const WALMART_ORDER = /^\d{12,}$/;

/** A marketplace label, even when the order number is missing. Dealer and wholesale refs are not. */
export function isMarketplaceShipment(line: Pick<FedexLine, "orderId" | "orderIds" | "store">): boolean {
  if (line.store === "amazon" || line.store === "walmart" || line.store === "ebay") return true;
  const values = line.orderIds?.length ? line.orderIds : line.orderId ? [line.orderId] : [];
  return values.some((value) => {
    const text = String(value || "").trim();
    if (!text) return false;
    if (/channel advisor/i.test(text)) return true;
    if (AMAZON_ORDER.test(text) || EBAY_ORDER.test(text)) return true;
    return WALMART_ORDER.test(text);
  });
}

/** The reference that is a marketplace order, when one of them is. */
export function matchedFedexOrder(
  line: Pick<FedexLine, "orderId" | "orderIds">,
  isKnown: (key: string) => boolean
): string {
  return fedexOrderIds(line).find(isKnown) || "";
}

export function parseFedexRows(rows: SheetRow[]): FedexLine[] {
  return rows
    .map((row) => {
      const chargeName = pick(row, ["Tracking ID Charge Description", "Charge Description"]);
      const orderIds = orderCandidates(row);
      return {
        trackingId: pick(row, ["Express or Ground Tracking ID", "Tracking ID", "Tracking"]),
        orderId: orderIds[0] || "",
        orderIds,
        sku: pick(row, ["Original Customer Reference", "Updated Customer Reference"]),
        shipper: pick(row, ["Shipper Company", "Shipper Company Name"]),
        store: namedStore(row),
        netCharge: money(pick(row, ["Net Charge Amount", "Net Charge"])) || 0,
        isPickup: /regularly scheduled pickup|on-call pickup|weekly pickup/i.test(chargeName),
        description: chargeName,
        date:
          parseDay(pick(row, ["Shipment Date", "POD Delivery Date", "Invoice Date", "InvoiceDate"])) || "",
      };
    })
    .filter((line) => line.trackingId || line.orderId || line.netCharge);
}

export function looksLikeFedex(rows: SheetRow[]): boolean {
  if (!rows.length) return false;
  const keys = Object.keys(rows[0]).join(" ").toLowerCase();
  return /net charge|tracking id|original ref#2|original customer reference/.test(keys);
}
