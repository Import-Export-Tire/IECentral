import { compactId } from "../Foundation/money";

/** OEA books Tire Hub / ship-to-home / NGT dropship under these program item ids. */
export const HUB_ITEM_IDS = new Set(["TH", "STH", "NGT"]);

const BRAND_ALIASES: Record<string, string[]> = {
  BR: ["BR", "BS", "BRIDG", "BST"],
  FS: ["FS", "FIR", "FIRE", "FI"],
  VT: ["VT", "VTG"],
  YO: ["YO", "YOK"],
  PR: ["PR", "PIR", "PIRE"],
  MI: ["MI", "MIC", "MICH"],
  CO: ["CO", "CON", "CONT"],
  GO: ["GO", "GT", "GOODY"],
  DU: ["DU", "DUN", "DUNL"],
  KN: ["KN", "KUM", "KUMH"],
  NX: ["NX", "NEX", "NEXEN"],
  AT: ["AT", "ATT", "ATLA"],
  LX: ["LX", "LXN", "LEX"],
};

export type TireName = {
  itemId: string;
  description: string;
};

export type CatalogEntry = TireName & {
  mfgId?: string;
  mfgItem?: string;
};

export type TireCatalog = {
  byKey: Map<string, TireName>;
  byMfg: Map<string, TireName[]>;
};

export function isHubItem(itemId: string): boolean {
  return HUB_ITEM_IDS.has(compactId(itemId));
}

export function emptyCatalog(): TireCatalog {
  return { byKey: new Map(), byMfg: new Map() };
}

export function catalogKey(value: string): string {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** FedEx customer reference minus qty / program suffix: "BR 007157 (1)" → "BR 007157". */
export function skuCore(sku: string): string {
  return String(sku || "")
    .replace(/\(\d+\)/g, " ")
    .replace(/_(?:T|N)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseSkuParts(sku: string): { brand: string; code: string; core: string } {
  const core = skuCore(sku);
  const match = core.match(/^([A-Za-z]{1,6})\s*([0-9A-Z]+)$/i);
  if (match) {
    return { brand: match[1].toUpperCase(), code: match[2].toUpperCase(), core };
  }
  return { brand: "", code: catalogKey(core), core };
}

function betterName(current: TireName, next: TireName): TireName {
  const currentSize = /\d\/\d/.test(current.description);
  const nextSize = /\d\/\d/.test(next.description);
  if (nextSize && !currentSize) return { itemId: current.itemId || next.itemId, description: next.description };
  if (!current.description && next.description) return { ...current, description: next.description };
  return current;
}

function remember(catalog: TireCatalog, key: string, name: TireName) {
  if (!key) return;
  const existing = catalog.byKey.get(key);
  if (!existing) {
    catalog.byKey.set(key, name);
    return;
  }
  if (catalogKey(existing.itemId) === catalogKey(name.itemId)) {
    catalog.byKey.set(key, betterName(existing, name));
  }
}

export function addCatalogEntry(catalog: TireCatalog, entry: CatalogEntry): void {
  const itemId = (entry.itemId || "").trim();
  if (!itemId || isHubItem(itemId)) return;
  const name: TireName = { itemId, description: (entry.description || "").trim() };
  const itemKey = catalogKey(itemId);
  const mfgKey = catalogKey(entry.mfgItem || "");
  const mfgIdKey = catalogKey(entry.mfgId || "");
  remember(catalog, itemKey, name);
  if (mfgIdKey && mfgKey) remember(catalog, mfgIdKey + mfgKey, name);
  if (mfgKey) {
    const list = catalog.byMfg.get(mfgKey) || [];
    const index = list.findIndex((row) => catalogKey(row.itemId) === itemKey);
    if (index < 0) list.push(name);
    else list[index] = betterName(list[index], name);
    catalog.byMfg.set(mfgKey, list);
    if (list.length === 1) remember(catalog, mfgKey, list[0]);
    else catalog.byKey.delete(mfgKey);
  }
}

function aliasesFor(brand: string): string[] {
  const extra = BRAND_ALIASES[brand] || [];
  return [brand, ...extra].filter(Boolean);
}

function brandMatches(brand: string, name: TireName, mfgId = ""): boolean {
  if (!brand) return false;
  const hay = [catalogKey(name.itemId), catalogKey(mfgId)];
  return aliasesFor(brand).some((alias) => hay.some((key) => key.startsWith(alias)));
}

function lookupKeys(parts: { brand: string; code: string; core: string }): string[] {
  const keys = [
    catalogKey(parts.core),
    catalogKey(parts.brand + parts.code),
    catalogKey(parts.code),
  ];
  aliasesFor(parts.brand).forEach((alias) => keys.push(catalogKey(alias + parts.code)));
  return [...new Set(keys.filter(Boolean))];
}

/** Map a Tire Hub / STH / NGT line to the real tire when the FedEx label names one. */
export function resolveHubTire(itemId: string, description: string, sku: string, catalog: TireCatalog): TireName {
  if (!isHubItem(itemId)) return { itemId, description };
  if (!skuCore(sku)) return { itemId, description };
  const parts = parseSkuParts(sku);
  for (const key of lookupKeys(parts)) {
    const hit = catalog.byKey.get(key);
    if (hit) return { itemId: hit.itemId, description: hit.description || parts.core };
  }
  const mfgHits = catalog.byMfg.get(catalogKey(parts.code)) || [];
  if (mfgHits.length === 1) {
    return { itemId: mfgHits[0].itemId, description: mfgHits[0].description || parts.core };
  }
  if (parts.brand && mfgHits.length > 1) {
    const branded = mfgHits.filter((row) => brandMatches(parts.brand, row));
    if (branded.length === 1) {
      return { itemId: branded[0].itemId, description: branded[0].description || parts.core };
    }
  }
  const fallbackId = catalogKey(parts.core) || compactId(parts.core) || itemId;
  return { itemId: fallbackId, description: parts.core || description };
}

export function orderSkuKey(orderId: string): string {
  return compactId(orderId)
    .replace(/_\d+$/, "")
    .replace(/[^A-Z0-9]/g, "");
}

export function applyHubTireNames(
  lines: Array<{ itemId: string; description: string; orderId: string }>,
  skuByOrder: Map<string, string>,
  catalog: TireCatalog
): void {
  lines.forEach((line) => {
    if (!isHubItem(line.itemId)) return;
    const sku = skuByOrder.get(orderSkuKey(line.orderId)) || "";
    const resolved = resolveHubTire(line.itemId, line.description, sku, catalog);
    line.itemId = resolved.itemId;
    line.description = resolved.description;
  });
}

export function catalogFromNames(entries: CatalogEntry[]): TireCatalog {
  const catalog = emptyCatalog();
  entries.forEach((entry) => addCatalogEntry(catalog, entry));
  return catalog;
}
