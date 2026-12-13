/** Read C:\MY DOCUMENTS archives. Write tire-profit-daily.json. GET history uses this. */
import fs from "fs";
import path from "path";
import { csvRows } from "../Foundation/csv";
import { parseDay } from "../Foundation/dates";
import { HISTORY_SCHEMA, profitByDay, spanOf, sumDays, type ProfitHistory } from "../Models/daily";
import { parseOea, type OeaLine } from "../Models/oea";
import { parseFedexRows, type FedexLine } from "../Models/fedex";
import { parseNancySheets, type FeeLine } from "../Models/fees";
import { parseClaimRows, type ClaimLine } from "../Models/claims";
import { parseWorkbookSheets } from "../Foundation/parse";

export const DOCS_DIR = "C:\\MY DOCUMENTS";
export const DOWNLOADS_DIR = "C:\\Users\\chill\\Downloads";
export const HISTORY_CACHE = path.join(DOCS_DIR, "tire-profit-daily.json");

export function isOeaArchive(name: string): boolean {
  const file = name.toLowerCase();
  if (file === "oea07v-2017-2021.csv") return true;
  if (/^oea07v-202[2-4]\.csv$/.test(file)) return true;
  if (/^oea07v-20(25|26)\d{2}\.csv$/.test(file)) return true;
  return false;
}

function readCsv(filePath: string) {
  return csvRows(fs.readFileSync(filePath, "utf8"));
}

