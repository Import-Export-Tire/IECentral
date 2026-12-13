import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { requireVaultAccess } from "./authGuards";
import { VAULT_LOCKOUT_MESSAGE, vaultCodesLocked } from "../lib/vault/lockout";
import {
  VAULT_MAX_DEVICE_SESSIONS,
  VAULT_UNLOCK_MS,
  hashVaultSessionToken,
  newVaultSessionToken,
  vaultDeviceSessionOpen,
} from "../lib/vault/session";

type AnyCtx = QueryCtx | MutationCtx;

export async function mfaFor(ctx: AnyCtx, userId: Id<"users">) {
  return await ctx.db
    .query("vaultMfa")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
}

export async function vaultSessionFor(ctx: AnyCtx, userId: Id<"users">, sessionToken?: string) {
  const raw = sessionToken?.trim() || "";
  if (!raw) return null;
  const tokenHash = await hashVaultSessionToken(raw);
  const row = await ctx.db
    .query("vaultSessions")
    .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
    .first();
  if (!row || row.userId !== userId) return null;
  if (row.expiresAt <= Date.now()) return null;
  return row;
}

export async function dropVaultSessions(ctx: MutationCtx, userId: Id<"users">) {
  const rows = await ctx.db
    .query("vaultSessions")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  for (const row of rows) await ctx.db.delete(row._id);
}

export async function dropVaultSession(ctx: MutationCtx, userId: Id<"users">, sessionToken?: string) {
  const row = await vaultSessionFor(ctx, userId, sessionToken);
  if (row) await ctx.db.delete(row._id);
}

/** Deactivate / None / authenticator reset: kill every device, not just this browser. */
export async function revokeVaultAccess(ctx: MutationCtx, userId: Id<"users">) {
  try {
    await dropVaultSessions(ctx, userId);
  } catch {
    // vaultSessions is unpublished until Connor publishes this clone.
  }
  try {
    const mfa = await mfaFor(ctx, userId);
    if (mfa) await ctx.db.patch(mfa._id, { unlockedUntil: 0 });
  } catch {
    /* MFA row is optional */
  }
}

export async function issueVaultSession(ctx: MutationCtx, userId: Id<"users">): Promise<string> {
  const token = newVaultSessionToken();
  const now = Date.now();
  await ctx.db.insert("vaultSessions", {
    userId,
    tokenHash: await hashVaultSessionToken(token),
    expiresAt: now + VAULT_UNLOCK_MS,
    createdAt: now,
  });
  const rows = await ctx.db
    .query("vaultSessions")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  rows.sort((a, b) => a.createdAt - b.createdAt);
  while (rows.length > VAULT_MAX_DEVICE_SESSIONS) {
    const oldest = rows.shift();
    if (oldest) await ctx.db.delete(oldest._id);
  }
  return token;
}

export async function extendVaultSession(ctx: MutationCtx, sessionId: Id<"vaultSessions">) {
  await ctx.db.patch(sessionId, { expiresAt: Date.now() + VAULT_UNLOCK_MS });
}

export async function writeVaultAudit(
  ctx: MutationCtx,
  args: {
    actorId: Id<"users">;
    actorName: string;
    action: string;
    summary: string;
    loginId?: Id<"vaultLogins">;
    loginTitle?: string;
    targetUserId?: Id<"users">;
    targetName?: string;
  },
) {
  await ctx.db.insert("vaultAudit", {
    actorId: args.actorId,
    actorName: args.actorName,
    action: args.action,
    summary: args.summary,
    createdAt: Date.now(),
    ...(args.loginId ? { loginId: args.loginId } : {}),
    ...(args.loginTitle ? { loginTitle: args.loginTitle } : {}),
    ...(args.targetUserId ? { targetUserId: args.targetUserId } : {}),
    ...(args.targetName ? { targetName: args.targetName } : {}),
  });
}

export async function requireVaultUnlocked(ctx: AnyCtx, userId: Id<"users">, sessionToken?: string) {
  const user = await requireVaultAccess(ctx, userId);
  const mfa = await mfaFor(ctx, userId);
  if (vaultCodesLocked(mfa?.failedAttempts)) {
    throw new Error(VAULT_LOCKOUT_MESSAGE);
  }
  const session = await vaultSessionFor(ctx, userId, sessionToken);
  if (!mfa || !session || !vaultDeviceSessionOpen(session, mfa)) {
    throw new Error("Password Vault is locked");
  }
  return { user, mfa, session };
}

export async function vaultStatusUnlocked(ctx: AnyCtx, userId: Id<"users">, sessionToken?: string) {
  const mfa = await mfaFor(ctx, userId);
  if (vaultCodesLocked(mfa?.failedAttempts)) return false;
  const session = await vaultSessionFor(ctx, userId, sessionToken);
  return vaultDeviceSessionOpen(session, mfa);
}
