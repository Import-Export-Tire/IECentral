import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireVaultAccess, requireVaultReset } from "./authGuards";
import { vaultCanReset, vaultGranted, vaultIsAdmin } from "../lib/vault/access";
import { decryptSecret, encryptSecret } from "../lib/vault/crypto";
import { describeFieldChanges, describeShareChanges } from "../lib/vault/history";
import { isVaultMfaBypassCode, vaultMfaBypassServer } from "../lib/vault/bypass";
import { currentStep, verify } from "../lib/vault/totp";
import { allItems } from "../lib/vault/catalog";
import { canViewCatalogLogin, type VaultGrant } from "../lib/vault/grants";
import { catalogSections } from "./vaultCatalog";

async function verifyOrBypass(
  secret: string,
  code: string,
  lastStep: number | null = null,
): Promise<number | null> {
  if (vaultMfaBypassServer() && isVaultMfaBypassCode(code)) {
    return currentStep();
  }
  return verify(secret, code, lastStep);
}

const MFA_IDLE_MS = 15 * 60 * 1000;

const shareAccess = v.union(v.literal("read"), v.literal("write"));

type AnyCtx = QueryCtx | { db: QueryCtx["db"] };
type Access = "owner" | "write" | "read";

async function mfaFor(ctx: AnyCtx, userId: Id<"users">) {
  return await ctx.db
    .query("vaultMfa")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
}

async function requireUnlocked(ctx: AnyCtx, userId: Id<"users">) {
  const user = await requireVaultAccess(ctx, userId);
  const mfa = await mfaFor(ctx, userId);
  if (!mfa || (mfa.unlockedUntil ?? 0) <= Date.now()) {
    throw new Error("Vault is locked");
  }
  return { user, mfa };
}

async function actorName(ctx: AnyCtx, userId: Id<"users">) {
  const user = await ctx.db.get(userId);
  return user?.name || "Someone";
}

async function writeHistory(
  ctx: MutationCtx,
  args: {
    loginId: Id<"vaultLogins">;
    loginTitle: string;
    actorId: Id<"users">;
    action: string;
    summary: string;
  },
) {
  await ctx.db.insert("vaultHistory", {
    loginId: args.loginId,
    loginTitle: args.loginTitle,
    actorId: args.actorId,
    actorName: await actorName(ctx, args.actorId),
    action: args.action,
    summary: args.summary,
    createdAt: Date.now(),
  });
}

async function sharesForLogin(ctx: AnyCtx, loginId: Id<"vaultLogins">) {
  return await ctx.db
    .query("vaultShares")
    .withIndex("by_login", (q) => q.eq("loginId", loginId))
    .collect();
}

async function grantsAsViewer(ctx: AnyCtx, viewerId: Id<"users">): Promise<VaultGrant[]> {
  const rows = await ctx.db
    .query("vaultCatalogGrants")
    .withIndex("by_user", (q) => q.eq("userId", viewerId))
    .collect();
  return rows.map((row) => ({
    sectionKey: row.sectionKey,
    site: row.site,
    userId: row.userId,
    name: "",
    email: "",
  }));
}

async function catalogAccess(
  ctx: AnyCtx,
  row: { kind?: string; site?: string },
  viewerId: Id<"users">,
): Promise<Access | null> {
  if (!row.kind) return null;
  const viewer = await ctx.db.get(viewerId);
  const sections = await catalogSections(ctx);
  const grants = await grantsAsViewer(ctx, viewerId);
  const isAdmin = vaultIsAdmin(viewer);
  if (!canViewCatalogLogin(row, sections, { isAdmin, userId: viewerId, grants })) return null;
  return isAdmin ? "write" : "read";
}

async function accessOf(
  ctx: AnyCtx,
  loginId: Id<"vaultLogins">,
  ownerId: Id<"users">,
  viewerId: Id<"users">,
  row?: { kind?: string; site?: string } | null,
): Promise<Access | null> {
  if (ownerId === viewerId) return "owner";
  const share = await ctx.db
    .query("vaultShares")
    .withIndex("by_login_user", (q) => q.eq("loginId", loginId).eq("userId", viewerId))
    .first();
  if (share) return share.access;
  const login = row ?? (await ctx.db.get(loginId));
  if (!login) return null;
  return catalogAccess(ctx, login, viewerId);
}

