/**
 * Rewrite month line shards so Tire Hub / STH / NGT rows list the actual tire.
 * Off the request path. Does not parse OEA sales into P&L and does not change money.
 */
import fs from "fs";
import path from "path";
import { DOCS_DIR, isOeaArchive } from "../lib/tire-profit/Services/archives";
import { csvRows } from "../lib/tire-profit/Foundation/csv";
import { parseFedexRows } from "../lib/tire-profit/Models/fedex";
import {
  addCatalogEntry,
  applyHubTireNames,
  emptyCatalog,
  isHubItem,
  orderSkuKey,
  type TireCatalog,
} from "../lib/tire-profit/Models/hubTires";
import { LINES_DIR, LINES_SCHEMA, writeMonthFile } from "../lib/tire-profit/Services/lineCache";
import type { TireLine } from "../lib/tire-profit/Models/lines";
import { pick } from "../lib/tire-profit/Foundation/parse";

function oeaFiles(): string[] {
  if (!fs.existsSync(DOCS_DIR)) return [];
  return fs
    .readdirSync(DOCS_DIR)
    .filter(isOeaArchive)
    .filter((name) => name.toLowerCase() !== "oea07v-2017-2021.csv")
    .map((name) => path.join(DOCS_DIR, name))
    .filter((file) => fs.statSync(file).size > 0)
    .sort();
}

function fedexFiles(): string[] {
  return ["fedex-detailed-2025.csv", "fedex-detailed-2026.csv"]
    .map((name) => path.join(DOCS_DIR, name))
    .filter((file) => fs.existsSync(file) && fs.statSync(file).size > 0);
}

function buildCatalog(): TireCatalog {
  const catalog = emptyCatalog();
  for (const file of oeaFiles()) {
    csvRows(fs.readFileSync(file, "utf8")).forEach((row) => {
      addCatalogEntry(catalog, {
        itemId: pick(row, ["Item Id", "ItemId", "Item"]),
        description: pick(row, ["Item Descrip", "Item Description", "Description"]),
        mfgId: pick(row, ["MFG Id", "Mfg Id"]),
        mfgItem: pick(row, ["MFG's Item Id", "Mfg Item Id", "MFG Item Id"]),
      });
    });
  }
  return catalog;
}

function buildOrderSkus(): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const file of fedexFiles()) {
    parseFedexRows(csvRows(fs.readFileSync(file, "utf8"))).forEach((line) => {
      if (!line.sku) return;
      const refs = line.orderIds?.length ? line.orderIds : [line.orderId];
      refs.forEach((ref) => {
        const key = orderSkuKey(ref);
        if (!key) return;
        const bySku = counts.get(key) || new Map<string, number>();
        bySku.set(line.sku, (bySku.get(line.sku) || 0) + 1);
        counts.set(key, bySku);
      });
    });
  }
  const chosen = new Map<string, string>();
  counts.forEach((bySku, key) => {
    let best = "";
    let n = 0;
    bySku.forEach((count, sku) => {
      if (count > n) {
        best = sku;
        n = count;
      }
    });
    if (best) chosen.set(key, best);
  });
  return chosen;
}

type MonthFile = { schema: number; month: string; lines: TireLine[] };

function rewriteMonths(catalog: TireCatalog, skuByOrder: Map<string, string>) {
  if (!fs.existsSync(LINES_DIR)) {
    console.log(JSON.stringify({ error: "No month line cache" }));
    return;
  }
  const files = fs.readdirSync(LINES_DIR).filter((name) => name.endsWith(".json"));
  let hub = 0;
  let named = 0;
  let months = 0;
  files.forEach((name) => {
    const file = path.join(LINES_DIR, name);
    let parsed: MonthFile;
    try {
      parsed = JSON.parse(fs.readFileSync(file, "utf8")) as MonthFile;
    } catch {
      return;
    }
    if (parsed.schema !== LINES_SCHEMA || !Array.isArray(parsed.lines)) return;
    const before = parsed.lines.filter((line) => isHubItem(line.itemId)).length;
    if (!before) return;
    applyHubTireNames(parsed.lines, skuByOrder, catalog);
    const after = parsed.lines.filter((line) => isHubItem(line.itemId)).length;
    writeMonthFile(parsed.month || name.replace(/\.json$/, ""), parsed.lines);
    hub += before;
    named += before - after;
    months += 1;
  });
  console.log(JSON.stringify({ months, hubLines: hub, named, leftover: hub - named, dir: LINES_DIR }, null, 2));
}

const catalog = buildCatalog();
const skuByOrder = buildOrderSkus();
rewriteMonths(catalog, skuByOrder);
