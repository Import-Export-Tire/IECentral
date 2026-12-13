/** Month shards under C:\MY DOCUMENTS\tire-profit-lines. GET /lines never parses CSVs. */
import fs from "fs";
import path from "path";
import { DOCS_DIR } from "./archives";
import { monthsInRange } from "../Foundation/dates";
import type { TireLine } from "../Models/lines";

export const LINES_SCHEMA = 2;
export const LINES_CACHE = path.join(DOCS_DIR, "tire-profit-lines.json");
export const LINES_DIR = path.join(DOCS_DIR, "tire-profit-lines");
export const MAX_LINE_MONTHS = 18;

type MonthFile = {
  schema: number;
  month: string;
  lines: TireLine[];
};

const memory = new Map<string, { mtime: number; lines: TireLine[] }>();

function monthPath(month: string): string {
  return path.join(LINES_DIR, `${month}.json`);
}

function readMonthFile(month: string): TireLine[] {
  const file = monthPath(month);
  if (!fs.existsSync(file)) {
    memory.set(month, { mtime: 0, lines: [] });
    return [];
  }
  const mtime = fs.statSync(file).mtimeMs;
  const cached = memory.get(month);
  if (cached && cached.mtime === mtime) return cached.lines;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as MonthFile;
    const lines = parsed.schema === LINES_SCHEMA && Array.isArray(parsed.lines) ? parsed.lines : [];
    memory.set(month, { mtime, lines });
    return lines;
  } catch {
    memory.set(month, { mtime, lines: [] });
    return [];
  }
}

export function writeMonthFile(month: string, lines: TireLine[]): void {
  if (!fs.existsSync(LINES_DIR)) fs.mkdirSync(LINES_DIR, { recursive: true });
  const file = monthPath(month);
  const body: MonthFile = { schema: LINES_SCHEMA, month, lines };
  fs.writeFileSync(file, JSON.stringify(body));
  memory.set(month, { mtime: fs.statSync(file).mtimeMs, lines });
}

/** One-time split of the old all-years dump into month files. Never parse source CSVs here. */
export function migrateLegacyLinesCache(): number {
  if (!fs.existsSync(LINES_CACHE)) return 0;
  if (fs.existsSync(LINES_DIR) && fs.readdirSync(LINES_DIR).some((name) => name.endsWith(".json"))) {
    try {
      fs.unlinkSync(LINES_CACHE);
    } catch {
      /* keep serving months even if the dump can't be deleted */
    }
    return 0;
  }
  let parsed: { lines?: TireLine[] };
  try {
    parsed = JSON.parse(fs.readFileSync(LINES_CACHE, "utf8"));
  } catch {
    return 0;
  }
  const lines = Array.isArray(parsed.lines) ? parsed.lines : [];
  const byMonth = new Map<string, TireLine[]>();
  lines.forEach((line) => {
    const month = (line.date || "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    const bucket = byMonth.get(month);
    if (bucket) bucket.push(line);
    else byMonth.set(month, [line]);
  });
  byMonth.forEach((monthLines, month) => writeMonthFile(month, monthLines));
  try {
    fs.unlinkSync(LINES_CACHE);
  } catch {
    /* month files are enough */
  }
  return byMonth.size;
}

export function loadTireLinesInRange(from: string, to: string): TireLine[] {
  migrateLegacyLinesCache();
  const months = monthsInRange(from, to);
  if (months.length > MAX_LINE_MONTHS) {
    throw new Error(`Pick a range of ${MAX_LINE_MONTHS} months or less.`);
  }
  const rows: TireLine[] = [];
  months.forEach((month) => {
    readMonthFile(month).forEach((line) => rows.push(line));
  });
  return rows;
}