async function namedShares(ctx: AnyCtx, loginId: Id<"vaultLogins">) {
  const rows = await sharesForLogin(ctx, loginId);
  const out = [];
  for (const row of rows) {
    const person = await ctx.db.get(row.userId);
    if (!person) continue;
    out.push({
      userId: row.userId,
      name: person.name,
      email: person.email || "",
      access: row.access as "read" | "write",
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

async function toLogin(
  ctx: AnyCtx,
  row: {
    _id: Id<"vaultLogins">;
    createdBy: Id<"users">;
    title: string;
    username: string;
    url: string;
    password: string;
    notes: string;
    ownerNotes: string;
    kind?: string;
    site?: string;
    createdAt: number;
    updatedAt: number;
  },
  viewerId: Id<"users">,
  access: Access,
) {
  const shares = await namedShares(ctx, row._id);
  const owner = await ctx.db.get(row.createdBy);
  return {
    id: row._id,
    createdBy: row.createdBy,
    title: row.title,
    username: row.username,
    url: row.url,
    password: await decryptSecret(row.password),
    notes: row.notes,
    ownerNotes: access === "owner" ? row.ownerNotes : "",
    ownerName: owner?.name || "Someone",
    mine: row.createdBy === viewerId,
    kind: row.kind,
    site: row.site,
    access,
    shares,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function replaceShares(
  ctx: MutationCtx,
  loginId: Id<"vaultLogins">,
  ownerId: Id<"users">,
  shares: Array<{ userId: Id<"users">; access: "read" | "write" }>,
) {
  const before = await namedShares(ctx, loginId);
  const existing = await sharesForLogin(ctx, loginId);
  for (const row of existing) await ctx.db.delete(row._id);
  const seen = new Set<string>();
  for (const share of shares) {
    if (share.userId === ownerId) continue;
    if (seen.has(share.userId)) continue;
    seen.add(share.userId);
    const person = await ctx.db.get(share.userId);
    if (!person || person.isActive === false) continue;
    if (!vaultGranted(person)) continue;
    await ctx.db.insert("vaultShares", {
      loginId,
      userId: share.userId,
      access: share.access,
      grantedBy: ownerId,
      createdAt: Date.now(),
    });
  }
  const after = await namedShares(ctx, loginId);
  return describeShareChanges(before, after);
}

export const status = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    try {
      const user = await requireVaultAccess(ctx, args.userId);
      const mfa = await mfaFor(ctx, args.userId);
      const unlocked = !!mfa && (mfa.unlockedUntil ?? 0) > Date.now();
      return {
        access: true,
        enrolled: !!mfa,
        unlocked,
        isAdmin: vaultIsAdmin(user),
        canReset: vaultCanReset(user),
      };
    } catch {
      return { access: false, enrolled: false, unlocked: false, isAdmin: false, canReset: false };
    }
  },
});

export const people = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId);
    const users = await ctx.db.query("users").collect();
    return users
      .filter((person) => person.isActive !== false && person._id !== args.userId && vaultGranted(person))
      .map((person) => ({
        id: person._id,
        name: person.name,
        email: person.email || "",
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const enrolled = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await requireVaultReset(ctx, args.userId);
    const rows = await ctx.db.query("vaultMfa").collect();
    const out = [];
    for (const row of rows) {
      const person = await ctx.db.get(row.userId);
      if (!person || person.isActive === false) continue;
      out.push({
        id: person._id,
        name: person.name,
        email: person.email || "",
        enrolledAt: row.enrolledAt,
        isYou: person._id === args.userId,
      });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const enroll = mutation({
  args: {
    userId: v.id("users"),
    secret: v.string(),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    await requireVaultAccess(ctx, args.userId);
    if (await mfaFor(ctx, args.userId)) {
      throw new Error("Authenticator is already set up");
    }
    const secret = args.secret.replace(/ /g, "").trim().toUpperCase();
    const step = await verifyOrBypass(secret, args.code);
    if (step == null) {
      throw new Error("That code was not right. Scan again and enter the next one.");
    }
    const now = Date.now();
    await ctx.db.insert("vaultMfa", {
      userId: args.userId,
      secret: await encryptSecret(secret),
      enrolledAt: now,
      lastTotpStep: step,
      unlockedUntil: now + MFA_IDLE_MS,
    });
    return { ok: true };
  },
});

export const unlock = mutation({
  args: {
    userId: v.id("users"),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    await requireVaultAccess(ctx, args.userId);
    const mfa = await mfaFor(ctx, args.userId);
    if (!mfa) {
      throw new Error("Set up your authenticator first");
    }
    const secret = await decryptSecret(mfa.secret);
    const step = await verifyOrBypass(secret, args.code, mfa.lastTotpStep ?? null);
    if (step == null) {
      throw new Error("That code was not right. Try the next one.");
    }
    await ctx.db.patch(mfa._id, {
      lastTotpStep: step,
      unlockedUntil: Date.now() + MFA_IDLE_MS,
    });
    return { ok: true };
  },
});

export const lock = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await requireVaultAccess(ctx, args.userId);
    const mfa = await mfaFor(ctx, args.userId);
    if (mfa) {
      await ctx.db.patch(mfa._id, { unlockedUntil: 0 });
    }
    return { ok: true };
  },
});

export const resetAuthenticator = mutation({
  args: {
    userId: v.id("users"),
    targetUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireVaultReset(ctx, args.userId);
    await requireUnlocked(ctx, args.userId);
    const mfa = await mfaFor(ctx, args.targetUserId);
    if (!mfa) {
      throw new Error("That person does not have an authenticator set up.");
    }
    const person = await ctx.db.get(args.targetUserId);
    await ctx.db.delete(mfa._id);
    return { ok: true, name: person?.name || "that person" };
  },
});

export const list = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId);
    const mine = await ctx.db
      .query("vaultLogins")
      .withIndex("by_owner", (q) => q.eq("createdBy", args.userId))
      .collect();
    const sharedWithMe = await ctx.db
      .query("vaultShares")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    const seen = new Set<string>();
    const rows = [];
    for (const row of mine) {
      seen.add(row._id);
      rows.push(await toLogin(ctx, row, args.userId, "owner"));
    }
    for (const share of sharedWithMe) {
      if (seen.has(share.loginId)) continue;
      const row = await ctx.db.get(share.loginId);
      if (!row) continue;
      rows.push(await toLogin(ctx, row, args.userId, share.access));
    }
    const sections = await catalogSections(ctx);
    for (const item of allItems(sections)) {
      const catalogRows = await ctx.db
        .query("vaultLogins")
        .withIndex("by_kind", (q) => q.eq("kind", item.kind))
        .collect();
      for (const row of catalogRows) {
        if (seen.has(row._id)) continue;
        const access = await accessOf(ctx, row._id, row.createdBy, args.userId, row);
        if (!access) continue;
        seen.add(row._id);
        rows.push(await toLogin(ctx, row, args.userId, access));
      }
    }
    return rows.sort((a, b) => a.title.localeCompare(b.title));
  },
});

