/**
 * Live register. Own tables only — not the `equipment` table (computers / scanner checkout).
 */
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { tierOf } from "./authGuards";
import {
  CATALOG_SEQUENCE_CODE,
  EVENT_SEQUENCE_CODE,
  SCHEMA_VERSION,
  belongsAtHq,
  canonicalLocationId,
  formatAssetId,
  formatCatalogId,
  idPrefixForCode,
  isInScopeSite,
  isKnownAssetType,
  isKnownStatus,
  maxNumericTail,
  modelKey,
  normalizeSerial,
  trimToUndefined,
  typeCodeFor,
} from "../lib/asset-inventory/Models/Register";

type Ctx = QueryCtx | MutationCtx;

// MARK: - Auth

async function loadActiveUser(ctx: Ctx, requestingUserId: Id<"users">) {
  const user = await ctx.db.get(requestingUserId);
  if (!user) throw new Error("Unauthorized: requesting user not found");
  if (user.isActive === false) throw new Error("Unauthorized: account is inactive");
  return user;
}

function permissionGranted(
  user: { role: string; permissionOverrides?: Record<string, boolean> },
  key: string,
  roleDefault: boolean,
): boolean {
  const overrides = user.permissionOverrides ?? {};
  if (key in overrides) return overrides[key] === true;
  return roleDefault;
}

async function requireView(ctx: Ctx, requestingUserId: Id<"users">) {
  const user = await loadActiveUser(ctx, requestingUserId);
  const allowed = permissionGranted(user, "menu.equipment", tierOf(user.role) >= 2);
  if (!allowed) throw new Error("Unauthorized: Asset Inventory access is not granted");
  return user;
}

async function requireWrite(
  ctx: Ctx,
  requestingUserId: Id<"users">,
  key: "equipment.create" | "equipment.edit",
) {
  const user = await requireView(ctx, requestingUserId);
  const tier = tierOf(user.role);
  const roleDefault = tier >= 4 || user.role === "warehouse_manager";
  if (!permissionGranted(user, key, roleDefault)) {
    throw new Error(`Unauthorized: ${key} is not granted`);
  }
  return user;
}

async function personName(ctx: Ctx, personnelId: Id<"personnel"> | undefined) {
  if (!personnelId) return null;
  const person = await ctx.db.get(personnelId);
  return person ? `${person.firstName} ${person.lastName}` : null;
}

function displayNameOf(asset: Doc<"inventoryAssets">, assignedPersonName: string | null) {
  return assignedPersonName ?? asset.assignedToDisplayName ?? null;
}

async function enrichAsset(ctx: Ctx, asset: Doc<"inventoryAssets">) {
  const assignedPersonName = await personName(ctx, asset.assignedToPersonnelId);
  return {
    ...asset,
    locationId: canonicalLocationId(asset.locationId),
    assignedPersonName,
    assignedTo: displayNameOf(asset, assignedPersonName)
      ? { displayName: displayNameOf(asset, assignedPersonName)! }
      : undefined,
  };
}

// MARK: - Identity

async function existingIdsForCode(ctx: MutationCtx, code: string) {
  if (code === EVENT_SEQUENCE_CODE) {
    const rows = await ctx.db.query("inventoryAssetEvents").collect();
    return rows.map((row) => row.eventId);
  }
  if (code === CATALOG_SEQUENCE_CODE) {
    const rows = await ctx.db.query("inventoryCatalog").collect();
    return rows.map((row) => row.catalogId);
  }
  const rows = await ctx.db.query("inventoryAssets").collect();
  return rows.map((row) => row.assetId);
}

async function allocateId(ctx: MutationCtx, code: string) {
  const seq = await ctx.db
    .query("inventorySequences")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
  const ids = await existingIdsForCode(ctx, code);
  const prefix = idPrefixForCode(code);
  const floor = maxNumericTail(ids, prefix);
  const value = Math.max(seq?.nextValue ?? 1, floor + 1);
  if (seq) {
    await ctx.db.patch(seq._id, { nextValue: value + 1 });
  } else {
    await ctx.db.insert("inventorySequences", { code, nextValue: value + 1 });
  }
  if (code === CATALOG_SEQUENCE_CODE) return formatCatalogId(value);
  return formatAssetId(code, value);
}

