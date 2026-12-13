/**
 * Server-side permission guards for Convex mutations and actions.
 *
 * The IECentral auth model is "userId-arg-based": clients pass a
 * `requestingUserId` to the mutation, and the handler is responsible
 * for verifying the calling user actually has permission. There is no
 * `ctx.auth.getUserIdentity()` — Convex's built-in auth isn't wired up.
 *
 * Use these helpers at the top of every privileged handler:
 *
 *     export const someMutation = mutation({
 *       args: { ...realArgs, requestingUserId: v.id("users") },
 *       handler: async (ctx, args) => {
 *         await requireAdmin(ctx, args.requestingUserId);
 *         // ...real work...
 *       },
 *     });
 *
 * They throw a plain Error on failure so the client sees a clear
 * "Unauthorized" message instead of a silent no-op.
 */

import { canMutateScannerFleet } from "../lib/scanners/access";
import { vaultCanReset, vaultGranted } from "../lib/vault/access";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

const ADMIN_ROLES = new Set(["super_admin", "admin"]);
const PERSONNEL_MANAGER_ROLES = new Set([
  "super_admin",
  "admin",
  "warehouse_director",
  "department_manager",
  "warehouse_manager",
]);

type AnyCtx = QueryCtx | { db: QueryCtx["db"] };

/**
 * Throws unless the requesting user exists, is active, and has an
 * admin or super_admin role. Use for user-management mutations,
 * destructive admin actions, and anything that should be locked to
 * the top tier.
 */
export async function requireAdmin(
  ctx: AnyCtx,
  requestingUserId: Id<"users">,
): Promise<void> {
  const user = await ctx.db.get(requestingUserId);
  if (!user) {
    throw new Error("Unauthorized: requesting user not found");
  }
  if (user.isActive === false) {
    throw new Error("Unauthorized: account is inactive");
  }
  if (!ADMIN_ROLES.has(user.role)) {
    throw new Error(
      `Unauthorized: this action requires an admin role (you are ${user.role})`,
    );
  }
}

/**
 * Throws unless the requesting user exists, is active, and has the override-only
 * `menu.training` permission. Training is not granted by any role tier — only by an
 * explicit per-user permissionOverrides["menu.training"] === true.
 */
export async function requireTrainingAccess(
  ctx: AnyCtx,
  requestingUserId: Id<"users">,
): Promise<void> {
  const user = await ctx.db.get(requestingUserId);
  if (!user) throw new Error("Unauthorized: requesting user not found");
  if (user.isActive === false) throw new Error("Unauthorized: account is inactive");
  const overrides = (user.permissionOverrides ?? {}) as Record<string, boolean>;
  if (user.role !== "super_admin" && overrides["menu.training"] !== true) {
    throw new Error("Unauthorized: training access is not granted for this account");
  }
}

/**
 * Throws unless the requesting user has a role that can manage
 * personnel records (super_admin, admin, warehouse_director,
 * department_manager, warehouse_manager). Mirrors the
 * `canManagePersonnel` check in app/auth-context.tsx so server and
 * client stay in sync.
 */
export async function requireManagePersonnel(
  ctx: AnyCtx,
  requestingUserId: Id<"users">,
): Promise<void> {
  const user = await ctx.db.get(requestingUserId);
  if (!user) {
    throw new Error("Unauthorized: requesting user not found");
  }
  if (user.isActive === false) {
    throw new Error("Unauthorized: account is inactive");
  }
  if (!PERSONNEL_MANAGER_ROLES.has(user.role)) {
    throw new Error(
      `Unauthorized: this action requires personnel-management privileges (you are ${user.role})`,
    );
  }
}

/**
 * Throws unless the requesting user IS the owner of the resource, OR
 * has a personnel-management role. Use for resources that are
 * user-owned (calendar events, expense report drafts, etc.) but
 * should be admin-overridable.
 */
export async function requireSelfOrManager(
  ctx: AnyCtx,
  requestingUserId: Id<"users">,
  ownerUserId: Id<"users"> | null | undefined,
): Promise<void> {
  if (ownerUserId && requestingUserId === ownerUserId) {
    // Even self-actors must be a real, active user.
    const user = await ctx.db.get(requestingUserId);
    if (!user || user.isActive === false) {
      throw new Error("Unauthorized: account is inactive");
    }
    return;
  }
  // Not the owner — fall back to manager check.
  await requireManagePersonnel(ctx, requestingUserId);
}

