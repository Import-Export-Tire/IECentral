import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireVaultAccess } from "./authGuards";
import { vaultGranted, vaultIsAdmin } from "../lib/vault/access";
import {
  DEFAULT_SECTIONS,
  isSitesSection,
  kindSlug,
  sectionKey as catalogSectionKey,
  VAULT_SITES,
  type VaultCatalogSection,
  type VaultPlacement,
} from "../lib/vault/catalog";

type AnyCtx = QueryCtx | MutationCtx;
type CatalogReadCtx = { db: QueryCtx["db"] };

const placement = v.union(v.literal("card"), v.literal("repeatable"), v.literal("site"));

async function mfaFor(ctx: AnyCtx, userId: Id<"users">) {
  return await ctx.db
    .query("vaultMfa")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
}

async function requireCatalogAdmin(ctx: AnyCtx, userId: Id<"users">) {
  const user = await requireVaultAccess(ctx, userId);
  const mfa = await mfaFor(ctx, userId);
  if (!mfa || (mfa.unlockedUntil ?? 0) <= Date.now()) {
    throw new Error("Vault is locked");
  }
  if (!vaultIsAdmin(user)) {
    throw new Error("Only Vault admins can change the catalog.");
  }
  return user;
}

async function stateOf(ctx: CatalogReadCtx) {
  return await ctx.db
    .query("vaultCatalogState")
    .withIndex("by_key", (q) => q.eq("key", "main"))
    .first();
}

async function ensureSeeded(ctx: MutationCtx) {
  const state = await stateOf(ctx);
  if (state?.seeded) return;
  const now = Date.now();
  for (const [index, section] of DEFAULT_SECTIONS.entries()) {
    const sectionId = await ctx.db.insert("vaultCatalogSections", {
      title: section.title,
      hint: section.hint,
      order: index,
      seedKey: section.id,
      createdAt: now,
      updatedAt: now,
    });
    for (const [itemIndex, item] of section.items.entries()) {
      await ctx.db.insert("vaultCatalogItems", {
        sectionId,
        kind: item.kind,
        label: item.label,
        url: item.url || "",
        placement: item.placement,
        ...(item.sites ? { sites: item.sites } : {}),
        order: itemIndex,
        createdAt: now,
        updatedAt: now,
      });
    }
  }
  if (state) {
    await ctx.db.patch(state._id, { seeded: true, updatedAt: now });
  } else {
    await ctx.db.insert("vaultCatalogState", { key: "main", seeded: true, updatedAt: now });
  }
}

async function loadSaved(ctx: CatalogReadCtx): Promise<VaultCatalogSection[]> {
  const sections = (await ctx.db.query("vaultCatalogSections").collect()).sort((a, b) => a.order - b.order);
  const out: VaultCatalogSection[] = [];
  for (const section of sections) {
    const items = (
      await ctx.db
        .query("vaultCatalogItems")
        .withIndex("by_section", (q) => q.eq("sectionId", section._id))
        .collect()
    ).sort((a, b) => a.order - b.order);
    out.push({
      id: section._id,
      key: section.seedKey || section._id,
      title: section.title,
      hint: section.hint,
      items: items.map((item) => ({
        kind: item.kind,
        label: item.label,
        url: item.url || undefined,
        placement: item.placement as VaultPlacement,
        sites: item.sites,
      })),
    });
  }
  return out;
}

async function resolveSection(ctx: MutationCtx, sectionId: string) {
  await ensureSeeded(ctx);
  const sections = await ctx.db.query("vaultCatalogSections").collect();
  const match = sections.find((row) => row._id === sectionId || row.seedKey === sectionId);
  if (!match) throw new Error("Section not found.");
  return match;
}

async function existingKinds(ctx: MutationCtx) {
  const items = await ctx.db.query("vaultCatalogItems").collect();
  return new Set(items.map((item) => item.kind));
}

