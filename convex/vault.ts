import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireVaultAccess, requireVaultReset } from "./authGuards";
import { vaultCanReset, vaultGranted, vaultIsAdmin } from "../lib/vault/access";
import {
  decryptLoginSecrets,
  decryptSecret,
  encryptLoginSecrets,
  encryptSecret,
  listLoginFields,
  rewrapLoginSecrets,
  secretNeedsRewrap,
  vaultUsesDedicatedKey,
} from "../lib/vault/crypto";
import { vaultShowsOwnerNotes } from "../lib/vault/ownerNotes";
import { describeFieldChanges, describeShareChanges } from "../lib/vault/history";
import { isVaultMfaBypassCode, vaultMfaBypassServer } from "../lib/vault/bypass";
import {
  VAULT_LOCKOUT_MESSAGE,
  failedAttemptsAfterMiss,
  vaultCodesLocked,
  vaultWrongCodeMessage,
} from "../lib/vault/lockout";
import {
  shouldAuditPasswordSight,
  VAULT_FAILED_UNLOCK_WHILE_LOCKED,
  vaultFailedUnlockSummary,
  vaultLockAllSummary,
  vaultSightSummary,
} from "../lib/vault/audit";
import { currentStep, otpauthUri, verify } from "../lib/vault/totp";
import { allItems } from "../lib/vault/catalog";
import { cameraVaultRows } from "../lib/vault/cameraSheet";
import { canViewCatalogLogin, type VaultGrant } from "../lib/vault/grants";
import { catalogSections, recordCatalogEvent } from "./vaultCatalog";
import {
  dropVaultSession,
  dropVaultSessions,
  extendVaultSession,
  issueVaultSession,
  mfaFor,
  requireVaultUnlocked,
  revokeVaultAccess,
  vaultStatusUnlocked,
  writeVaultAudit,
} from "./vaultGate";

// MARK: - Helpers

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

const shareAccess = v.union(v.literal("read"), v.literal("write"));
const sessionToken = v.optional(v.string());

type AnyCtx = QueryCtx | { db: QueryCtx["db"] };
type Access = "owner" | "write" | "read";

async function requireUnlocked(ctx: QueryCtx | MutationCtx, userId: Id<"users">, token?: string) {
  return await requireVaultUnlocked(ctx, userId, token);
}

async function recordWrongCode(
  ctx: MutationCtx,
  userId: Id<"users">,
  mfa: { _id: Id<"vaultMfa">; failedAttempts?: number },
  messageFor?: (failedAttempts: number) => string,
): Promise<never> {
  const next = failedAttemptsAfterMiss(mfa.failedAttempts);
  await ctx.db.patch(mfa._id, {
    failedAttempts: next,
    unlockedUntil: 0,
  });
  await dropVaultSessions(ctx, userId);
  try {
    await writeVaultAudit(ctx, {
      actorId: userId,
      actorName: await actorName(ctx, userId),
      action: "unlock_failed",
      summary: vaultFailedUnlockSummary(next),
    });
  } catch {
    /* unpublished vaultAudit must not hide the wrong-code message */
  }
  throw new Error((messageFor ?? vaultWrongCodeMessage)(next));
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

async function rewrapLoginRow(
  ctx: MutationCtx,
  row: {
    _id: Id<"vaultLogins">;
    username: string;
    password: string;
    notes: string;
    ownerNotes: string;
  },
) {
  const { fields, changed } = await rewrapLoginSecrets({
    username: row.username,
    password: row.password,
    notes: row.notes,
    ownerNotes: row.ownerNotes,
  });
  if (!changed) return false;
  await ctx.db.patch(row._id, {
    username: fields.username,
    password: fields.password,
    notes: fields.notes,
    ownerNotes: fields.ownerNotes,
  });
  return true;
}

async function rewrapMfaSecret(
  ctx: MutationCtx,
  mfa: { _id: Id<"vaultMfa">; secret: string },
  plaintext?: string,
) {
  if (!(await secretNeedsRewrap(mfa.secret))) return false;
  const plain = plaintext ?? (await decryptSecret(mfa.secret));
  await ctx.db.patch(mfa._id, { secret: await encryptSecret(plain) });
  return true;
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
  const secrets = await listLoginFields({ username: row.username });
  return {
    id: row._id,
    createdBy: row.createdBy,
    title: row.title,
    username: secrets.username,
    url: row.url,
    password: secrets.password,
    notes: secrets.notes,
    ownerNotes: secrets.ownerNotes,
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

// MARK: - Status

export const status = query({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    try {
      const user = await requireVaultAccess(ctx, args.userId);
      const mfa = await mfaFor(ctx, args.userId);
      const codesLocked = vaultCodesLocked(mfa?.failedAttempts);
      const unlocked = await vaultStatusUnlocked(ctx, args.userId, args.sessionToken);
      return {
        access: true,
        enrolled: !!mfa,
        unlocked,
        codesLocked,
        isAdmin: vaultIsAdmin(user),
        canReset: vaultCanReset(user),
        hasDedicatedVaultKey: vaultUsesDedicatedKey(),
      };
    } catch {
      return {
        access: false,
        enrolled: false,
        unlocked: false,
        codesLocked: false,
        isAdmin: false,
        canReset: false,
        hasDedicatedVaultKey: false,
      };
    }
  },
});

export const people = query({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId, args.sessionToken);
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
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    await requireVaultReset(ctx, args.userId);
    await requireUnlocked(ctx, args.userId, args.sessionToken);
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
        codesLocked: vaultCodesLocked(row.failedAttempts),
      });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  },
});

