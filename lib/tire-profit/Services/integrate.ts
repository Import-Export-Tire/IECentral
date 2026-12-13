/** Parse a Drop file into day P&L and fold it onto the loaded history. */
import { maxDay, minDay, parseDay } from "../Foundation/dates";
import { emptyDay, sumDays, type DayProfit, type ProfitHistory, type SourceSpan } from "../Models/daily";
import { isEsseyShipper, isMarketplaceShipment, parseFedexRows, looksLikeFedex, type FedexLine } from "../Models/fedex";
import { looksLikeNancyRec, parseFeeRows, parseNancySheets, looksLikeFees, type FeeLine } from "../Models/fees";
import { looksLikeClaims, parseClaimRows, type ClaimLine } from "../Models/claims";
import { looksLikeOea, marketplaceIdFor, parseOea, type MarketplaceId, type OeaLine } from "../Models/oea";
import { money } from "../Foundation/money";
import { pickRecSheet, readDroppedSheets } from "../Foundation/parse";

export type DropSlot = "oea" | "fedex" | "fees" | "claims";

export type AddedFile = {
  id: string;
  slot: DropSlot;
  name: string;
  rows: number;
  from: string | null;
  to: string | null;
  days: DayProfit[];
  /** Claim numbers in a dropped claims file, including ones already in the history. */
  claimNumbers?: string[];
};

function stamp(row: DayProfit): DayProfit {
  row.net = money(row.revenue - row.cogs - row.shipping - row.fees - row.other + row.claims) || 0;
  return row;
}

function bucket(): Map<string, DayProfit> {
  return new Map();
}

function place(
  map: Map<string, DayProfit>,
  date: string | undefined,
  marketplace: MarketplaceId,
  add: Partial<Pick<DayProfit, "revenue" | "cogs" | "shipping" | "fees" | "claims" | "other" | "sales">>
): boolean {
  const day = parseDay(date || "") || "";
  if (!day) return false;
  const key = `${day}::${marketplace}`;
  const row = map.get(key) || emptyDay(day, marketplace);
  row.revenue += add.revenue || 0;
  row.cogs += add.cogs || 0;
  row.shipping += add.shipping || 0;
  row.fees += add.fees || 0;
  row.claims += add.claims || 0;
  row.other += add.other || 0;
  row.sales += add.sales || 0;
  map.set(key, stamp(row));
  return true;
}

function listed(map: Map<string, DayProfit>): DayProfit[] {
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date) || a.marketplace.localeCompare(b.marketplace));
}

export function daysFromOea(lines: OeaLine[]): DayProfit[] {
  const map = bucket();
  lines.forEach((line) => {
    const sign = line.isReturn ? -1 : 1;
    place(map, line.activityDate, marketplaceIdFor(line.accountId, line.marketplace), {
      revenue: sign * line.revenue,
      cogs: sign * line.cogs,
      sales: 1,
    });
  });
  return listed(map);
}

export function daysFromFedex(lines: FedexLine[]): DayProfit[] {
  const map = bucket();
  lines.forEach((line) => {
    if (!line.netCharge || isEsseyShipper(line.shipper) || line.isPickup) return;
    if (isMarketplaceShipment(line)) place(map, line.date, "unassigned", { shipping: line.netCharge });
  });
  return listed(map);
}

export function daysFromFees(lines: FeeLine[], marketplace: MarketplaceId = "unassigned"): DayProfit[] {
  const map = bucket();
  lines.forEach((line) => {
    if (!line.fee) return;
    place(map, line.date, marketplace, { fees: line.fee });
  });
  return listed(map);
}

export function daysFromClaims(lines: ClaimLine[]): DayProfit[] {
  const map = bucket();
  lines.forEach((line) => {
    if (!line.isPaid || !line.paid || isEsseyShipper(line.shipper)) return;
    place(map, line.date, "unassigned", { claims: line.paid });
  });
  return listed(map);
}

export function storeFromText(text: string): MarketplaceId {
  const value = text.toLowerCase();
  if (value.includes("amazon")) return "amazon";
  if (value.includes("walmart")) return "walmart";
  if (value.includes("ebay") || value.includes("e-bay")) return "ebay";
  return "unassigned";
}

function filenameEnd(name: string): string {
  const match = name.match(/(\d{2})(\d{2})\s*-\s*(\d{2})(\d{2})/);
  if (!match) return "";
  const yearMatch = name.match(/20\d{2}/);
  const year = yearMatch ? Number(yearMatch[0]) : new Date().getFullYear();
  return parseDay(`${Number(match[3])}/${Number(match[4])}/${year}`) || "";
}

function added(slot: DropSlot, file: File, rows: number, days: DayProfit[]): AddedFile {
  if (!days.length) throw new Error("That file has rows, but none of them have a date we can place.");
  return {
    id: `${slot}-${file.name}-${file.size}-${file.lastModified}`,
    slot,
    name: file.name,
    rows,
    from: minDay(days.map((row) => row.date)),
    to: maxDay(days.map((row) => row.date)),
    days,
  };
}