function readXlsxSheets(filePath: string) {
  const buf = fs.readFileSync(filePath);
  return parseWorkbookSheets(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

export function isNancyArchive(name: string): boolean {
  return /posted(?: \(\d+\))?\.xlsx$/i.test(name);
}

export function nancyPeriodKey(name: string): string {
  const match = name.match(/(\d{4})\s*-\s*(\d{4})/);
  return match ? `${match[1]}-${match[2]}` : name.replace(/\s+/g, " ").toLowerCase();
}

export function nancyFilenameEnd(name: string, year = 2026): string {
  const match = name.match(/(\d{2})(\d{2})\s*-\s*(\d{2})(\d{2})/);
  if (!match) return "";
  return parseDay(`${Number(match[3])}/${Number(match[4])}/${year}`) || "";
}

function listOeaFiles(): string[] {
  if (!fs.existsSync(DOCS_DIR)) return [];
  return fs
    .readdirSync(DOCS_DIR)
    .filter(isOeaArchive)
    .map((name) => path.join(DOCS_DIR, name))
    .filter((file) => fs.statSync(file).size > 0)
    .sort();
}

function listFedexFiles(): string[] {
  return ["fedex-detailed-2025.csv", "fedex-detailed-2026.csv"]
    .map((name) => path.join(DOCS_DIR, name))
    .filter((file) => fs.existsSync(file) && fs.statSync(file).size > 0);
}

function claimsFile(): string | null {
  const file = path.join(DOCS_DIR, "fedex-claims-activity-20241108-20261108.csv");
  return fs.existsSync(file) ? file : null;
}

export function knownClaimNumbers(): string[] {
  const file = claimsFile();
  if (!file) return [];
  const numbers = new Set<string>();
  parseClaimRows(readCsv(file)).forEach((line) => {
    if (line.claimNumber) numbers.add(line.claimNumber);
  });
  return [...numbers];
}

function listNancyFiles(): string[] {
  const dirs = [path.join(DOCS_DIR, "nancy-posted"), DOWNLOADS_DIR];
  const chosen = new Map<
    string,
    { file: string; copy: boolean; mtime: number }
  >();
  dirs.forEach((dir) => {
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir).forEach((name) => {
      if (!isNancyArchive(name)) return;
      const file = path.join(dir, name);
      const stat = fs.statSync(file);
      if (!stat.size) return;
      const key = nancyPeriodKey(name);
      const copy = / \(\d+\)\.xlsx$/i.test(name);
      const prev = chosen.get(key);
      if (!prev) {
        chosen.set(key, { file, copy, mtime: stat.mtimeMs });
        return;
      }
      if (prev.copy !== copy) {
        if (!copy) chosen.set(key, { file, copy, mtime: stat.mtimeMs });
        return;
      }
      if (stat.mtimeMs > prev.mtime) chosen.set(key, { file, copy, mtime: stat.mtimeMs });
    });
  });
  return Array.from(chosen.values())
    .map((item) => item.file)
    .sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
}

export type ProfitSources = {
  oea: OeaLine[];
  fedex: FedexLine[];
  fees: FeeLine[];
  claims: ClaimLine[];
  oeaFiles: string[];
  oeaDates: string[];
  fedexFiles: string[];
  fedexDates: string[];
  feeFiles: string[];
  feeDates: string[];
  claimFiles: string[];
  claimDates: string[];
};

let sourceCache: ProfitSources | null = null;

function readProfitSources(): ProfitSources {
  const oea: OeaLine[] = [];
  const oeaFiles: string[] = [];
  const oeaDates: string[] = [];
  for (const file of listOeaFiles()) {
    oeaFiles.push(path.basename(file));
    parseOea(readCsv(file)).lines.forEach((line) => {
      oea.push(line);
      const day = parseDay(line.activityDate);
      if (day) oeaDates.push(day);
    });
  }

  const fedex: FedexLine[] = [];
  const fedexFiles: string[] = [];
  const fedexDates: string[] = [];
  for (const file of listFedexFiles()) {
    fedexFiles.push(path.basename(file));
    parseFedexRows(readCsv(file)).forEach((line) => {
      fedex.push(line);
      if (line.date) fedexDates.push(line.date);
    });
  }

  const fees: FeeLine[] = [];
  const feeFiles: string[] = [];
  const feeDates: string[] = [];
  for (const file of listNancyFiles()) {
    feeFiles.push(path.basename(file));
    parseNancySheets(readXlsxSheets(file), nancyFilenameEnd(path.basename(file))).forEach((line) => {
      fees.push(line);
      if (line.date) feeDates.push(line.date);
    });
  }

  const claims: ClaimLine[] = [];
  const claimFiles: string[] = [];
  const claimDates: string[] = [];
  const claimsPath = claimsFile();
  if (claimsPath) {
    claimFiles.push(path.basename(claimsPath));
    parseClaimRows(readCsv(claimsPath)).forEach((line) => {
      claims.push(line);
      if (line.activityDate || line.date) claimDates.push(line.activityDate || line.date || "");
    });
  }

  return {
    oea,
    fedex,
    fees,
    claims,
    oeaFiles,
    oeaDates,
    fedexFiles,
    fedexDates,
    feeFiles,
    feeDates,
    claimFiles,
    claimDates,
  };
}

export function loadProfitSources(force = false): ProfitSources {
  if (!force && sourceCache) return sourceCache;
  sourceCache = readProfitSources();
  return sourceCache;
}

export function buildProfitHistory(): ProfitHistory {
  const src = loadProfitSources(true);
  const days = profitByDay(src.oea, src.fedex, src.fees, src.claims);
  return {
    schema: HISTORY_SCHEMA,
    builtAt: new Date().toISOString(),
    days,
    totals: sumDays(days),
    coverage: {
      oea: spanOf(src.oeaDates, src.oeaFiles, src.oea.length),
      fedex: spanOf(src.fedexDates, src.fedexFiles, src.fedex.length),
      fees: spanOf(src.feeDates, src.feeFiles, src.fees.length),
      claims: spanOf(src.claimDates, src.claimFiles, src.claims.filter((line) => line.isPaid && line.paid).length),
    },
  };
}

export function readHistoryCache(): ProfitHistory | null {
  if (!fs.existsSync(HISTORY_CACHE)) return null;
  try {
    return JSON.parse(fs.readFileSync(HISTORY_CACHE, "utf8")) as ProfitHistory;
  } catch {
    return null;
  }
}

export function writeHistoryCache(history: ProfitHistory): void {
  fs.writeFileSync(HISTORY_CACHE, JSON.stringify(history));
}

export function loadProfitHistory(rebuild = false): ProfitHistory {
  if (!rebuild) {
    const cached = readHistoryCache();
    if (cached?.days?.length && cached.schema === HISTORY_SCHEMA) return cached;
  }
  const history = buildProfitHistory();
  writeHistoryCache(history);
  return history;
}