// MARK: - Authenticator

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
      unlockedUntil: 0,
      failedAttempts: 0,
    });
    const issued = await issueVaultSession(ctx, args.userId);
    await writeVaultAudit(ctx, {
      actorId: args.userId,
      actorName: (await ctx.db.get(args.userId))?.name || "Someone",
      action: "unlock",
      summary: "Unlocked Password Vault on this browser after authenticator setup.",
    });
    return { ok: true, sessionToken: issued };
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
    if (vaultCodesLocked(mfa.failedAttempts)) {
      try {
        await writeVaultAudit(ctx, {
          actorId: args.userId,
          actorName: await actorName(ctx, args.userId),
          action: "unlock_failed",
          summary: VAULT_FAILED_UNLOCK_WHILE_LOCKED,
        });
      } catch {
        /* unpublished vaultAudit */
      }
      throw new Error(VAULT_LOCKOUT_MESSAGE);
    }
    const secret = await decryptSecret(mfa.secret);
    const step = await verifyOrBypass(secret, args.code, mfa.lastTotpStep ?? null);
    if (step == null) {
      await recordWrongCode(ctx, args.userId, mfa);
    }
    const mfaPatch: Record<string, unknown> = {
      lastTotpStep: step,
      unlockedUntil: 0,
      failedAttempts: 0,
    };
    if (await secretNeedsRewrap(mfa.secret)) {
      mfaPatch.secret = await encryptSecret(secret);
    }
    await ctx.db.patch(mfa._id, mfaPatch);
    const issued = await issueVaultSession(ctx, args.userId);
    await writeVaultAudit(ctx, {
      actorId: args.userId,
      actorName: (await ctx.db.get(args.userId))?.name || "Someone",
      action: "unlock",
      summary: "Unlocked Password Vault on this browser.",
    });
    return { ok: true, sessionToken: issued };
  },
});

// MARK: - Sessions

export const lock = mutation({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    await requireVaultAccess(ctx, args.userId);
    const mfa = await mfaFor(ctx, args.userId);
    if (mfa) {
      await ctx.db.patch(mfa._id, { unlockedUntil: 0 });
    }
    await dropVaultSession(ctx, args.userId, args.sessionToken);
    return { ok: true };
  },
});

/** Extends this browser's unlock window while the person is still using the vault. */
export const touch = mutation({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    const { session } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    await extendVaultSession(ctx, session._id);
    return { ok: true };
  },
});

