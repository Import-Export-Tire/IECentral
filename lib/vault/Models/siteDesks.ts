/** Asset Inventory `SITES[].id` → Vault site code. HQ is not in that list. */
export const INVENTORY_LOCATION_TO_SITE: Record<string, string> = {
  "loc-w07": "W07",
  "loc-w08": "W08",
  "loc-w09": "W09",
  "loc-r10": "R10",
  "loc-r20": "R20",
  "loc-r25": "R25",
  "loc-r30": "R30",
  "loc-r35": "R35",
};

/**
 * Windows PCs that need a login at each store. Inventory is often still
 * filling in, so these stay in the 4–5 range a warehouse or retail counter
 * actually has.
 */
export const SITE_DESK_COUNTS: Record<string, number> = {
  HQ: 5,
  W07: 4,
  W08: 5,
  W09: 4,
  R10: 5,
  R20: 4,
  R25: 4,
  R30: 4,
  R35: 4,
};

export const MIN_SITE_DESKS = 1;
export const MAX_SITE_DESKS = 12;

const GONE = new Set(["retired", "disposed", "lost"]);
const WORKSTATIONS = new Set(["computer", "laptop"]);
const STORAGE_KEY = "iecentral-vault-site-desks";

export type InventoryAssetBit = {
  assetType?: string;
  status?: string;
  locationId?: string;
};

export function computerKind(index: number): string {
  return index <= 1 ? "computer" : `computer-${index}`;
}

export function computerIndex(kind?: string): number | null {
  if (!kind) return null;
  if (kind === "computer") return 1;
  const match = /^computer-(\d+)$/.exec(kind);
  if (!match) return null;
  const index = Number(match[1]);
  return index >= 2 ? index : null;
}

export function isDeskKind(kind?: string): boolean {
  return computerIndex(kind) !== null;
}

export function isComputerLoginKind(kind?: string): boolean {
  return isDeskKind(kind) || kind === "computer-it";
}

export function catalogKind(kind: string): string {
  return isDeskKind(kind) ? "computer" : kind;
}

export function inventoryLocationToSite(locationId: string): string | undefined {
  const mapped = INVENTORY_LOCATION_TO_SITE[locationId];
  if (mapped) return mapped;
  const match = /^loc-([a-z0-9]+)$/i.exec(locationId.trim());
  if (!match) return undefined;
  const code = match[1].toUpperCase();
  return code in SITE_DESK_COUNTS ? code : undefined;
}

export function deskCountsFromAssets(assets: InventoryAssetBit[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const asset of assets) {
    if (!WORKSTATIONS.has(asset.assetType || "")) continue;
    if (GONE.has((asset.status || "").toLowerCase())) continue;
    const site = inventoryLocationToSite(asset.locationId || "");
    if (!site) continue;
    counts[site] = (counts[site] ?? 0) + 1;
  }
  return counts;
}

export function maxFilledDesk(logins: { kind?: string; site?: string }[], siteCode: string): number {
  let max = 0;
  for (const login of logins) {
    if (login.site !== siteCode) continue;
    const index = computerIndex(login.kind);
    if (index) max = Math.max(max, index);
  }
  return max;
}

export function deskCountForSite(
  siteCode: string,
  opts?: { override?: number; inventory?: number; filled?: number },
): number {
  const base = Math.max(SITE_DESK_COUNTS[siteCode] ?? 4, opts?.inventory ?? 0);
  const wanted = opts?.override ?? base;
  return Math.min(MAX_SITE_DESKS, Math.max(MIN_SITE_DESKS, wanted, opts?.filled ?? 0));
}

export function canRemoveDesk(count: number, filled: number): boolean {
  return count > Math.max(MIN_SITE_DESKS, filled);
}

export function canAddDesk(count: number): boolean {
  return count < MAX_SITE_DESKS;
}

export function deskSlotTitle(site: { code: string; label: string }, index: number): { title: string; label: string } {
  const label = `Computer ${index}`;
  const title = site.label === site.code ? `${site.code} · ${label}` : `${site.code} ${site.label} · ${label}`;
  return { title, label };
}

export function readDeskOverrides(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}") as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [code, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isInteger(value)) out[code] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeDeskOverrides(counts: Record<string, number>) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(counts));
}

/** Local extra computers that Convex does not have yet. */
export function deskOverridesToPush(
  local: Record<string, number>,
  remote: Record<string, number>,
): { site: string; count: number }[] {
  const out: { site: string; count: number }[] = [];
  for (const [site, localCount] of Object.entries(local)) {
    if (!(site in SITE_DESK_COUNTS)) continue;
    const remoteCount = remote[site] ?? SITE_DESK_COUNTS[site] ?? 4;
    if (localCount > remoteCount) out.push({ site, count: localCount });
  }
  return out;
}

export function sanitizeDeskCounts(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [site, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!(site in SITE_DESK_COUNTS)) continue;
    if (typeof value !== "number" || !Number.isInteger(value)) continue;
    out[site] = deskCountForSite(site, { override: value });
  }
  return out;
}