/**
 * Throws unless the requesting user exists, is active, and has one of
 * the specified roles. Use when the action requires a specific role
 * or a small set (e.g. "super_admin" only for destructive cleanup).
 */
export async function requireRole(
  ctx: AnyCtx,
  requestingUserId: Id<"users">,
  allowedRoles: readonly string[],
): Promise<void> {
  const user = await ctx.db.get(requestingUserId);
  if (!user) {
    throw new Error("Unauthorized: requesting user not found");
  }
  if (user.isActive === false) {
    throw new Error("Unauthorized: account is inactive");
  }
  if (!allowedRoles.includes(user.role)) {
    throw new Error(
      `Unauthorized: this action requires one of [${allowedRoles.join(", ")}] (you are ${user.role})`,
    );
  }
}

/**
 * Role → tier map. MUST stay in sync with `getTier` in `lib/permissions.ts`
 * (the client side that drives `<Protected minTier=...>`).
 */
const ROLE_TIER: Record<string, number> = {
  super_admin: 5,
  admin: 4,
  warehouse_director: 3,
  warehouse_manager: 2,
  office_manager: 2,
  retail_manager: 2,
  retail_store_manager: 2,
  department_manager: 1,
  shift_lead: 1,
  retail_associate: 1,
  member: 0,
  employee: 0,
};

/** Non-throwing tier lookup for a role (0 if unknown). */
export function tierOf(role: string): number {
  return ROLE_TIER[role] ?? 0;
}

/**
 * Scanner Fleet writes. Feature permission equipment.scannerFleet (Users →
 * Edit → Feature Permissions) plus Assigned locations on that screen.
 */
export async function requireScannerFleetManage(
  ctx: AnyCtx,
  requestingUserId: Id<"users">,
  locationId: Id<"locations">,
): Promise<void> {
  const user = await ctx.db.get(requestingUserId);
  if (!user) {
    throw new Error("Unauthorized: requesting user not found");
  }
  if (user.isActive === false) {
    throw new Error("Unauthorized: account is inactive");
  }
  const result = canMutateScannerFleet({
    user: {
      role: user.role,
      managedLocationIds: user.managedLocationIds,
      permissionOverrides: user.permissionOverrides,
    },
    site: locationId,
  });
  if (!result.ok) {
    throw new Error(result.reason);
  }
}

/**
 * Throws unless the requesting user is active and at or above `minTier`.
 * Use to match a page's `<Protected minTier={n}>` gate on the server so a
 * query/mutation can't be called by lower-tier users (or anonymously).
 */
export async function requireMinTier(
  ctx: AnyCtx,
  requestingUserId: Id<"users">,
  minTier: number,
): Promise<void> {
  const user = await ctx.db.get(requestingUserId);
  if (!user) {
    throw new Error("Unauthorized: requesting user not found");
  }
  if (user.isActive === false) {
    throw new Error("Unauthorized: account is inactive");
  }
  const tier = ROLE_TIER[user.role] ?? 0;
  if (tier < minTier) {
    throw new Error(
      `Unauthorized: this action requires tier ${minTier}+ (you are ${user.role}, tier ${tier})`,
    );
  }
}

/**
 * Throws unless the requesting user has Password Vault (Basic/Admin, or Users override).
 */
export async function requireVaultAccess(
  ctx: AnyCtx,
  requestingUserId: Id<"users">,
) {
  const user = await ctx.db.get(requestingUserId);
  if (!user) {
    throw new Error("Unauthorized: requesting user not found");
  }
  if (user.isActive === false) {
    throw new Error("Unauthorized: account is inactive");
  }
  if (!vaultGranted(user)) {
    throw new Error("Unauthorized: Vault access is not granted for this account");
  }
  return user;
}

/**
 * Throws unless the requesting user can reset another person's authenticator.
 */
export async function requireVaultReset(
  ctx: AnyCtx,
  requestingUserId: Id<"users">,
) {
  const user = await requireVaultAccess(ctx, requestingUserId);
  if (!vaultCanReset(user)) {
    throw new Error("Unauthorized: resetting authenticators requires admin Vault access");
  }
  return user;
}