/** Kill every device session. Does not reset the authenticator. */
export const lockAllSessions = mutation({
  args: {
    userId: v.id("users"),
    sessionToken,
    targetUserId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    const targetId = args.targetUserId ?? args.userId;
    if (targetId !== args.userId) {
      await requireVaultReset(ctx, args.userId);
    }
    const person = targetId === args.userId ? user : await ctx.db.get(targetId);
    if (!person) throw new Error("User not found");
    await revokeVaultAccess(ctx, targetId);
    const self = targetId === args.userId;
    try {
      await writeVaultAudit(ctx, {
        actorId: args.userId,
        actorName: user.name,
        action: "lock_all",
        targetUserId: targetId,
        targetName: person.name,
        summary: self ? vaultLockAllSummary() : vaultLockAllSummary(person.name),
      });
    } catch {
      /* unpublished vaultAudit */
    }
    return { ok: true, name: person.name };
  },
});

export const resetAuthenticator = mutation({
  args: {
    userId: v.id("users"),
    targetUserId: v.id("users"),
    sessionToken,
  },
  handler: async (ctx, args) => {
    await requireVaultReset(ctx, args.userId);
    const { user } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    const mfa = await mfaFor(ctx, args.targetUserId);
    if (!mfa) {
      throw new Error("That person does not have an authenticator set up.");
    }
    const person = await ctx.db.get(args.targetUserId);
    await ctx.db.delete(mfa._id);
    await dropVaultSessions(ctx, args.targetUserId);
    await writeVaultAudit(ctx, {
      actorId: args.userId,
      actorName: user.name,
      action: "reset_authenticator",
      targetUserId: args.targetUserId,
      targetName: person?.name || "that person",
      summary: `Reset authenticator for ${person?.name || "that person"}.`,
    });
    return { ok: true, name: person?.name || "that person" };
  },
});

/** Unlocked user confirms a live code, then gets the setup key to add another app. */
export const revealSetup = mutation({
  args: {
    userId: v.id("users"),
    code: v.string(),
    sessionToken,
  },
  handler: async (ctx, args) => {
    const { user, mfa, session } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    const secret = await decryptSecret(mfa.secret);
    const step = await verifyOrBypass(secret, args.code, mfa.lastTotpStep ?? null);
    if (step == null) {
      await recordWrongCode(ctx, args.userId, mfa);
    }
    await ctx.db.patch(mfa._id, {
      lastTotpStep: step ?? undefined,
      unlockedUntil: 0,
      failedAttempts: 0,
    });
    await extendVaultSession(ctx, session._id);
    const account = user.email || user.name || "vault";
    return { secret, uri: otpauthUri(secret, account) };
  },
});

/** Replace the enrolled authenticator after proving the old code and a code from the new app. */
export const replaceAuthenticator = mutation({
  args: {
    userId: v.id("users"),
    currentCode: v.string(),
    secret: v.string(),
    code: v.string(),
    sessionToken,
  },
  handler: async (ctx, args) => {
    const { mfa, session } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    const oldSecret = await decryptSecret(mfa.secret);
    const oldStep = await verifyOrBypass(oldSecret, args.currentCode, mfa.lastTotpStep ?? null);
    if (oldStep == null) {
      await recordWrongCode(ctx, args.userId, mfa, (n) =>
        vaultCodesLocked(n)
          ? VAULT_LOCKOUT_MESSAGE
          : "That current code was not right. Try the next one.",
      );
    }
    const secret = args.secret.replace(/ /g, "").trim().toUpperCase();
    const step = await verifyOrBypass(secret, args.code);
    if (step == null) {
      throw new Error("That new code was not right. Scan again and enter the next one.");
    }
    const now = Date.now();
    await ctx.db.patch(mfa._id, {
      secret: await encryptSecret(secret),
      enrolledAt: now,
      lastTotpStep: step,
      unlockedUntil: 0,
      failedAttempts: 0,
    });
    await extendVaultSession(ctx, session._id);
    return { ok: true };
  },
});

// MARK: - Logins

export const list = query({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId, args.sessionToken);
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
    sessionToken,
  },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId, args.sessionToken);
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