async function nextSectionOrder(ctx: MutationCtx) {
  const sections = await ctx.db.query("vaultCatalogSections").collect();
  return sections.reduce((max, row) => Math.max(max, row.order), -1) + 1;
}

async function nextItemOrder(ctx: MutationCtx, sectionId: Id<"vaultCatalogSections">) {
  const items = await ctx.db
    .query("vaultCatalogItems")
    .withIndex("by_section", (q) => q.eq("sectionId", sectionId))
    .collect();
  return items.reduce((max, row) => Math.max(max, row.order), -1) + 1;
}

export async function catalogSections(ctx: CatalogReadCtx): Promise<VaultCatalogSection[]> {
  const state = await stateOf(ctx);
  if (!state?.seeded) {
    return DEFAULT_SECTIONS.map((section) => ({ ...section, key: section.id }));
  }
  return loadSaved(ctx);
}

export const list = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await requireVaultAccess(ctx, args.userId);
    const state = await stateOf(ctx);
    if (!state?.seeded) {
      return { source: "default" as const, sections: await catalogSections(ctx) };
    }
    return { source: "saved" as const, sections: await catalogSections(ctx) };
  },
});

export const addSection = mutation({
  args: {
    userId: v.id("users"),
    title: v.string(),
    hint: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId);
    await ensureSeeded(ctx);
    const title = args.title.trim();
    if (!title) throw new Error("Section name is required.");
    const now = Date.now();
    return await ctx.db.insert("vaultCatalogSections", {
      title: title.slice(0, 80),
      hint: (args.hint || "").trim().slice(0, 200),
      order: await nextSectionOrder(ctx),
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateSection = mutation({
  args: {
    userId: v.id("users"),
    sectionId: v.string(),
    title: v.optional(v.string()),
    hint: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId);
    const section = await resolveSection(ctx, args.sectionId);
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.title != null) {
      const title = args.title.trim();
      if (!title) throw new Error("Section name is required.");
      patch.title = title.slice(0, 80);
    }
    if (args.hint != null) patch.hint = args.hint.trim().slice(0, 200);
    await ctx.db.patch(section._id, patch);
  },
});

export const removeSection = mutation({
  args: {
    userId: v.id("users"),
    sectionId: v.string(),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId);
    const section = await resolveSection(ctx, args.sectionId);
    const items = await ctx.db
      .query("vaultCatalogItems")
      .withIndex("by_section", (q) => q.eq("sectionId", section._id))
      .collect();
    for (const item of items) await ctx.db.delete(item._id);
    await ctx.db.delete(section._id);
  },
});

export const moveSection = mutation({
  args: {
    userId: v.id("users"),
    sectionId: v.string(),
    direction: v.union(v.literal("up"), v.literal("down")),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId);
    const section = await resolveSection(ctx, args.sectionId);
    const sections = (await ctx.db.query("vaultCatalogSections").collect()).sort((a, b) => a.order - b.order);
    const index = sections.findIndex((row) => row._id === section._id);
    const swapWith = args.direction === "up" ? index - 1 : index + 1;
    if (index < 0 || swapWith < 0 || swapWith >= sections.length) return;
    const other = sections[swapWith];
    await ctx.db.patch(section._id, { order: other.order, updatedAt: Date.now() });
    await ctx.db.patch(other._id, { order: section.order, updatedAt: Date.now() });
  },
});

