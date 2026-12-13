/**
 * Vault access: Users → Edit → Feature Permissions.
 *
 * Three options on that screen: Admin, Basic, None.
 * Stored as menu.vault (open the Vault) and vault.admin (edit General, reset authenticators).
 * Basic users all see the same company catalog. Personal and Shared stay person to person.
 *
 * Connor Hill, Cassady Harris, and Terry Myers are Vault admins by default.
 * Everyone else is Basic unless a Vault admin sets them to None.
 */

export const VAULT_PERMISSION = "menu.vault";
export const VAULT_ADMIN_PERMISSION = "vault.admin";

export const VAULT_ACCESS_LEVELS = ["admin", "basic", "none"] as const;
export type VaultAccessLevel = (typeof VAULT_ACCESS_LEVELS)[number];

export const VAULT_ACCESS_LABELS: Record<VaultAccessLevel, string> = {
  admin: "Admin",
  basic: "Basic",
  none: "None",
};

export type VaultAccessUser = {
  role?: string | null;
  email?: string | null;
  name?: string | null;
  permissionOverrides?: Record<string, boolean> | null;
};

const ADMIN_EMAILS = new Set([
  "chill@ietires.com",
  "connor@ietires.com",
  "techsupport@ietires.com",
  "cass@ietires.com",
  "cassandra@ietires.com",
  "charris@ietires.com",
  "ar@ietires.com",
  "terry@ietires.com",
]);

const ADMIN_NAMES = new Set([
  "connor hill",
  "cassady harris",
  "cassandra harris",
  "cass harris",
  "cass",
  "terry myers",
]);

/** Company catalog logins are shared with Cass and Terry, not every Vault user. */
const COMPANY_SHARE_EMAILS = new Set([
  "cass@ietires.com",
  "cassandra@ietires.com",
  "charris@ietires.com",
  "ar@ietires.com",
  "terry@ietires.com",
]);

const COMPANY_SHARE_NAMES = new Set([
  "cassady harris",
  "cassandra harris",
  "cass harris",
  "cass",
  "terry myers",
]);

function overrideOf(user: VaultAccessUser | null | undefined, key: string): boolean | undefined {
  const overrides = user?.permissionOverrides;
  if (!overrides || !(key in overrides)) return undefined;
  return overrides[key] === true;
}

export function vaultAdminIdentityDefault(user: VaultAccessUser | null | undefined): boolean {
  if (!user) return false;
  const email = (user.email || "").trim().toLowerCase();
  if (email && ADMIN_EMAILS.has(email)) return true;
  const name = (user.name || "").trim().toLowerCase().replace(/\s+/g, " ");
  return ADMIN_NAMES.has(name);
}

/** Role default for opening the Vault. Basic unless a Vault admin sets None. */
export function vaultRoleDefault(_role?: string | null): boolean {
  return true;
}

export function vaultMenuDefault(user: VaultAccessUser | null | undefined): boolean {
  return Boolean(user);
}

export function vaultAdminDefault(user: VaultAccessUser | null | undefined): boolean {
  return vaultAdminIdentityDefault(user);
}

export function vaultGranted(user: VaultAccessUser | null | undefined): boolean {
  if (!user) return false;
  if (vaultIsAdmin(user)) return true;
  const open = overrideOf(user, VAULT_PERMISSION);
  if (open !== undefined) return open;
  return vaultMenuDefault(user);
}

export function vaultIsAdmin(user: VaultAccessUser | null | undefined): boolean {
  if (!user) return false;
  const admin = overrideOf(user, VAULT_ADMIN_PERMISSION);
  if (admin !== undefined) return admin;
  return vaultAdminDefault(user);
}

/** Vault admins can reset someone else's authenticator. */
export function vaultCanReset(user: VaultAccessUser | null | undefined): boolean {
  return vaultGranted(user) && vaultIsAdmin(user);
}

export function vaultAccessLevel(user: VaultAccessUser | null | undefined): VaultAccessLevel {
  if (vaultIsAdmin(user)) return "admin";
  if (vaultGranted(user)) return "basic";
  return "none";
}

export type VaultSessionUser = VaultAccessUser & { isActive?: boolean };

/** Deactivate or None must drop every device session immediately, not wait out the five-minute timer. */
export function shouldRevokeVaultSessions(before: VaultSessionUser, after: VaultSessionUser): boolean {
  const lostAccount = after.isActive === false && before.isActive !== false;
  const lostVault = vaultAccessLevel(after) === "none" && vaultAccessLevel(before) !== "none";
  return lostAccount || lostVault;
}

export function vaultAccessDefault(user: VaultAccessUser | null | undefined): VaultAccessLevel {
  if (!user) return "none";
  return vaultAccessLevel({ role: user.role, email: user.email, name: user.name });
}

export function vaultAccessIsOverridden(user: VaultAccessUser | null | undefined): boolean {
  const overrides = user?.permissionOverrides;
  if (!overrides) return false;
  return VAULT_PERMISSION in overrides || VAULT_ADMIN_PERMISSION in overrides;
}

export function isVaultFeaturePermission(key: string): boolean {
  return key === VAULT_PERMISSION || key === VAULT_ADMIN_PERMISSION;
}

/** Map Admin / Basic / None onto the two Feature Permissions keys. */
export function applyVaultAccessLevel(
  overrides: Record<string, boolean>,
  defaults: { menu: boolean; admin: boolean },
  level: VaultAccessLevel,
): Record<string, boolean> {
  const next = { ...overrides };
  const wantMenu = level !== "none";
  const wantAdmin = level === "admin";
  if (wantMenu === defaults.menu) delete next[VAULT_PERMISSION];
  else next[VAULT_PERMISSION] = wantMenu;
  if (wantAdmin === defaults.admin) delete next[VAULT_ADMIN_PERMISSION];
  else next[VAULT_ADMIN_PERMISSION] = wantAdmin;
  return next;
}

export function vaultCompanyShareDefault(user: VaultAccessUser | null | undefined): boolean {
  if (!user) return false;
  const email = (user.email || "").trim().toLowerCase();
  if (email && COMPANY_SHARE_EMAILS.has(email)) return true;
  const name = (user.name || "").trim().toLowerCase().replace(/\s+/g, " ");
  return COMPANY_SHARE_NAMES.has(name);
}

export function companySharePeople<T extends VaultAccessUser>(people: T[]): T[] {
  return people.filter((person) => vaultCompanyShareDefault(person));
}