async function writeEvent(
  ctx: MutationCtx,
  args: {
    assetId: string;
    eventType: string;
    actorUserId: Id<"users">;
    locationId?: string;
    fromLocationId?: string;
    toLocationId?: string;
    fromStatus?: string;
    toStatus?: string;
    assignedToPersonnelId?: Id<"personnel">;
    notes?: string;
  },
) {
  const eventId = await allocateId(ctx, EVENT_SEQUENCE_CODE);
  await ctx.db.insert("inventoryAssetEvents", {
    schemaVersion: SCHEMA_VERSION,
    eventId,
    assetId: args.assetId,
    eventType: args.eventType,
    occurredAt: Date.now(),
    locationId: args.locationId,
    fromLocationId: args.fromLocationId,
    toLocationId: args.toLocationId,
    fromStatus: args.fromStatus,
    toStatus: args.toStatus,
    actorUserId: args.actorUserId,
    assignedToPersonnelId: args.assignedToPersonnelId,
    notes: args.notes,
  });
}

async function findDuplicateSerial(
  ctx: Ctx,
  serial: string,
  exceptAssetId?: string,
) {
  const needle = serial.toLowerCase();
  const rows = await ctx.db
    .query("inventoryAssets")
    .withIndex("by_serialNumber", (q) => q.eq("serialNumber", serial))
    .collect();
  const exact = rows.find((row) => row.assetId !== exceptAssetId);
  if (exact) return exact;
  const all = await ctx.db.query("inventoryAssets").collect();
  return all.find(
    (row) =>
      row.assetId !== exceptAssetId &&
      row.serialNumber?.trim().toLowerCase() === needle,
  );
}


function toMillis(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value < 10_000_000_000 ? value * 1000 : value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
}

function displayNameFromUnknown(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as { displayName?: unknown };
  return typeof record.displayName === "string" ? trimToUndefined(record.displayName) : undefined;
}

function kindFromUnknown(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as { kind?: unknown };
  return typeof record.kind === "string" ? trimToUndefined(record.kind) : undefined;
}

function optionalObject(value: unknown) {
  return value && typeof value === "object" ? value : undefined;
}

// MARK: - Catalog

async function findCatalog(
  ctx: Ctx,
  args: { assetType: string; manufacturer?: string; model?: string; kind?: string },
) {
  const rows = await ctx.db.query("inventoryCatalog").collect();
  const want = modelKey(args);
  return rows.find((row) => modelKey(row) === want);
}

async function rememberCatalog(
  ctx: MutationCtx,
  args: {
    assetType: string;
    manufacturer?: string;
    model?: string;
    description?: string;
    kind?: string;
  },
) {
  const manufacturer = trimToUndefined(args.manufacturer);
  const model = trimToUndefined(args.model);
  if (!manufacturer && !model) return null;
  const existing = await findCatalog(ctx, {
    assetType: args.assetType,
    manufacturer,
    model,
    kind: args.kind,
  });
  if (existing) return existing.catalogId;
  const catalogId = await allocateId(ctx, CATALOG_SEQUENCE_CODE);
  await ctx.db.insert("inventoryCatalog", {
    catalogId,
    assetType: args.assetType,
    manufacturer,
    model,
    description: trimToUndefined(args.description),
    kind: trimToUndefined(args.kind),
    updatedAt: Date.now(),
  });
  return catalogId;
}

