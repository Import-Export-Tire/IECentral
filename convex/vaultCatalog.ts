import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireVaultAccess } from "./authGuards";
import { vaultIsAdmin } from "../lib/vault/access";
import {
  DEFAULT_SECTIONS,
  isSitesSection,
  kindSlug,
  sectionForKind,
  sectionKey as catalogSectionKey,
  VAULT_SITES,
  type VaultCatalogSection,
  type VaultPlacement,
} from "../lib/vault/catalog";
import { deskCountForSite, sanitizeDeskCounts } from "../lib/vault/siteDesks";
import { requireVaultUnlocked } from "./vaultGate";

type AnyCtx = QueryCtx | MutationCtx;
type CatalogReadCtx = { db: QueryCtx["db"] };

const placement = v.union(v.literal("card"), v.literal("repeatable"), v.literal("site"));
const sessionToken = v.optional(v.string());

async function requireCatalogAdmin(ctx: AnyCtx, userId: Id<"users">, token?: string) {
  const { user } = await requireVaultUnlocked(ctx, userId, token);
  if (!vaultIsAdmin(user)) {
    throw new Error("Only Password Vault admins can change the catalog.");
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

// MARK: - Catalog

export const list = query({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    await requireVaultAccess(ctx, args.userId);
    const state = await stateOf(ctx);
    const deskCounts = sanitizeDeskCounts(state?.deskCounts);
    if (!state?.seeded) {
      return { source: "default" as const, sections: await catalogSections(ctx), deskCounts };
    }
    return { source: "saved" as const, sections: await catalogSections(ctx), deskCounts };
  },
});

export const setDeskCount = mutation({
  args: {
    userId: v.id("users"),
    sessionToken,
    site: v.string(),
    count: v.number(),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId, args.sessionToken);
    await ensureSeeded(ctx);
    const site = args.site.trim().toUpperCase();
    if (!VAULT_SITES.some((row) => row.code === site)) {
      throw new Error("That location is not in Vault.");
    }
    const count = deskCountForSite(site, { override: args.count });
    const state = await stateOf(ctx);
    const now = Date.now();
    const deskCounts = sanitizeDeskCounts({ ...(state?.deskCounts ?? {}), [site]: count });
    if (state) {
      await ctx.db.patch(state._id, { deskCounts, updatedAt: now });
    } else {
      await ctx.db.insert("vaultCatalogState", { key: "main", seeded: true, deskCounts, updatedAt: now });
    }
    return count;
  },
});

export const addSection = mutation({
  args: {
    userId: v.id("users"),
    sessionToken,
    title: v.string(),
    hint: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId, args.sessionToken);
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
    sessionToken,
    sectionId: v.string(),
    title: v.optional(v.string()),
    hint: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId, args.sessionToken);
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
    sessionToken,
    sectionId: v.string(),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId, args.sessionToken);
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
    sessionToken,
    sectionId: v.string(),
    direction: v.union(v.literal("up"), v.literal("down")),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId, args.sessionToken);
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
    sessionToken,
    sectionId: v.string(),
    label: v.string(),
    url: v.optional(v.string()),
    placement: placement,
    sites: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId, args.sessionToken);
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
    sessionToken,
    kind: v.string(),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId, args.sessionToken);
    await ensureSeeded(ctx);
    const item = await ctx.db
      .query("vaultCatalogItems")
      .withIndex("by_kind", (q) => q.eq("kind", args.kind))
      .first();
    if (!item) throw new Error("That slot is not in the catalog.");
    await ctx.db.delete(item._id);
  },
});

async function requireUnlockedUser(ctx: AnyCtx, userId: Id<"users">, token?: string) {
  const { user } = await requireVaultUnlocked(ctx, userId, token);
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
    await ctx.db.insert("vaultCatalogGrants", {
      sectionKey: args.sectionKey,
      userId,
      ...(args.site ? { site: args.site } : {}),
      grantedBy: args.grantedBy,
      createdAt: now,
    });
  }
}

// MARK: - Grants

export const listGrants = query({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    const user = await requireUnlockedUser(ctx, args.userId, args.sessionToken);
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
    sessionToken,
    sectionKey: v.string(),
    userIds: v.array(v.id("users")),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId, args.sessionToken);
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
    sessionToken,
    sectionKey: v.string(),
    site: v.string(),
    userIds: v.array(v.id("users")),
  },
  handler: async (ctx, args) => {
    await requireCatalogAdmin(ctx, args.userId, args.sessionToken);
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

export async function recordCatalogEvent(
  ctx: MutationCtx,
  args: {
    action: "added" | "removed";
    actorId: Id<"users">;
    actorName?: string;
    sectionKey?: string;
    sectionTitle?: string;
    title: string;
    username?: string;
    url?: string;
    kind?: string;
    site?: string;
    loginId?: string;
  },
) {
  try {
    const sections = await catalogSections(ctx);
    const section = args.kind ? sectionForKind(args.kind, sections) : undefined;
    const actor = await ctx.db.get(args.actorId);
    await ctx.db.insert("vaultCatalogLog", {
      action: args.action,
      actorId: args.actorId,
      actorName: args.actorName?.trim() || actor?.name || "Someone",
      sectionKey: args.sectionKey || (section ? catalogSectionKey(section) : "general"),
      sectionTitle: args.sectionTitle || section?.title || "General",
      title: args.title.trim() || "Untitled",
      username: (args.username || "").trim(),
      url: (args.url || "").trim(),
      ...(args.kind ? { kind: args.kind } : {}),
      ...(args.site ? { site: args.site } : {}),
      ...(args.loginId ? { loginId: args.loginId } : {}),
      createdAt: Date.now(),
    });
  } catch {
    // Developer trail only. Missing vaultCatalogLog must not roll back the login.
  }
}
