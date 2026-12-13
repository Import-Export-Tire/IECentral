import { kindSlug, type VaultCatalogItem } from "./catalog";

const STORAGE_KEY = "iecentral-vault-section-extras";
const MAX_EXTRAS = 12;

export type ExtraCatalogItem = Pick<VaultCatalogItem, "kind" | "label" | "url"> & {
  placement: "card" | "site";
  sites?: string[];
};

export function readSectionExtras(): Record<string, ExtraCatalogItem[]> {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}") as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, ExtraCatalogItem[]> = {};
    for (const [key, rows] of Object.entries(parsed)) {
      if (!Array.isArray(rows)) continue;
      out[key] = rows.filter(isExtraItem);
    }
    return out;
  } catch {
    return {};
  }
}

export function writeSectionExtras(extras: Record<string, ExtraCatalogItem[]>) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(extras));
}

export function nextExtraItem(existing: Iterable<string>, extras: ExtraCatalogItem[]): ExtraCatalogItem {
  const n = extras.filter((item) => item.placement === "card").length + 1;
  const label = n === 1 ? "New login" : `New login ${n}`;
  return {
    kind: kindSlug(label, existing),
    label,
    placement: "card",
  };
}

export function extrasForSite(extras: ExtraCatalogItem[], site: string): ExtraCatalogItem[] {
  return extras.filter((item) => item.placement === "site" && item.sites?.includes(site));
}

export function nextSiteExtraItem(
  existing: Iterable<string>,
  extrasAtSite: ExtraCatalogItem[],
  site: string,
): ExtraCatalogItem {
  const n = extrasAtSite.length + 1;
  const label = n === 1 ? "New login" : `New login ${n}`;
  return {
    kind: kindSlug(label, existing),
    label,
    placement: "site",
    sites: [site],
  };
}

export function canAddExtra(extras: ExtraCatalogItem[]): boolean {
  return extras.filter((item) => item.placement !== "site").length < MAX_EXTRAS;
}

export function canAddSiteExtra(extras: ExtraCatalogItem[], site: string): boolean {
  return extrasForSite(extras, site).length < MAX_EXTRAS;
}

/** Drop extra slots that were never saved, unless that composer is still open. */
export function pruneEmptyExtras(
  extras: Record<string, ExtraCatalogItem[]>,
  keepKind: (kind: string) => boolean,
): Record<string, ExtraCatalogItem[]> {
  let changed = false;
  const next: Record<string, ExtraCatalogItem[]> = {};
  for (const [key, rows] of Object.entries(extras)) {
    const kept = rows.filter((item) => keepKind(item.kind));
    if (kept.length !== rows.length) changed = true;
    next[key] = kept;
  }
  return changed ? next : extras;
}

function isExtraItem(row: unknown): row is ExtraCatalogItem {
  if (!row || typeof row !== "object") return false;
  const item = row as ExtraCatalogItem;
  if (typeof item.kind !== "string" || typeof item.label !== "string") return false;
  if (item.placement === "card") return true;
  return item.placement === "site" && Array.isArray(item.sites) && item.sites.length > 0;
}