export const addItem = mutation({
  args: {
    userId: v.id("users"),
    sectionId: v.string(),
    label: v.string(),
    url: v.optional(v.string()),
    placement: placement,
    sites: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId);
    const section = await resolveSection(ctx, args.sectionId);
    const label = args.label.trim();
    if (!label) throw new Error("A name is required.");
    const now = Date.now();
    const kind = kindSlug(label, await existingKinds(ctx));
    const sites = args.placement === "site" && args.sites?.length ? args.sites : undefined;
    return await ctx.db.insert("vaultCatalogItems", {
      sectionId: section._id,
      kind,
      label: label.slice(0, 80),
      url: (args.url || "").trim(),
      placement: args.placement,
      ...(sites ? { sites } : {}),
      order: await nextItemOrder(ctx, section._id),
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const removeItem = mutation({
  args: {
    userId: v.id("users"),
    kind: v.string(),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId);
    await ensureSeeded(ctx);
    const item = await ctx.db
      .query("vaultCatalogItems")
      .withIndex("by_kind", (q) => q.eq("kind", args.kind))
      .first();
    if (!item) throw new Error("That slot is not in the catalog.");
    await ctx.db.delete(item._id);
  },
});

async function requireUnlockedUser(ctx: AnyCtx, userId: Id<"users">) {
  const user = await requireVaultAccess(ctx, userId);
  const mfa = await mfaFor(ctx, userId);
  if (!mfa || (mfa.unlockedUntil ?? 0) <= Date.now()) {
    throw new Error("Vault is locked");
  }
  return user;
}

async function replacePeople(
  ctx: MutationCtx,
  args: {
    sectionKey: string;
    site?: string;
    userIds: Id<"users">[];
    grantedBy: Id<"users">;
  },
) {
  const existing = args.site
    ? await ctx.db
        .query("vaultCatalogGrants")
        .withIndex("by_section_site", (q) => q.eq("sectionKey", args.sectionKey).eq("site", args.site))
        .collect()
    : (await ctx.db
        .query("vaultCatalogGrants")
        .withIndex("by_section", (q) => q.eq("sectionKey", args.sectionKey))
        .collect()
      ).filter((row) => !row.site);
  for (const row of existing) await ctx.db.delete(row._id);
  const seen = new Set<string>();
  const now = Date.now();
  for (const userId of args.userIds) {
    if (seen.has(userId)) continue;
    seen.add(userId);
    const person = await ctx.db.get(userId);
    if (!person || person.isActive === false) continue;
    if (!vaultGranted(person)) continue;
    await ctx.db.insert("vaultCatalogGrants", {
      sectionKey: args.sectionKey,
      userId,
      ...(args.site ? { site: args.site } : {}),
      grantedBy: args.grantedBy,
      createdAt: now,
    });
  }
}

export const listGrants = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await requireUnlockedUser(ctx, args.userId);
    const rows = vaultIsAdmin(user)
      ? await ctx.db.query("vaultCatalogGrants").collect()
      : await ctx.db
          .query("vaultCatalogGrants")
          .withIndex("by_user", (q) => q.eq("userId", args.userId))
          .collect();
    const out = [];
    for (const row of rows) {
      const person = await ctx.db.get(row.userId);
      if (!person) continue;
      out.push({
        sectionKey: row.sectionKey,
        site: row.site,
        userId: row.userId,
        name: person.name,
        email: person.email || "",
      });
    }
    return out;
  },
});

export const setSectionPeople = mutation({
  args: {
    userId: v.id("users"),
    sectionKey: v.string(),
    userIds: v.array(v.id("users")),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId);
    const sectionKey = args.sectionKey.trim();
    if (!sectionKey) throw new Error("Section is required.");
    const sections = await catalogSections(ctx);
    const section = sections.find((row) => catalogSectionKey(row) === sectionKey);
    if (section && isSitesSection(section)) {
      throw new Error("Sites is per location. Pick a store.");
    }
    await replacePeople(ctx, {
      sectionKey,
      userIds: args.userIds,
      grantedBy: args.userId,
    });
  },
});

export const setSitePeople = mutation({
  args: {
    userId: v.id("users"),
    sectionKey: v.string(),
    site: v.string(),
    userIds: v.array(v.id("users")),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId);
    const sectionKey = args.sectionKey.trim() || "sites";
    const site = args.site.trim().toUpperCase();
    if (!VAULT_SITES.some((row) => row.code === site)) {
      throw new Error("That location is not in Vault.");
    }
    await replacePeople(ctx, {
      sectionKey,
      site,
      userIds: args.userIds,
      grantedBy: args.userId,
    });
  },
});