export async function integrateFile(
  slot: DropSlot,
  file: File,
  options: { skipClaimNumbers?: Set<string> } = {}
): Promise<AddedFile> {
  const sheets = await readDroppedSheets(file);
  const rows = sheets[0]?.rows || [];
  if (!sheets.some((sheet) => sheet.rows.length)) throw new Error("That file has no rows.");

  if (slot === "oea") {
    const body = sheets.flatMap((sheet) => sheet.rows);
    if (!looksLikeOea(body)) throw new Error("This needs an OEA07V file, with Ext Sell FET, Ext Cost FET, PO Id, and Inv Id.");
    const parsed = parseOea(body);
    if (!parsed.lines.length) throw new Error("No marketplace sales in that file.");
    return added(slot, file, parsed.lines.length, daysFromOea(parsed.lines));
  }

  if (slot === "fedex") {
    if (looksLikeClaims(rows)) throw new Error("That is a claims file. Drop it on Claims.");
    if (!looksLikeFedex(rows)) throw new Error("This needs a FedEx detailed billing file, not the invoice list.");
    const lines = parseFedexRows(rows);
    return added(slot, file, lines.length, daysFromFedex(lines));
  }

  if (slot === "claims") {
    if (!looksLikeClaims(rows)) throw new Error("This needs a FedEx claims file with a payment amount.");
    const lines = parseClaimRows(rows);
    if (!lines.length) throw new Error("No paid IET claims in that file.");
    const skip = options.skipClaimNumbers;
    const fresh = skip ? lines.filter((line) => !line.claimNumber || !skip.has(line.claimNumber)) : lines;
    const cover = lines.map((line) => line.activityDate || line.date || "").filter(Boolean);
    const days = daysFromClaims(fresh);
    if (!days.length && !cover.length) throw new Error("No paid IET claims in that file.");
    return {
      id: `${slot}-${file.name}-${file.size}-${file.lastModified}`,
      slot,
      name: file.name,
      rows: lines.length,
      from: minDay([...days.map((row) => row.date), ...cover]),
      to: maxDay([...days.map((row) => row.date), ...cover]),
      days,
      claimNumbers: lines.map((line) => line.claimNumber).filter(Boolean),
    };
  }

  const rec = pickRecSheet(sheets);
  const nancy = looksLikeNancyRec(rec.rows);
  if (!nancy && !looksLikeFees(rec.rows)) {
    if (looksLikeClaims(rows)) throw new Error("That is a claims file. Drop it on Claims.");
    throw new Error("This needs Accounting’s posted rec, with Amazon, Walmart, or eBay fees.");
  }
  const lines = nancy ? parseNancySheets(sheets, filenameEnd(file.name)) : parseFeeRows(rec.rows);
  if (!lines.length) throw new Error("No fees in that file.");
  const marketplace = storeFromText([file.name, ...sheets.map((sheet) => sheet.name)].join(" "));
  return added(slot, file, lines.length, daysFromFees(lines, marketplace));
}

function extendSpan(span: SourceSpan, dates: string[], file: string, rows: number): SourceSpan {
  const extraFrom = minDay(dates);
  const extraTo = maxDay(dates);
  const from = !span.from || (extraFrom && extraFrom < span.from) ? extraFrom : span.from;
  const to = !span.to || (extraTo && extraTo > span.to) ? extraTo : span.to;
  const files = span.files || [];
  return {
    from,
    to,
    rows: (span.rows || 0) + rows,
    files: files.includes(file) ? files : [...files, file],
  };
}

export function applyAdditions(history: ProfitHistory, files: AddedFile[]): ProfitHistory {
  if (!files.length) return history;
  const map = new Map(history.days.map((row) => [`${row.date}::${row.marketplace}`, { ...row }]));
  const coverage = {
    oea: { ...history.coverage.oea, files: [...(history.coverage.oea.files || [])] },
    fedex: { ...history.coverage.fedex, files: [...(history.coverage.fedex.files || [])] },
    fees: { ...history.coverage.fees, files: [...(history.coverage.fees.files || [])] },
    claims: { ...history.coverage.claims, files: [...(history.coverage.claims.files || [])] },
  };
  files.forEach((file) => {
    file.days.forEach((row) => {
      const key = `${row.date}::${row.marketplace}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, { ...row });
        return;
      }
      existing.revenue += row.revenue;
      existing.cogs += row.cogs;
      existing.shipping += row.shipping;
      existing.fees += row.fees;
      existing.claims += row.claims;
      existing.other += row.other;
      existing.sales += row.sales;
      stamp(existing);
    });
    const dates = file.days.map((row) => row.date);
    if (file.from) dates.push(file.from);
    if (file.to) dates.push(file.to);
    coverage[file.slot] = extendSpan(coverage[file.slot], dates, file.name, file.rows);
  });
  const days = Array.from(map.values()).sort(
    (a, b) => a.date.localeCompare(b.date) || a.marketplace.localeCompare(b.marketplace)
  );
  return { ...history, days, totals: sumDays(days), coverage };
}