function pythonAssetFields(record: Record<string, unknown>, fallbackCreatedBy: Id<"users">) {
  const assigned = displayNameFromUnknown(record.assignedTo);
  const locationId = canonicalLocationId(String(record.locationId ?? ""));
  return {
    schemaVersion: String(record.schemaVersion ?? SCHEMA_VERSION),
    assetId: String(record.assetId ?? ""),
    assetType: String(record.assetType ?? ""),
    status: String(record.status ?? "unknown"),
    manufacturer: trimToUndefined(typeof record.manufacturer === "string" ? record.manufacturer : undefined),
    model: trimToUndefined(typeof record.model === "string" ? record.model : undefined),
    serialNumber: normalizeSerial(typeof record.serialNumber === "string" ? record.serialNumber : undefined),
    companyAssetTag: trimToUndefined(typeof record.companyAssetTag === "string" ? record.companyAssetTag : undefined),
    description: trimToUndefined(typeof record.description === "string" ? record.description : undefined),
    locationId,
    departmentId: trimToUndefined(typeof record.departmentId === "string" ? record.departmentId : undefined),
    legalEntityId: trimToUndefined(typeof record.legalEntityId === "string" ? record.legalEntityId : undefined),
    assignedToDisplayName: assigned,
    ownership: optionalObject(record.ownership),
    acquisition: optionalObject(record.acquisition),
    warranty: optionalObject(record.warranty),
    lifecycle: optionalObject(record.lifecycle),
    notes: trimToUndefined(typeof record.notes === "string" ? record.notes : undefined),
    computer: optionalObject(record.computer),
    printer: optionalObject(record.printer),
    scanner: optionalObject(record.scanner),
    networkDevice: optionalObject(record.networkDevice),
    monitor: optionalObject(record.monitor),
    mobileDevice: optionalObject(record.mobileDevice),
    materialHandling: optionalObject(record.materialHandling),
    createdBy: fallbackCreatedBy,
    createdAt: toMillis(record.createdAt),
    updatedAt: toMillis(record.updatedAt),
  };
}

// MARK: - Queries

export const list = query({
  args: {
    requestingUserId: v.id("users"),
    locationId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireView(ctx, args.requestingUserId);
    const rows = args.locationId
      ? await ctx.db
          .query("inventoryAssets")
          .withIndex("by_locationId", (q) => q.eq("locationId", args.locationId!))
          .collect()
      : await ctx.db.query("inventoryAssets").collect();
    const enriched = await Promise.all(rows.map((row) => enrichAsset(ctx, row)));
    return enriched.sort((a, b) => b.updatedAt - a.updatedAt);
  },
});

export const get = query({
  args: {
    requestingUserId: v.id("users"),
    assetId: v.string(),
  },
  handler: async (ctx, args) => {
    await requireView(ctx, args.requestingUserId);
    const asset = await ctx.db
      .query("inventoryAssets")
      .withIndex("by_assetId", (q) => q.eq("assetId", args.assetId))
      .unique();
    if (!asset) return null;
    return enrichAsset(ctx, asset);
  },
});

export const listEvents = query({
  args: {
    requestingUserId: v.id("users"),
    assetId: v.string(),
  },
  handler: async (ctx, args) => {
    await requireView(ctx, args.requestingUserId);
    const events = await ctx.db
      .query("inventoryAssetEvents")
      .withIndex("by_assetId", (q) => q.eq("assetId", args.assetId))
      .collect();
    const enriched = await Promise.all(
      events.map(async (event) => {
        const actor = event.actorUserId ? await ctx.db.get(event.actorUserId) : null;
        const assignee = await personName(ctx, event.assignedToPersonnelId);
        return {
          ...event,
          actorName: actor?.name ?? null,
          assignedPersonName: assignee,
        };
      }),
    );
    return enriched.sort((a, b) => b.occurredAt - a.occurredAt);
  },
});

// MARK: - Mutations