export const recordSight = mutation({
  args: {
    userId: v.id("users"),
    sessionToken,
    id: v.id("vaultLogins"),
    action: v.union(v.literal("reveal"), v.literal("copy"), v.literal("open")),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    const row = await ctx.db.get(args.id);
    if (!row) throw new Error("Login not found");
    const access = await accessOf(ctx, row._id, row.createdBy, args.userId, row);
    if (!access) throw new Error("You cannot see this login.");
    const shares = await sharesForLogin(ctx, row._id);
    if (!shouldAuditPasswordSight({ kind: row.kind, shares })) {
      return { ok: true, logged: false };
    }
    const summary = vaultSightSummary(args.action);
    await writeHistory(ctx, {
      loginId: row._id,
      loginTitle: row.title,
      actorId: args.userId,
      action: args.action,
      summary,
    });
    await writeVaultAudit(ctx, {
      actorId: args.userId,
      actorName: user.name,
      action: args.action,
      loginId: row._id,
      loginTitle: row.title,
      summary: `${summary} on ${row.title}.`,
    });
    return { ok: true, logged: true };
  },
});

// MARK: - Secrets

export const loadSecrets = mutation({
  args: {
    userId: v.id("users"),
    sessionToken,
    id: v.id("vaultLogins"),
    recordOpen: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    const row = await ctx.db.get(args.id);
    if (!row) throw new Error("Login not found");
    const access = await accessOf(ctx, row._id, row.createdBy, args.userId, row);
    if (!access) throw new Error("You cannot see this login.");
    if (args.recordOpen) {
      const shares = await sharesForLogin(ctx, row._id);
      if (shouldAuditPasswordSight({ kind: row.kind, shares })) {
        const summary = vaultSightSummary("open");
        try {
          await writeHistory(ctx, {
            loginId: row._id,
            loginTitle: row.title,
            actorId: args.userId,
            action: "open",
            summary,
          });
          await writeVaultAudit(ctx, {
            actorId: args.userId,
            actorName: user.name,
            action: "open",
            loginId: row._id,
            loginTitle: row.title,
            summary: `${summary} on ${row.title}.`,
          });
        } catch {
          /* unpublished history/audit must not block decrypt */
        }
      }
    }
    const secrets = await decryptLoginSecrets({
      username: row.username,
      password: row.password,
      notes: row.notes,
      ownerNotes: row.ownerNotes,
    });
    try {
      await rewrapLoginRow(ctx, row);
    } catch {
      /* leftover encrypt must not block opening the login */
    }
    const showOwner = vaultShowsOwnerNotes(row.kind, {
      isAdmin: vaultIsAdmin(user),
      isOwner: access === "owner",
    });
    return {
      username: secrets.username,
      password: secrets.password,
      notes: secrets.notes,
      ownerNotes: showOwner ? secrets.ownerNotes : "",
    };
  },
});

export const rewrapStoredSecrets = mutation({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    const { user } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    if (!vaultIsAdmin(user)) {
      throw new Error("Only a Password Vault admin can encrypt leftover logins.");
    }
    let logins = 0;
    let authenticators = 0;
    const rows = await ctx.db.query("vaultLogins").collect();
    for (const row of rows) {
      if (await rewrapLoginRow(ctx, row)) logins += 1;
    }
    const mfaRows = await ctx.db.query("vaultMfa").collect();
    for (const row of mfaRows) {
      if (await rewrapMfaSecret(ctx, row)) authenticators += 1;
    }
    try {
      await writeVaultAudit(ctx, {
        actorId: args.userId,
        actorName: user.name,
        action: "rewrap",
        summary: `Encrypted leftover vault fields already in the database (${logins} login${logins === 1 ? "" : "s"}, ${authenticators} authenticator${authenticators === 1 ? "" : "s"}).`,
      });
    } catch {
      /* unpublished vaultAudit */
    }
    return { logins, authenticators };
  },
});

// MARK: - Audit

export const auditLog = query({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    const { user } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    if (!vaultIsAdmin(user)) return [];
    const rows = await ctx.db.query("vaultAudit").collect();
    return rows
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 80)
      .map((row) => ({
        id: row._id,
        actorName: row.actorName,
        action: row.action,
        loginTitle: row.loginTitle || "",
        targetName: row.targetName || "",
        summary: row.summary,
        createdAt: row.createdAt,
      }));
  },
});

