import { maxDay, parseDay } from "../Foundation/dates";
import { money } from "../Foundation/money";
import { headerKey, pick, type SheetRow } from "../Foundation/parse";

/** IET bill-to on FedEx Claims Activity. AOT 209023135 is not marketplace profit. */
export const IET_FEDEX_PAYER_ACCOUNT = "119692466";

export type ClaimLine = {
  trackingId: string;
  orderId: string;
  claimNumber: string;
  status: string;
  paid: number;
  asked: number;
  isPaid: boolean;
  payerAccount: string;
  shipper?: string;
  /** Day the payment is booked. Payment date, otherwise the next date the row actually has. */
  date?: string;
  /** Latest date this row mentions. An open claim still extends coverage through the day it was filed. */
  activityDate?: string;
};

function isIetPayer(account: string): boolean {
  const digits = account.replace(/\D/g, "");
  if (!digits) return true;
  return digits === IET_FEDEX_PAYER_ACCOUNT;
}

export function isPaidClaimStatus(status: string, paid: number): boolean {
  if (paid <= 0) return false;
  const text = status.trim().toLowerCase();
  if (/declin|denied|no\s*pay/.test(text)) return false;
  return text === "pay" || text === "paid" || /\bpaid\b/.test(text);
}

export function looksLikeClaims(rows: SheetRow[]): boolean {
  if (!rows.length) return false;
  const keys = Object.keys(rows[0]).join(" ").toLowerCase();
  return /claimnumber|case number|claim status|claimstatus|total amount paid|payment amount/.test(keys);
}

function cell(row: SheetRow, name: string): string {
  const want = headerKey(name);
  for (const key of Object.keys(row)) {
    if (headerKey(key) !== want) continue;
    const value = String(row[key] ?? "").trim();
    if (value) return value;
  }
  return "";
}

function dated(row: SheetRow, names: string[]): string {
  for (const name of names) {
    const day = parseDay(cell(row, name), true);
    if (day) return day;
  }
  return "";
}

export function parseClaimRows(rows: SheetRow[]): ClaimLine[] {
  return rows
    .map((row) => {
      const status = pick(row, ["ClaimStatus", "Status Type", "Claim Status", "Status"]);
      const paid = money(pick(row, ["Total Amount Paid", "Payment Amount", "Amount Paid"])) || 0;
      const payerAccount = pick(row, ["Payer Account", "Bill to Account Number", "Account"]);
      const paidOn = dated(row, ["Payment Date (dd/mm/yyyy)", "Payment Date"]);
      const resolvedOn = dated(row, ["Claim Resolution Date (dd/mm/yyyy)", "Claim Resolution Date"]);
      const filedOn = dated(row, ["Claim File Date (dd/mm/yyyy)", "Claim File Date"]);
      const shippedOn = dated(row, ["Ship Date (dd/mm/yyyy)", "Ship Date"]);
      const date = paidOn || resolvedOn || shippedOn || filedOn;
      return {
        trackingId: pick(row, ["TrackingId", "Tracking Number", "Tracking ID", "Tracking"]),
        orderId: pick(row, ["CustomerReferenceNumber", "Customer Reference Number", "Original Ref#2"]),
        claimNumber: pick(row, ["ClaimNumber", "Case Number", "Claim Number"]),
        status,
        paid,
        asked: money(pick(row, ["ClaimAmount", "Claim Amount"])) || 0,
        isPaid: isPaidClaimStatus(status, paid),
        payerAccount,
        shipper: pick(row, ["Shipper Company Name", "Shipper Company"]),
        date,
        activityDate: maxDay([paidOn, resolvedOn, filedOn, shippedOn]) || date,
      };
    })
    .filter((line) => (line.trackingId || line.claimNumber || line.orderId) && isIetPayer(line.payerAccount));
}