export const create = mutation({
  args: {
    requestingUserId: v.id("users"),
    assetType: v.string(),
    status: v.string(),
    locationId: v.string(),
    manufacturer: v.optional(v.string()),
    model: v.optional(v.string()),
    serialNumber: v.optional(v.string()),
    description: v.optional(v.string()),
    notes: v.optional(v.string()),
    assignedToPersonnelId: v.optional(v.id("personnel")),
  },
  handler: async (ctx, args) => {
    await requireWrite(ctx, args.requestingUserId, "equipment.create");
    if (!isKnownAssetType(args.assetType)) throw new Error(`Unknown asset type: ${args.assetType}`);
    if (!isKnownStatus(args.status)) throw new Error(`Unknown status: ${args.status}`);
    const locationId = canonicalLocationId(args.locationId);
    if (!isInScopeSite(locationId)) throw new Error(`Unknown or out-of-scope site: ${args.locationId}`);

    const serialNumber = normalizeSerial(args.serialNumber);
    if (serialNumber) {
      const duplicate = await findDuplicateSerial(ctx, serialNumber);
      if (duplicate) throw new Error(`Serial ${serialNumber} already exists on ${duplicate.assetId}`);
    }

    const now = Date.now();
    const assetId = await allocateId(ctx, typeCodeFor(args.assetType));
    await ctx.db.insert("inventoryAssets", {
      schemaVersion: SCHEMA_VERSION,
      assetId,
      assetType: args.assetType,
      status: args.status,
      manufacturer: trimToUndefined(args.manufacturer),
      model: trimToUndefined(args.model),
      serialNumber,
      description: trimToUndefined(args.description),
      locationId,
      assignedToPersonnelId: args.assignedToPersonnelId,
      notes: trimToUndefined(args.notes),
      createdBy: args.requestingUserId,
      createdAt: now,
      updatedAt: now,
    });

    await writeEvent(ctx, {
      assetId,
      eventType: "created",
      actorUserId: args.requestingUserId,
      locationId,
      toStatus: args.status,
      assignedToPersonnelId: args.assignedToPersonnelId,
    });

    if (args.assignedToPersonnelId) {
      await writeEvent(ctx, {
        assetId,
        eventType: "checked-out",
        actorUserId: args.requestingUserId,
        locationId,
        assignedToPersonnelId: args.assignedToPersonnelId,
      });
    }

    return { assetId };
  },
});

export const update = mutation({
  args: {
    requestingUserId: v.id("users"),
    assetId: v.string(),
    assetType: v.optional(v.string()),
    status: v.optional(v.string()),
    locationId: v.optional(v.string()),
    manufacturer: v.optional(v.string()),
    model: v.optional(v.string()),
    serialNumber: v.optional(v.string()),
    description: v.optional(v.string()),
    notes: v.optional(v.string()),
    assignedToPersonnelId: v.optional(v.union(v.id("personnel"), v.null())),
  },
  handler: async (ctx, args) => {
    await requireWrite(ctx, args.requestingUserId, "equipment.edit");
    const asset = await ctx.db
      .query("inventoryAssets")
      .withIndex("by_assetId", (q) => q.eq("assetId", args.assetId))
      .unique();
    if (!asset) throw new Error(`Asset not found: ${args.assetId}`);

    if (args.assetType !== undefined && !isKnownAssetType(args.assetType)) {
      throw new Error(`Unknown asset type: ${args.assetType}`);
    }
    if (args.status !== undefined && !isKnownStatus(args.status)) {
      throw new Error(`Unknown status: ${args.status}`);
    }
    const requestedLocation = args.locationId !== undefined
      ? canonicalLocationId(args.locationId)
      : undefined;
    if (requestedLocation !== undefined && !isInScopeSite(requestedLocation)) {
      throw new Error(`Unknown or out-of-scope site: ${args.locationId}`);
    }

    const serialNumber = args.serialNumber !== undefined
      ? normalizeSerial(args.serialNumber)
      : asset.serialNumber;
    if (serialNumber) {
      const duplicate = await findDuplicateSerial(ctx, serialNumber, asset.assetId);
      if (duplicate) throw new Error(`Serial ${serialNumber} already exists on ${duplicate.assetId}`);
    }

    const nextLocation = requestedLocation ?? asset.locationId;
    const nextStatus = args.status ?? asset.status;
    const nextAssignee = args.assignedToPersonnelId === undefined
      ? asset.assignedToPersonnelId
      : args.assignedToPersonnelId ?? undefined;

    const { _id, _creationTime, ...current } = asset;
    void _creationTime;
    const next: Omit<Doc<"inventoryAssets">, "_id" | "_creationTime"> = {
      ...current,
      assetType: args.assetType ?? asset.assetType,
      status: nextStatus,
      locationId: nextLocation,
      manufacturer: args.manufacturer !== undefined ? trimToUndefined(args.manufacturer) : asset.manufacturer,
      model: args.model !== undefined ? trimToUndefined(args.model) : asset.model,
      serialNumber,
      description: args.description !== undefined ? trimToUndefined(args.description) : asset.description,
      notes: args.notes !== undefined ? trimToUndefined(args.notes) : asset.notes,
      assignedToPersonnelId: nextAssignee,
      updatedAt: Date.now(),
    };
    await ctx.db.replace(_id, next);

    if (requestedLocation !== undefined && requestedLocation !== asset.locationId) {
      await writeEvent(ctx, {
        assetId: asset.assetId,
        eventType: "moved",
        actorUserId: args.requestingUserId,
        locationId: nextLocation,
        fromLocationId: asset.locationId,
        toLocationId: requestedLocation,
      });
    }
    if (args.status !== undefined && args.status !== asset.status) {
      await writeEvent(ctx, {
        assetId: asset.assetId,
        eventType: "status-changed",
        actorUserId: args.requestingUserId,
        locationId: nextLocation,
        fromStatus: asset.status,
        toStatus: nextStatus,
      });
    }
    const prevAssignee = asset.assignedToPersonnelId ?? null;
    const nextAssigneeId = nextAssignee ?? null;
    if (args.assignedToPersonnelId !== undefined && prevAssignee !== nextAssigneeId) {
      await writeEvent(ctx, {
        assetId: asset.assetId,
        eventType: nextAssigneeId ? "checked-out" : "checked-in",
        actorUserId: args.requestingUserId,
        locationId: nextLocation,
        assignedToPersonnelId: nextAssignee,
      });
    }

    return { assetId: asset.assetId };
  },
});