// MARK: - Write

export const create = mutation({
  args: {
    userId: v.id("users"),
    sessionToken,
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
    const { user } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    const title = args.title.trim();
    const password = args.password.trim();
    const kind = args.kind?.trim();
    if (!title) {
      throw new Error("Name is required.");
    }
    const now = Date.now();
    const secrets = await encryptLoginSecrets({
      username: args.username,
      password,
      notes: args.notes,
      ownerNotes: vaultShowsOwnerNotes(kind, {
        isAdmin: vaultIsAdmin(user),
        isOwner: true,
      })
        ? args.ownerNotes
        : "",
    });
    const id = await ctx.db.insert("vaultLogins", {
      createdBy: args.userId,
      title,
      username: secrets.username,
      url: args.url.trim(),
      password: secrets.password,
      notes: secrets.notes,
      ownerNotes: secrets.ownerNotes,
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
    if (kind) {
      await recordCatalogEvent(ctx, {
        action: "added",
        actorId: args.userId,
        title,
        url: args.url,
        kind,
        site: args.site?.trim(),
        loginId: id,
      });
    }
    return id;
  },
});

export const update = mutation({
  args: {
    userId: v.id("users"),
    sessionToken,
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
    const { user } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    const row = await ctx.db.get(args.id);
    if (!row) throw new Error("Login not found");
    const access = await accessOf(ctx, row._id, row.createdBy, args.userId);
    if (access !== "owner" && access !== "write") {
      throw new Error("You can view this login but you cannot change it.");
    }
    const title = args.title.trim();
    const password = args.password.trim();
    if (!title) {
      throw new Error("Name is required.");
    }
    const current = await decryptLoginSecrets({
      username: row.username,
      password: row.password,
      notes: row.notes,
      ownerNotes: row.ownerNotes,
    });
    const canEditOwnerNotes = vaultShowsOwnerNotes(row.kind, {
      isAdmin: vaultIsAdmin(user),
      isOwner: access === "owner",
    });
    const nextOwnerNotes =
      canEditOwnerNotes && args.ownerNotes != null ? args.ownerNotes : current.ownerNotes;
    const secrets = await encryptLoginSecrets({
      username: args.username,
      password,
      notes: args.notes,
      ownerNotes: nextOwnerNotes,
    });
    const patch: Record<string, unknown> = {
      title,
      username: secrets.username,
      url: args.url.trim(),
      password: secrets.password,
      notes: secrets.notes,
      updatedAt: Date.now(),
    };
    if (args.kind?.trim()) patch.kind = args.kind.trim();
    if (args.site?.trim()) patch.site = args.site.trim();
    if (canEditOwnerNotes && args.ownerNotes != null) {
      patch.ownerNotes = secrets.ownerNotes;
    }
    await ctx.db.patch(args.id, patch);
    const fieldSummary = describeFieldChanges(
      {
        title: row.title,
        username: current.username,
        url: row.url,
        password: current.password,
        notes: current.notes,
        ownerNotes: current.ownerNotes,
      },
      {
        title,
        username: args.username.trim(),
        url: args.url.trim(),
        password,
        notes: args.notes.trim(),
        ownerNotes: canEditOwnerNotes && args.ownerNotes != null ? args.ownerNotes.trim() : current.ownerNotes,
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
    sessionToken,
    id: v.id("vaultLogins"),
  },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId, args.sessionToken);
    const row = await ctx.db.get(args.id);
    if (!row) throw new Error("Login not found");
    if (row.createdBy !== args.userId) {
      const viewer = await ctx.db.get(args.userId);
      if (!row.kind || !vaultIsAdmin(viewer)) {
        throw new Error("Only the owner can delete this login.");
      }
    }
    const bits = [
      `Deleted this login`,
      row.url ? `Website ${row.url}` : "",
      row.kind ? `General slot ${row.kind}` : "",
      row.site ? `Location ${row.site}` : "",
    ].filter(Boolean);
    await writeHistory(ctx, {
      loginId: args.id,
      loginTitle: row.title,
      actorId: args.userId,
      action: "deleted",
      summary: bits.join(". "),
    });
    if (row.kind) {
      await recordCatalogEvent(ctx, {
        action: "removed",
        actorId: args.userId,
        title: row.title,
        url: row.url,
        kind: row.kind,
        site: row.site,
        loginId: args.id,
      });
    }
    const shares = await sharesForLogin(ctx, args.id);
    for (const share of shares) await ctx.db.delete(share._id);
    const hearts = await ctx.db
      .query("vaultFavorites")
      .withIndex("by_login", (q) => q.eq("loginId", args.id))
      .collect();
    for (const heart of hearts) await ctx.db.delete(heart._id);
    await ctx.db.delete(args.id);
    return { success: true };
  },
});

// MARK: - Favorites

export const favoriteIds = query({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId, args.sessionToken);
    const rows = await ctx.db
      .query("vaultFavorites")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    return rows.map((row) => row.loginId);
  },
});

