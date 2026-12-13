/**
 * Sites, types, IDs, captions, and search. No React, no Convex.
 */

// MARK: - Types

export type AssetStatus =
  | "ordered"
  | "received"
  | "inventory"
  | "deployed"
  | "repair"
  | "spare"
  | "retired"
  | "disposed"
  | "lost"
  | "unknown";

export type Asset = {
  assetId: string;
  assetType: string;
  status: AssetStatus | string;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  description?: string;
  notes?: string;
  locationId: string;
  assignedTo?: { displayName: string };
  assignedPersonName?: string | null;
  assignedToDisplayName?: string;
};

export type Site = {
  id: string;
  code: string;
  name: string;
};

export type AssetTypeDef = {
  id: string;
  name: string;
  code: string;
  category: "it" | "operations";
};

export type StatusDef = {
  id: AssetStatus;
  name: string;
};

export type EventTypeDef = {
  id: string;
  name: string;
};

export type CatalogKind = {
  catalogId: string;
  assetType: string;
  manufacturer?: string;
  model?: string;
  description?: string;
  kind?: string | null;
  countTotal: number;
  hereBySite: Record<string, number>;
};

export type InventoryEvent = {
  eventId: string;
  eventType: string;
  occurredAt: number;
  notes?: string;
};

export type AssetEditForm = {
  status: string;
  locationId: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  description: string;
  notes: string;
};

export type CatalogGroup<T> = { typeId: string; label: string; items: T[] };

// MARK: - Constants

export const SCHEMA_VERSION = "1.0.0";
export const ASSET_ID_PATTERN = /^[A-Z]{2,8}-[A-Z]{2,4}-[0-9]{6}$/;
export const EVENT_SEQUENCE_CODE = "EVT";
export const CATALOG_SEQUENCE_CODE = "CAT";

// MARK: - Sites

export const SITES: Site[] = [
  { id: "loc-hq", code: "HQ", name: "HQ" },
  { id: "loc-w08", code: "W08", name: "Latrobe" },
  { id: "loc-w07", code: "W07", name: "Uniontown" },
  { id: "loc-w09", code: "W09", name: "Chestnut" },
  { id: "loc-r10", code: "R10", name: "Everson" },
  { id: "loc-r20", code: "R20", name: "Esseys" },
  { id: "loc-r25", code: "R25", name: "Export (Export)" },
  { id: "loc-r30", code: "R30", name: "Export (Jeanette)" },
  { id: "loc-r35", code: "R35", name: "Kings" },
];

const SITE_BY_ID = new Map(SITES.map((site) => [site.id, site]));

export function canonicalLocationId(locationId: string): string {
  const raw = locationId.trim();
  if (/^hq$/i.test(raw) || raw.toLowerCase() === "loc-hq") return "loc-hq";
  return raw;
}

export function siteOf(locationId: string): Site | undefined {
  return SITE_BY_ID.get(canonicalLocationId(locationId));
}

export function isInScopeSite(locationId: string): boolean {
  return SITE_BY_ID.has(canonicalLocationId(locationId));
}

export function isSiteId(value: string): boolean {
  return SITE_BY_ID.has(value);
}

export function siteLabel(locationId: string): string {
  const site = siteOf(locationId);
  if (!site) return locationId;
  return site.code === site.name ? site.code : `${site.code} · ${site.name}`;
}

export function belongsAtHq(asset: {
  locationId: string;
  description?: string | null;
}): boolean {
  if (canonicalLocationId(asset.locationId) === "loc-hq") return true;
  return /^HQ\b/i.test((asset.description ?? "").trim());
}

// MARK: - Equipment types