export const rehomeHq = mutation({
  args: { requestingUserId: v.id("users") },
  handler: async (ctx, args) => {
    await requireWrite(ctx, args.requestingUserId, "equipment.edit");
    const assets = await ctx.db.query("inventoryAssets").collect();
    let moved = 0;
    for (const asset of assets) {
      if (!belongsAtHq(asset) || asset.locationId === "loc-hq") continue;
      await ctx.db.patch(asset._id, { locationId: "loc-hq", updatedAt: Date.now() });
      await writeEvent(ctx, {
        assetId: asset.assetId,
        eventType: "moved",
        actorUserId: args.requestingUserId,
        locationId: "loc-hq",
        fromLocationId: asset.locationId,
        toLocationId: "loc-hq",
      });
      moved += 1;
    }
    return { moved };
  },
});

export const listCatalog = query({
  args: { requestingUserId: v.id("users") },
  handler: async (ctx, args) => {
    await requireView(ctx, args.requestingUserId);
    const catalog = await ctx.db.query("inventoryCatalog").collect();
    const assets = await ctx.db.query("inventoryAssets").collect();
    return catalog
      .map((item) => {
        const hereBySite: Record<string, number> = {};
        let countTotal = 0;
        for (const asset of assets) {
          const sameType = asset.assetType === item.assetType;
          const sameMake = (asset.manufacturer ?? "").trim().toLowerCase() === (item.manufacturer ?? "").trim().toLowerCase();
          const sameModel = (asset.model ?? "").trim().toLowerCase() === (item.model ?? "").trim().toLowerCase();
          if (!sameType || !sameMake || !sameModel) continue;
          countTotal += 1;
          const loc = canonicalLocationId(asset.locationId);
          hereBySite[loc] = (hereBySite[loc] ?? 0) + 1;
        }
        return { ...item, countTotal, hereBySite };
      })
      .sort((a, b) => a.assetType.localeCompare(b.assetType) || (a.manufacturer ?? "").localeCompare(b.manufacturer ?? ""));
  },
});