export const setFavorite = mutation({
  args: {
    userId: v.id("users"),
    sessionToken,
    loginId: v.id("vaultLogins"),
    on: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireUnlocked(ctx, args.userId, args.sessionToken);
    const row = await ctx.db.get(args.loginId);
    if (!row) throw new Error("Login not found");
    const access = await accessOf(ctx, row._id, row.createdBy, args.userId, row);
    if (!access) throw new Error("You cannot see this login.");
    const existing = await ctx.db
      .query("vaultFavorites")
      .withIndex("by_user_login", (q) => q.eq("userId", args.userId).eq("loginId", args.loginId))
      .first();
    if (args.on && !existing) {
      await ctx.db.insert("vaultFavorites", {
        userId: args.userId,
        loginId: args.loginId,
        createdAt: Date.now(),
      });
    }
    if (!args.on && existing) await ctx.db.delete(existing._id);
    return { on: args.on };
  },
});

// MARK: - Import

export const importPersonal = mutation({
  args: {
    userId: v.id("users"),
    sessionToken,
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
    await requireUnlocked(ctx, args.userId, args.sessionToken);
    const now = Date.now();
    let count = 0;
    for (const row of args.rows.slice(0, 2000)) {
      const title = row.title.trim();
      const password = row.password.trim();
      if (!title || !password) continue;
      const secrets = await encryptLoginSecrets({
        username: row.username,
        password,
        notes: row.notes,
        ownerNotes: "",
      });
      const id = await ctx.db.insert("vaultLogins", {
        createdBy: args.userId,
        title,
        username: secrets.username,
        url: row.url.trim(),
        password: secrets.password,
        notes: secrets.notes,
        ownerNotes: secrets.ownerNotes,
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

export const importCameraSheet = mutation({
  args: { userId: v.id("users"), sessionToken },
  handler: async (ctx, args) => {
    const { user } = await requireUnlocked(ctx, args.userId, args.sessionToken);
    if (!vaultIsAdmin(user)) {
      throw new Error("Only a Password Vault admin can import camera logins.");
    }
    const now = Date.now();
    let inserted = 0;
    let skipped = 0;
    for (const row of cameraVaultRows()) {
      const existing = await ctx.db
        .query("vaultLogins")
        .withIndex("by_kind_site", (q) => q.eq("kind", row.kind).eq("site", row.site))
        .first();
      if (existing) {
        skipped += 1;
        continue;
      }
      const secrets = await encryptLoginSecrets({
        username: row.username,
        password: row.password,
        notes: row.notes,
        ownerNotes: "",
      });
      const id = await ctx.db.insert("vaultLogins", {
        createdBy: args.userId,
        title: row.title,
        username: secrets.username,
        url: row.url,
        password: secrets.password,
        notes: secrets.notes,
        ownerNotes: secrets.ownerNotes,
        kind: row.kind,
        site: row.site,
        createdAt: now,
        updatedAt: now,
      });
      await writeHistory(ctx, {
        loginId: id,
        loginTitle: row.title,
        actorId: args.userId,
        action: "created",
        summary: "Imported from the camera systems sheet",
      });
      inserted += 1;
    }
    return { inserted, skipped };
  },
});