export const ASSET_TYPES: AssetTypeDef[] = [
  { id: "computer", name: "Computer", code: "PC", category: "it" },
  { id: "laptop", name: "Laptop", code: "LPT", category: "it" },
  { id: "server", name: "Server", code: "SRV", category: "it" },
  { id: "printer", name: "Printer", code: "PRN", category: "it" },
  { id: "monitor", name: "Monitor", code: "MON", category: "it" },
  { id: "network-device", name: "Network device", code: "NET", category: "it" },
  { id: "barcode-scanner", name: "Barcode scanner", code: "SCN", category: "it" },
  { id: "mobile-device", name: "Mobile device", code: "MOB", category: "it" },
  { id: "peripheral", name: "IT peripheral", code: "PER", category: "it" },
  { id: "material-handling", name: "Material handling", code: "MHE", category: "operations" },
  { id: "vehicle", name: "Vehicle", code: "VEH", category: "operations" },
  { id: "shop-equipment", name: "Shop equipment", code: "SHP", category: "operations" },
  { id: "facility-equipment", name: "Facility equipment", code: "FAC", category: "operations" },
  { id: "tool", name: "Tool", code: "TOL", category: "operations" },
  { id: "furniture-fixture", name: "Furniture or fixture", code: "FUR", category: "operations" },
  { id: "safety-equipment", name: "Safety equipment", code: "SAF", category: "operations" },
  { id: "other", name: "Other", code: "OTH", category: "operations" },
];

const TYPE_BY_ID = new Map(ASSET_TYPES.map((item) => [item.id, item]));

export function assetTypeOf(assetType: string): AssetTypeDef | undefined {
  return TYPE_BY_ID.get(assetType);
}

export function assetTypeLabel(assetType: string): string {
  return assetTypeOf(assetType)?.name ?? assetType;
}

export function isKnownAssetType(assetType: string): boolean {
  return TYPE_BY_ID.has(assetType);
}

export function typeCodeFor(assetType: string): string {
  const found = assetTypeOf(assetType);
  if (!found) throw new Error(`Unknown asset type: ${assetType}`);
  return found.code;
}

// MARK: - Status

export const STATUSES: StatusDef[] = [
  { id: "ordered", name: "Ordered" },
  { id: "received", name: "Received" },
  { id: "inventory", name: "Inventory" },
  { id: "deployed", name: "Deployed" },
  { id: "repair", name: "Maintenance" },
  { id: "spare", name: "Spare" },
  { id: "retired", name: "Retired" },
  { id: "disposed", name: "Disposed" },
  { id: "lost", name: "Lost" },
  { id: "unknown", name: "Unknown" },
];

const STATUS_BY_ID = new Map(STATUSES.map((item) => [item.id, item]));
const HIDDEN_EDIT_STATUSES = new Set(["inventory", "spare"]);

export function statusOf(status: string): StatusDef | undefined {
  return STATUS_BY_ID.get(status as AssetStatus);
}

export function statusLabel(status: string): string {
  return statusOf(status)?.name ?? status;
}

export function isKnownStatus(status: string): boolean {
  return STATUS_BY_ID.has(status as AssetStatus);
}

export function statusChoices(current?: string): StatusDef[] {
  return STATUSES.filter((status) => !HIDDEN_EDIT_STATUSES.has(status.id) || status.id === current);
}

// MARK: - Events

export const EVENT_TYPES: EventTypeDef[] = [
  { id: "created", name: "Created" },
  { id: "scanned", name: "Scanned" },
  { id: "moved", name: "Moved" },
  { id: "status-changed", name: "Status changed" },
  { id: "checked-out", name: "Checked out" },
  { id: "checked-in", name: "Checked in" },
  { id: "audited", name: "Audited" },
  { id: "note", name: "Note" },
];

const EVENT_BY_ID = new Map(EVENT_TYPES.map((item) => [item.id, item]));

export function eventTypeLabel(eventType: string): string {
  return EVENT_BY_ID.get(eventType)?.name ?? eventType;
}

// MARK: - Identity (IET-PC-000042)

export function isValidAssetId(assetId: string): boolean {
  return ASSET_ID_PATTERN.test(assetId);
}

export function formatAssetId(code: string, sequence: number): string {
  if (!/^[A-Z]{2,4}$/.test(code)) {
    throw new Error(`Invalid type code: ${code}`);
  }
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error(`Invalid sequence: ${sequence}`);
  }
  return `IET-${code}-${String(sequence).padStart(6, "0")}`;
}

export function formatCatalogId(sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error(`Invalid sequence: ${sequence}`);
  }
  return `cat-${String(sequence).padStart(6, "0")}`;
}