export const createFromKnown = mutation({
  args: {
    requestingUserId: v.id("users"),
    catalogId: v.string(),
    locationId: v.string(),
    serialNumber: v.optional(v.string()),
    description: v.optional(v.string()),
    notes: v.optional(v.string()),
    status: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireWrite(ctx, args.requestingUserId, "equipment.create");
    const catalog = await ctx.db
      .query("inventoryCatalog")
      .withIndex("by_catalogId", (q) => q.eq("catalogId", args.catalogId))
      .unique();
    if (!catalog) throw new Error("Unknown equipment kind");
    const locationId = canonicalLocationId(args.locationId);
    if (!isInScopeSite(locationId)) throw new Error(`Unknown or out-of-scope site: ${args.locationId}`);
    const serialNumber = normalizeSerial(args.serialNumber);
    const description = trimToUndefined(args.description);
    const notes = trimToUndefined(args.notes);
    if (!serialNumber && !description && !notes) {
      throw new Error("Add a serial, a short description, or notes");
    }
    if (serialNumber) {
      const duplicate = await findDuplicateSerial(ctx, serialNumber);
      if (duplicate) {
        throw new Error(`Serial ${serialNumber} already exists on ${duplicate.assetId}`);
      }
    }
    const status = args.status ?? "deployed";
    if (!isKnownStatus(status)) throw new Error(`Unknown status: ${status}`);
    const now = Date.now();
    const assetId = await allocateId(ctx, typeCodeFor(catalog.assetType));
    await ctx.db.insert("inventoryAssets", {
      schemaVersion: SCHEMA_VERSION,
      assetId,
      assetType: catalog.assetType,
      status,
      manufacturer: catalog.manufacturer,
      model: catalog.model,
      serialNumber,
      description: description ?? catalog.description,
      locationId,
      notes,
      createdBy: args.requestingUserId,
      createdAt: now,
      updatedAt: now,
    });
    await writeEvent(ctx, {
      assetId,
      eventType: "created",
      actorUserId: args.requestingUserId,
      locationId,
      toStatus: status,
      notes,
    });
    return { assetId, catalogId: catalog.catalogId };
  },
});

export const rememberKind = mutation({
  args: {
    requestingUserId: v.id("users"),
    assetType: v.string(),
    locationId: v.string(),
    manufacturer: v.string(),
    model: v.optional(v.string()),
    serialNumber: v.optional(v.string()),
    description: v.optional(v.string()),
    notes: v.optional(v.string()),
    status: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireWrite(ctx, args.requestingUserId, "equipment.create");
    if (!isKnownAssetType(args.assetType)) throw new Error(`Unknown asset type: ${args.assetType}`);
    const locationId = canonicalLocationId(args.locationId);
    if (!isInScopeSite(locationId)) throw new Error(`Unknown or out-of-scope site: ${args.locationId}`);
    const manufacturer = trimToUndefined(args.manufacturer);
    if (!manufacturer) throw new Error("Manufacturer is required");
    const serialNumber = normalizeSerial(args.serialNumber);
    if (serialNumber) {
      const duplicate = await findDuplicateSerial(ctx, serialNumber);
      if (duplicate) throw new Error(`Serial ${serialNumber} already exists on ${duplicate.assetId}`);
    }
    const status = args.status ?? "deployed";
    if (!isKnownStatus(status)) throw new Error(`Unknown status: ${status}`);
    const catalogId = await rememberCatalog(ctx, {
      assetType: args.assetType,
      manufacturer,
      model: args.model,
      description: args.description,
    });
    const now = Date.now();
    const assetId = await allocateId(ctx, typeCodeFor(args.assetType));
    await ctx.db.insert("inventoryAssets", {
      schemaVersion: SCHEMA_VERSION,
      assetId,
      assetType: args.assetType,
      status,
      manufacturer,
      model: trimToUndefined(args.model),
      serialNumber,
      description: trimToUndefined(args.description),
      locationId,
      notes: trimToUndefined(args.notes),
      createdBy: args.requestingUserId,
      createdAt: now,
      updatedAt: now,
    });
    await writeEvent(ctx, {
      assetId,
      eventType: "created",
      actorUserId: args.requestingUserId,
      locationId,
      toStatus: status,
    });
    return { assetId, catalogId };
  },
});

export const remove = mutation({
  args: {
    requestingUserId: v.id("users"),
    assetId: v.string(),
  },
  handler: async (ctx, args) => {
    await requireWrite(ctx, args.requestingUserId, "equipment.edit");
    const asset = await ctx.db
      .query("inventoryAssets")
      .withIndex("by_assetId", (q) => q.eq("assetId", args.assetId))
      .unique();
    if (!asset) throw new Error(`Asset not found: ${args.assetId}`);
    const events = await ctx.db
      .query("inventoryAssetEvents")
      .withIndex("by_assetId", (q) => q.eq("assetId", args.assetId))
      .collect();
    for (const event of events) await ctx.db.delete(event._id);
    await ctx.db.delete(asset._id);
    return { assetId: args.assetId };
  },
});

// MARK: - Python import

