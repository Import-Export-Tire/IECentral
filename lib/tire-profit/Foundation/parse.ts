/** Workbook sheets and column picking. Source parsers live in Models. */
import * as XLSX from "xlsx";

export type SheetRow = Record<string, string>;

export function headerKey(value: string): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export function pick(row: SheetRow, names: string[]): string {
  const keys = names.map(headerKey);
  for (const name of Object.keys(row)) {
    if (keys.includes(headerKey(name))) return String(row[name] ?? "").trim();
  }
  return "";
}

export type NamedSheet = { name: string; rows: SheetRow[] };

export function parseTable(text: string): SheetRow[] {
  const workbook = XLSX.read(text, { type: "string", raw: false });
  return pickRecSheet(namedSheets(workbook)).rows;
}

export function parseWorkbook(buffer: ArrayBuffer): SheetRow[] {
  return pickRecSheet(parseWorkbookSheets(buffer)).rows;
}

export function parseWorkbookSheets(buffer: ArrayBuffer): NamedSheet[] {
  const workbook = XLSX.read(buffer, { type: "array", raw: false });
  return namedSheets(workbook);
}

function namedSheets(workbook: XLSX.WorkBook): NamedSheet[] {
  return workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    const rows = XLSX.utils
      .sheet_to_json<SheetRow>(sheet, { defval: "", raw: false })
      .filter((row) => Object.values(row).some((value) => String(value || "").trim()));
    return { name, rows };
  });
}

function recScore(sheet: NamedSheet): number {
  const keys = Object.keys(sheet.rows[0] || {}).map(headerKey);
  const dump = keys.includes("settlementid") && keys.includes("sku");
  let score = 0;
  const label = sheet.name.trim().toLowerCase();
  if (/^workingg+$/.test(label)) score += 12;
  else if (label === "working") score += 8;
  if (dump) score -= 10;
  if (keys.includes("orderid")) score += 2;
  if (keys.includes("fees") || keys.includes("feeswrec") || keys.includes("amazonfees")) score += 8;
  if (keys.includes("sellingfees") && !dump) score += 4;
  if (keys.includes("transactiontype") && keys.includes("amazonfees")) score += 8;
  return score;
}

/** Nancy's rec sheet, not the raw Amazon dump she pasted beside it. */
export function pickRecSheet(sheets: NamedSheet[]): NamedSheet {
  if (!sheets.length) return { name: "", rows: [] };
  return sheets.slice().sort((a, b) => recScore(b) - recScore(a) || a.name.localeCompare(b.name))[0];
}

export async function readDroppedFile(file: File): Promise<SheetRow[]> {
  const sheets = await readDroppedSheets(file);
  return pickRecSheet(sheets).rows;
}

export async function readDroppedSheets(file: File): Promise<NamedSheet[]> {
  const name = file.name.toLowerCase();
  if (/\.xlsx?$/.test(name)) {
    const buffer = await file.arrayBuffer();
    return parseWorkbookSheets(buffer);
  }
  const text = await file.text();
  return [{ name: file.name, rows: parseTable(text) }];
}