export function idPrefixForCode(code: string): string {
  if (code === CATALOG_SEQUENCE_CODE) return "cat-";
  if (code === EVENT_SEQUENCE_CODE) return "IET-EVT-";
  return `IET-${code}-`;
}

export function maxSequenceForCode(ids: string[], code: string): number {
  return maxNumericTail(ids, idPrefixForCode(code));
}

export function maxNumericTail(ids: string[], prefix: string): number {
  let highest = 0;
  for (const id of ids) {
    if (!id.startsWith(prefix)) continue;
    const tail = id.slice(prefix.length);
    if (/^\d+$/.test(tail)) highest = Math.max(highest, Number(tail));
  }
  return highest;
}

/** Next unused sequence: never below stored next_value, never an existing ID. */
export function nextSequence(storedNext: number | undefined, existingIds: string[], code: string): number {
  const floor = maxSequenceForCode(existingIds, code);
  return Math.max(storedNext ?? 1, floor + 1);
}

export function trimToUndefined(value: string | undefined | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function normalizeSerial(serial: string | undefined | null): string | undefined {
  return trimToUndefined(serial);
}

// MARK: - Catalog copy

export function modelName(item: { model?: string | null }): string {
  return (item.model ?? "").trim() || "—";
}

export function equipmentName(item: { manufacturer?: string | null; model?: string | null }): string {
  const name = [item.manufacturer, item.model].filter(Boolean).join(" ").trim();
  return name || "Equipment";
}

export function catalogCaption(item: {
  manufacturer?: string | null;
  model?: string | null;
  assetType?: string | null;
  kind?: string | null;
}): string {
  const name = equipmentName(item);
  const suffix = item.kind || (item.assetType ? assetTypeLabel(item.assetType) : "");
  if (name !== "Equipment" && suffix) return `${name} · ${suffix}`;
  return name !== "Equipment" ? name : suffix || "Known equipment";
}

export function modelKey(item: {
  assetType?: string | null;
  kind?: string | null;
  manufacturer?: string | null;
  model?: string | null;
}): string {
  return [
    item.assetType ?? "",
    item.kind ?? "",
    (item.manufacturer ?? "").trim().toLowerCase(),
    (item.model ?? "").trim().toLowerCase(),
  ].join("|");
}

export function groupCatalog<T extends { assetType: string }>(items: T[]): CatalogGroup<T>[] {
  const buckets = new Map<string, T[]>();
  for (const item of items) {
    const list = buckets.get(item.assetType) ?? [];
    list.push(item);
    buckets.set(item.assetType, list);
  }
  return ASSET_TYPES
    .filter((type) => buckets.has(type.id))
    .map((type) => ({ typeId: type.id, label: type.name, items: buckets.get(type.id)! }));
}

export function formFromAsset(asset: Asset): AssetEditForm {
  return {
    status: asset.status,
    locationId: asset.locationId,
    manufacturer: asset.manufacturer ?? "",
    model: asset.model ?? "",
    serialNumber: asset.serialNumber ?? "",
    description: asset.description ?? "",
    notes: asset.notes ?? "",
  };
}

export function assignedName(asset: {
  assignedPersonName?: string | null;
  assignedToDisplayName?: string;
  assignedTo?: { displayName: string };
}): string {
  return asset.assignedPersonName || asset.assignedTo?.displayName || asset.assignedToDisplayName || "";
}

// MARK: - Filtering

export function filterAssets<T extends Asset>(assets: T[], siteId: string | "all", query: string): T[] {
  const needle = query.trim().toLowerCase();
  const wanted = siteId === "all" ? "all" : canonicalLocationId(siteId);
  return assets.filter((asset) => {
    if (wanted !== "all" && canonicalLocationId(asset.locationId) !== wanted) return false;
    if (!needle) return true;
    const hay = [
      asset.assetId,
      asset.assetType,
      assetTypeLabel(asset.assetType),
      asset.manufacturer,
      asset.model,
      asset.serialNumber,
      asset.description,
      asset.assignedTo?.displayName,
      asset.assignedPersonName,
      siteLabel(asset.locationId),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(needle);
  });
}
