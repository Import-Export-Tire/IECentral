/** OEA07V marketplace sales and returns. Amazon 3168, Walmart 3671, eBay 1119. */
import { money, unsigned } from "../Foundation/money";
import { pick, type SheetRow } from "../Foundation/parse";

/** JMK accounts Nancy recs as marketplace. Keep in sync with scripts/filter-oea-marketplace.py */
export const MARKETPLACE_ACCOUNT_IDS = new Set(["1119", "3168", "3671"]);

export const MARKETPLACE_ACCOUNT_LABELS: Record<string, string> = {
  "1119": "eBay",
  "3168": "Amazon",
  "3671": "Walmart",
};

export const STORE_IDS = ["amazon", "walmart", "ebay"] as const;
export type StoreId = (typeof STORE_IDS)[number];
export type MarketplaceId = StoreId | "unassigned";

export const STORE_LABELS: Record<StoreId, string> = {
  amazon: "Amazon",
  walmart: "Walmart",
  ebay: "eBay",
};

const ACCOUNT_TO_STORE: Record<string, StoreId> = {
  "1119": "ebay",
  "3168": "amazon",
  "3671": "walmart",
};

export function marketplaceIdFor(accountId: string, name = ""): MarketplaceId {
  const id = accountId.trim();
  if (ACCOUNT_TO_STORE[id]) return ACCOUNT_TO_STORE[id];
  const text = name.toLowerCase();
  if (text.includes("amazon")) return "amazon";
  if (text.includes("walmart")) return "walmart";
  if (text.includes("ebay")) return "ebay";
  return "unassigned";
}

/** Sld = sale. Adj/RS = return/adjustment. Not ReS (receive) or TrI/TrO (transfer). */
const MARKETPLACE_PURPOSES = new Set(["sld", "adj/rs", "rs"]);

export type OeaLine = {
  itemId: string;
  description: string;
  accountId: string;
  marketplace: string;
  invoiceId: string;
  orderId: string;
  purpose: string;
  qty: number;
  unitCost: number | null;
  cogs: number;
  unitSell: number | null;
  revenue: number;
  activityDate: string;
  isReturn: boolean;
};

export type OeaParseResult = {
  lines: OeaLine[];
  read: number;
  kept: number;
  droppedOtherAccount: number;
  droppedOtherPurpose: number;
  droppedEmpty: number;
};

export function isMarketplaceAccount(accountId: string): boolean {
  return MARKETPLACE_ACCOUNT_IDS.has(accountId.trim());
}

export function isMarketplaceProfitPurpose(purpose: string): boolean {
  return MARKETPLACE_PURPOSES.has(purpose.trim().toLowerCase());
}

export function isReturnPurpose(purpose: string): boolean {
  const normalized = purpose.trim().toLowerCase();
  if (normalized === "sld") return false;
  return normalized === "adj/rs" || normalized === "rs" || /ret|return|rs\b/i.test(purpose);
}

function toLine(row: SheetRow): OeaLine {
  const purpose = pick(row, ["Trn Pur", "TrnPur", "Transaction Purpose", "Type"]);
  const rawCogs = money(
    pick(row, ["Ext Cost FET In", "Ext Cost FET", "Ext Cost F", "COGS", "Ext Cost"])
  );
  const rawRevenue = money(
    pick(row, ["Ext Sell FET In", "Ext Sell FET", "Ext Sell", "REVENUE"])
  );
  const qty = money(pick(row, ["Qty Sl/Rc", "Qty S/Rc", "Qty SRc", "Qty", "Quantity"])) || 0;
  const accountId = pick(row, ["Account Id", "AccountId", "Account"]);
  const named = pick(row, ["Abbreviated Name", "Abbreviat", "Abbreviation", "Vendor"]);
  return {
    itemId: pick(row, ["Item Id", "ItemId", "Item"]),
    description: pick(row, ["Item Descrip", "Item Description", "Description"]),
    accountId,
    marketplace: MARKETPLACE_ACCOUNT_LABELS[accountId] || named,
    invoiceId: pick(row, ["Inv Id", "InvId", "Invoice Id", "Invoice"]),
    orderId: pick(row, ["PO Id", "POId", "PO Number", "Order Id"]),
    purpose,
    qty,
    unitCost: money(pick(row, ["U/Cost FET/In", "UnCost FET", "Un Cost FET", "Unit Cost"])),
    cogs: unsigned(rawCogs),
    unitSell: money(pick(row, ["U/Sell FET/In", "UnSell FET", "Un Sell FET", "Unit Sell"])),
    revenue: unsigned(rawRevenue),
    activityDate: pick(row, ["Activity Dt", "Activity Date", "Date"]),
    isReturn: isReturnPurpose(purpose),
  };
}

export function parseOea(rows: SheetRow[]): OeaParseResult {
  const result: OeaParseResult = {
    lines: [],
    read: rows.length,
    kept: 0,
    droppedOtherAccount: 0,
    droppedOtherPurpose: 0,
    droppedEmpty: 0,
  };

  for (const row of rows) {
    const line = toLine(row);
    if (!line.orderId && !line.invoiceId && !line.itemId) {
      result.droppedEmpty += 1;
      continue;
    }
    if (!isMarketplaceAccount(line.accountId)) {
      result.droppedOtherAccount += 1;
      continue;
    }
    if (!isMarketplaceProfitPurpose(line.purpose)) {
      result.droppedOtherPurpose += 1;
      continue;
    }
    result.lines.push(line);
  }
  result.kept = result.lines.length;
  return result;
}

export function parseOeaRows(rows: SheetRow[]): OeaLine[] {
  return parseOea(rows).lines;
}

export function looksLikeOea(rows: SheetRow[]): boolean {
  if (!rows.length) return false;
  const sample = rows[0];
  const keys = Object.keys(sample).join(" ").toLowerCase();
  return /ext sell|ext cost|inv id|po id|trn pur|uncost fet/.test(keys);
}
