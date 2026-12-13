/** Split CSV text into rows. Workbook parsing lives in parse.ts. */
import type { SheetRow } from "./parse";

export function parseCsvTable(text: string): string[][] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"' && field === "") inQuotes = true;
    else if (ch === ",") {
      current.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      current.push(field.trim());
      field = "";
      if (current.some((cell) => cell)) rows.push(current);
      current = [];
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
    } else field += ch;
  }
  if (field || current.length) {
    current.push(field.trim());
    if (current.some((cell) => cell)) rows.push(current);
  }
  return rows;
}

export function csvRows(text: string): SheetRow[] {
  const rows: SheetRow[] = [];
  forEachCsvRow(text, (row) => rows.push(row));
  return rows;
}

export function forEachCsvRow(text: string, visit: (row: SheetRow) => void): void {
  const table = parseCsvTable(text);
  if (!table.length) return;
  const headers = table[0];
  for (const cells of table.slice(1)) {
    const row: SheetRow = {};
    headers.forEach((header, index) => {
      row[header || `col${index}`] = cells[index] || "";
    });
    visit(row);
  }
}