export const history = query({
  args: {
    userId: v.id("users"),
    id: v.id("vaultLogins"),
  },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId);
    const row = await ctx.db.get(args.id);
    if (!row) throw new Error("Login not found");
    const access = await accessOf(ctx, row._id, row.createdBy, args.userId);
    if (!access) throw new Error("You cannot see this login.");
    const entries = await ctx.db
      .query("vaultHistory")
      .withIndex("by_login", (q) => q.eq("loginId", args.id))
      .collect();
    return entries
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 50)
      .map((entry) => ({
        id: entry._id,
        actorName: entry.actorName,
        action: entry.action,
        summary: entry.summary,
        createdAt: entry.createdAt,
      }));
  },
});

export const create = mutation({
  args: {
    userId: v.id("users"),
    title: v.string(),
    username: v.string(),
    url: v.string(),
    password: v.string(),
    notes: v.string(),
    ownerNotes: v.string(),
    kind: v.optional(v.string()),
    site: v.optional(v.string()),
    shares: v.array(v.object({ userId: v.id("users"), access: shareAccess })),
  },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId);
    const title = args.title.trim();
    const password = args.password.trim();
    if (!title || !password) {
      throw new Error("Name and password are required.");
    }
    const now = Date.now();
    const kind = args.kind?.trim();
    const id = await ctx.db.insert("vaultLogins", {
      createdBy: args.userId,
      title,
      username: args.username.trim(),
      url: args.url.trim(),
      password: await encryptSecret(password),
      notes: args.notes.trim(),
      ownerNotes: args.ownerNotes.trim(),
      createdAt: now,
      updatedAt: now,
      ...(kind ? { kind } : {}),
      ...(args.site?.trim() ? { site: args.site.trim() } : {}),
    });
    const shareSummary = kind ? "" : await replaceShares(ctx, id, args.userId, args.shares);
    const namedSharesNow = shareSummary && shareSummary !== "Saved sharing with no people changes";
    await writeHistory(ctx, {
      loginId: id,
      loginTitle: title,
      actorId: args.userId,
      action: "created",
      summary: kind
        ? "Created this login on General"
        : namedSharesNow
          ? `Created this login. ${shareSummary}`
          : "Created this login as personal",
    });
    return id;
  },
});

