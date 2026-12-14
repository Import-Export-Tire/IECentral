/**
 * Vault access: Users → Edit → Feature Permissions.
 *
 * menu.vault — open the Vault. Create your own Personal and Shared logins.
 * General shows company sections you are granted. Shared is person to person.
 * vault.admin — create/edit/delete General sections, pick who sees each section or location, reset authenticators.
 *
 * Connor Hill, Cassady Harris, and Terry Myers are Vault admins by default.
 * Turn Vault Admin on or off for anyone on the Users page.
 */

export const VAULT_PERMISSION = "menu.vault";
export const VAULT_ADMIN_PERMISSION = "vault.admin";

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

function roleTier(role?: string | null): number {
  switch (role) {
    case "super_admin":
      return 5;
    case "admin":
      return 4;
    case "warehouse_director":
      return 3;
    case "warehouse_manager":
    case "office_manager":
    case "retail_manager":
    case "retail_store_manager":
      return 2;
    case "department_manager":
    case "shift_lead":
    case "retail_associate":
      return 1;
    default:
      return 0;
  }
}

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

/** Role default for the Feature Permissions row. Super admin can open the Vault. */
export function vaultRoleDefault(role?: string | null): boolean {
  return roleTier(role) >= 5;
}

export function vaultMenuDefault(user: VaultAccessUser | null | undefined): boolean {
  if (!user) return false;
  return vaultRoleDefault(user.role) || vaultAdminIdentityDefault(user);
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
