/** Accounting posted recs (Nancy xlsx). Matched fees on Month/Week; unmatched stay Other. */
import { parseDay } from "../Foundation/dates";
import { compactId, money } from "../Foundation/money";
import { headerKey, pick, pickRecSheet, type NamedSheet, type SheetRow } from "../Foundation/parse";

export type FeeLine = {
  invoiceId: string;
  orderId: string;
  fee: number;
  note: string;
  date?: string;
};

function feeColumn(row: SheetRow): string {
  const preferred = [
    "Fee",
    "Fees",
    "Marketplace Fee",
    "Commission",
    "Referral Fee",
    "Total Fees",
    "Amount",
  ];
  const found = pick(row, preferred);
  if (found) return found;
  for (const name of Object.keys(row)) {
    if (/fee|commission/.test(headerKey(name))) return String(row[name] ?? "");
  }
  return "";
}

function looksLikeInvId(value: string): boolean {
  const text = value.trim();
  if (!text) return false;
  if (/^\d{3}-\d{7}-\d{7}$/.test(text)) return false;
  return /^[A-Za-z]\d[A-Za-z0-9]{3,7}$/.test(text);
}

function invoiceFromRow(row: SheetRow): string {
  const labeled = pick(row, ["Inv Id", "InvId", "Invoice Id", "Invoice ID", "Invoice"]);
  if (labeled && looksLikeInvId(labeled)) return labeled.trim().toUpperCase();
  for (const value of Object.values(row)) {
    const text = String(value ?? "").trim();
    if (looksLikeInvId(text)) return text.toUpperCase();
  }
  return labeled.trim();
}

function hasKey(row: SheetRow, name: string): boolean {
  const want = headerKey(name);
  return Object.keys(row).some((key) => headerKey(key) === want);
}

const ORDER_ID_KEYS = [
  "order id",
  "PO Id",
  "POId",
  "Order Id",
  "Order ID",
  "Amazon Order Id",
  "Walmart Order Id",
  "eBay Order Id",
  "Order Number",
];

function postedFee(row: SheetRow): number {
  const other = money(pick(row, ["other", "Other"])) ?? 0;
  if (hasKey(row, "Fees") || hasKey(row, "Fees w/Rec")) {
    return (money(pick(row, ["Fees", "Fees w/Rec"])) ?? 0) + other;
  }
  if (hasKey(row, "Amazon fees")) {
    return (money(pick(row, ["Amazon fees"])) ?? 0) + other;
  }
  const selling = money(pick(row, ["selling fees"])) ?? 0;
  const regulatory = money(pick(row, ["Regulatory Fee"])) ?? 0;
  return selling + regulatory + other;
}

/** Nancy recs Amazon, Walmart, and eBay. Working sheet is the source of posted fees. */
export function looksLikeNancyRec(rows: SheetRow[]): boolean {
  if (!rows.length) return false;
  const keys = Object.keys(rows[0]).map(headerKey);
  if (!keys.includes("orderid")) return false;
  return (
    keys.includes("fees") ||
    keys.includes("feeswrec") ||
    keys.includes("amazonfees") ||
    keys.includes("sellingfees")
  );
}

function parseNancyRec(rows: SheetRow[]): FeeLine[] {
  return rows
    .map((row) => ({
      invoiceId: invoiceFromRow(row),
      orderId: pick(row, ORDER_ID_KEYS),
      fee: money(-postedFee(row)) ?? 0,
      note: pick(row, ["type", "Transaction type", "Note", "Notes", "Reason", "Description"]),
      date: parseDay(pick(row, ["date/time", "date", "Date", "Activity Date"])) || "",
    }))
    .filter((line) => (line.invoiceId || line.orderId) && line.fee !== 0);
}

function dateByOrder(sheets: NamedSheet[]): Map<string, string> {
  const dates = new Map<string, string>();
  sheets.forEach((sheet) => {
    sheet.rows.forEach((row) => {
      const orderId = compactId(pick(row, ORDER_ID_KEYS));
      const day = parseDay(pick(row, ["date/time", "date", "Date", "Activity Date"]));
      if (orderId && day && !dates.has(orderId)) dates.set(orderId, day);
    });
  });
  return dates;
}

/** Rec sheet plus dates borrowed from the Amazon dump in the same workbook. */
export function parseNancySheets(sheets: NamedSheet[], fallbackDate = ""): FeeLine[] {
  const rec = pickRecSheet(sheets);
  if (!rec.rows.length) return [];
  const dates = dateByOrder(sheets);
  return parseFeeRows(rec.rows).map((line) => ({
    ...line,
    date: line.date || dates.get(compactId(line.orderId)) || fallbackDate,
  }));
}

export function parseFeeRows(rows: SheetRow[]): FeeLine[] {
  if (looksLikeNancyRec(rows)) return parseNancyRec(rows);
  return rows
    .map((row) => ({
      invoiceId: pick(row, ["Inv Id", "InvId", "Invoice Id", "Invoice ID", "Invoice"]),
      orderId: pick(row, ORDER_ID_KEYS),
      fee: Math.abs(money(feeColumn(row)) || 0),
      note: pick(row, ["type", "Transaction type", "Note", "Notes", "Reason", "Description"]),
      date: parseDay(pick(row, ["date/time", "date", "Date", "Activity Date"])) || "",
    }))
    .filter((line) => line.invoiceId || line.orderId);
}

export function looksLikeFees(rows: SheetRow[]): boolean {
  if (!rows.length) return false;
  if (looksLikeNancyRec(rows)) return true;
  const keys = Object.keys(rows[0]).join(" ").toLowerCase();
  return /fee|commission|invoice/.test(keys);
}