export const importPythonDump = mutation({
  args: {
    requestingUserId: v.id("users"),
    assets: v.array(v.any()),
    events: v.array(v.any()),
    catalog: v.array(v.any()),
    sequences: v.array(v.object({ code: v.string(), nextValue: v.number() })),
  },
  handler: async (ctx, args) => {
    await requireWrite(ctx, args.requestingUserId, "equipment.create");
    let assetsUpserted = 0;
    let eventsUpserted = 0;
    let catalogUpserted = 0;
    let sequencesUpserted = 0;

    for (const raw of args.assets) {
      if (!raw || typeof raw !== "object") continue;
      const record = raw as Record<string, unknown>;
      const mapped = pythonAssetFields(record, args.requestingUserId);
      if (!mapped.assetId || !mapped.assetType || !mapped.status) continue;
      const existing = await ctx.db
        .query("inventoryAssets")
        .withIndex("by_assetId", (q) => q.eq("assetId", mapped.assetId))
        .unique();
      if (existing) {
        const { _id, _creationTime, createdBy, createdAt, ...rest } = existing;
        void _creationTime;
        void rest;
        await ctx.db.replace(_id, { ...mapped, createdBy, createdAt });
      } else {
        await ctx.db.insert("inventoryAssets", mapped);
      }
      assetsUpserted += 1;
    }

    for (const raw of args.events) {
      if (!raw || typeof raw !== "object") continue;
      const record = raw as Record<string, unknown>;
      const eventId = String(record.eventId ?? "");
      const assetId = String(record.assetId ?? "");
      if (!eventId || !assetId) continue;
      const mapped = {
        schemaVersion: String(record.schemaVersion ?? SCHEMA_VERSION),
        eventId,
        assetId,
        eventType: String(record.eventType ?? "note"),
        occurredAt: toMillis(record.occurredAt),
        locationId: trimToUndefined(typeof record.locationId === "string" ? record.locationId : undefined),
        fromLocationId: trimToUndefined(typeof record.fromLocationId === "string" ? record.fromLocationId : undefined),
        toLocationId: trimToUndefined(typeof record.toLocationId === "string" ? record.toLocationId : undefined),
        fromStatus: trimToUndefined(typeof record.fromStatus === "string" ? record.fromStatus : undefined),
        toStatus: trimToUndefined(typeof record.toStatus === "string" ? record.toStatus : undefined),
        notes: trimToUndefined(typeof record.notes === "string" ? record.notes : undefined),
      };
      const existing = await ctx.db
        .query("inventoryAssetEvents")
        .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
        .unique();
      if (existing) await ctx.db.replace(existing._id, mapped);
      else await ctx.db.insert("inventoryAssetEvents", mapped);
      eventsUpserted += 1;
    }

    for (const raw of args.catalog) {
      if (!raw || typeof raw !== "object") continue;
      const record = raw as Record<string, unknown>;
      const catalogId = String(record.catalogId ?? "");
      const assetType = String(record.assetType ?? "");
      if (!catalogId || !assetType) continue;
      const mapped = {
        catalogId,
        assetType,
        manufacturer: trimToUndefined(typeof record.manufacturer === "string" ? record.manufacturer : undefined),
        model: trimToUndefined(typeof record.model === "string" ? record.model : undefined),
        description: trimToUndefined(typeof record.description === "string" ? record.description : undefined),
        kind: kindFromUnknown(record.materialHandling),
        updatedAt: toMillis(record.updatedAt),
      };
      const existing = await ctx.db
        .query("inventoryCatalog")
        .withIndex("by_catalogId", (q) => q.eq("catalogId", catalogId))
        .unique();
      if (existing) await ctx.db.replace(existing._id, mapped);
      else await ctx.db.insert("inventoryCatalog", mapped);
      catalogUpserted += 1;
    }

    for (const seq of args.sequences) {
      const existing = await ctx.db
        .query("inventorySequences")
        .withIndex("by_code", (q) => q.eq("code", seq.code))
        .unique();
      const nextValue = Math.max(seq.nextValue, existing?.nextValue ?? 0);
      if (existing) await ctx.db.patch(existing._id, { nextValue });
      else await ctx.db.insert("inventorySequences", { code: seq.code, nextValue });
      sequencesUpserted += 1;
    }

    return { assetsUpserted, eventsUpserted, catalogUpserted, sequencesUpserted };
  },
});