export const update = mutation({
  args: {
    userId: v.id("users"),
    id: v.id("vaultLogins"),
    title: v.string(),
    username: v.string(),
    url: v.string(),
    password: v.string(),
    notes: v.string(),
    ownerNotes: v.optional(v.string()),
    kind: v.optional(v.string()),
    site: v.optional(v.string()),
    shares: v.optional(v.array(v.object({ userId: v.id("users"), access: shareAccess }))),
  },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId);
    const row = await ctx.db.get(args.id);
    if (!row) throw new Error("Login not found");
    const access = await accessOf(ctx, row._id, row.createdBy, args.userId);
    if (access !== "owner" && access !== "write") {
      throw new Error("You can view this login but you cannot change it.");
    }
    const title = args.title.trim();
    const password = args.password.trim();
    if (!title || !password) {
      throw new Error("Name and password are required.");
    }
    const currentPassword = await decryptSecret(row.password);
    const patch: Record<string, unknown> = {
      title,
      username: args.username.trim(),
      url: args.url.trim(),
      password: await encryptSecret(password),
      notes: args.notes.trim(),
      updatedAt: Date.now(),
    };
    if (args.kind?.trim()) patch.kind = args.kind.trim();
    if (args.site?.trim()) patch.site = args.site.trim();
    if (access === "owner" && args.ownerNotes != null) {
      patch.ownerNotes = args.ownerNotes.trim();
    }
    await ctx.db.patch(args.id, patch);
    const fieldSummary = describeFieldChanges(
      {
        title: row.title,
        username: row.username,
        url: row.url,
        password: currentPassword,
        notes: row.notes,
        ownerNotes: row.ownerNotes,
      },
      {
        title,
        username: args.username.trim(),
        url: args.url.trim(),
        password,
        notes: args.notes.trim(),
        ownerNotes: access === "owner" && args.ownerNotes != null ? args.ownerNotes.trim() : row.ownerNotes,
      },
    );
    let shareSummary = "";
    if (access === "owner" && args.shares && !row.kind) {
      shareSummary = await replaceShares(ctx, args.id, args.userId, args.shares);
    }
    const summary = shareSummary && shareSummary !== "Saved sharing with no people changes"
      ? `${fieldSummary}. ${shareSummary}`
      : fieldSummary;
    await writeHistory(ctx, {
      loginId: args.id,
      loginTitle: title,
      actorId: args.userId,
      action: "updated",
      summary,
    });
    return args.id;
  },
});

export const remove = mutation({
  args: {
    userId: v.id("users"),
    id: v.id("vaultLogins"),
  },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId);
    const row = await ctx.db.get(args.id);
    if (!row) throw new Error("Login not found");
    if (row.createdBy !== args.userId) {
      const viewer = await ctx.db.get(args.userId);
      if (!row.kind || !vaultIsAdmin(viewer)) {
        throw new Error("Only the owner can delete this login.");
      }
    }
    await writeHistory(ctx, {
      loginId: args.id,
      loginTitle: row.title,
      actorId: args.userId,
      action: "deleted",
      summary: "Deleted this login",
    });
    const shares = await sharesForLogin(ctx, args.id);
    for (const share of shares) await ctx.db.delete(share._id);
    await ctx.db.delete(args.id);
    return { success: true };
  },
});

export const importPersonal = mutation({
  args: {
    userId: v.id("users"),
    rows: v.array(
      v.object({
        title: v.string(),
        username: v.string(),
        url: v.string(),
        password: v.string(),
        notes: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId);
    const now = Date.now();
    let count = 0;
    for (const row of args.rows.slice(0, 2000)) {
      const title = row.title.trim();
      const password = row.password.trim();
      if (!title || !password) continue;
      const id = await ctx.db.insert("vaultLogins", {
        createdBy: args.userId,
        title,
        username: row.username.trim(),
        url: row.url.trim(),
        password: await encryptSecret(password),
        notes: row.notes.trim(),
        ownerNotes: "",
        createdAt: now,
        updatedAt: now,
      });
      await writeHistory(ctx, {
        loginId: id,
        loginTitle: title,
        actorId: args.userId,
        action: "created",
        summary: "Imported this login as personal",
      });
      count += 1;
    }
    return { count };
  },
});
