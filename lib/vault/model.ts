import type { Id } from "@/convex/_generated/dataModel";

export type Scope = "general" | "personal" | "shared";
export type VaultAccess = "owner" | "write" | "read";

export type VaultShare = {
  userId: Id<"users">;
  name: string;
  email: string;
  access: "read" | "write";
};

export type VaultLogin = {
  id: Id<"vaultLogins">;
  title: string;
  username: string;
  url: string;
  password: string;
  notes: string;
  ownerNotes: string;
  ownerName: string;
  mine: boolean;
  kind?: string;
  site?: string;
  access: VaultAccess;
  shares: VaultShare[];
  createdBy: Id<"users">;
  createdAt: number;
  updatedAt: number;
};

export function isCatalogLogin(item: Pick<VaultLogin, "kind">): boolean {
  return Boolean(item.kind);
}

export function isPersonal(item: Pick<VaultLogin, "access" | "shares" | "mine" | "kind">): boolean {
  const mine = item.mine ?? item.access === "owner";
  return mine && item.access === "owner" && item.shares.length === 0 && !isCatalogLogin(item);
}

/** Named people besides the owner. Catalog / General logins never count as Shared. */
export function isShared(item: Pick<VaultLogin, "shares" | "kind">): boolean {
  return !isCatalogLogin(item) && item.shares.length > 0;
}

export function scopeOf(item: Pick<VaultLogin, "shares" | "kind">): Scope {
  if (isCatalogLogin(item)) return "general";
  return isShared(item) ? "shared" : "personal";
}

/** Owner, named share, or a General catalog login the server already allowed. */
export function viewerCanSee(
  item: Pick<VaultLogin, "mine" | "access" | "shares" | "kind">,
  userId?: string | null,
): boolean {
  if (item.mine || item.access === "owner") return true;
  if (!userId) return false;
  if (item.shares.some((row) => row.userId === userId)) return true;
  return isCatalogLogin(item) && (item.access === "read" || item.access === "write");
}

export function filterLogins(items: VaultLogin[], scope: Scope, query: string): VaultLogin[] {
  const needle = query.trim().toLowerCase();
  return items
    .filter((item) => {
      if (scope === "general") return false;
      if (isCatalogLogin(item)) return false;
      if (scope === "personal") return isPersonal(item);
      if (scope === "shared") return isShared(item);
      return true;
    })
    .filter((item) => {
      if (!needle) return true;
      const hay = `${item.title} ${item.username} ${item.url} ${item.kind || ""} ${item.site || ""}`.toLowerCase();
      return hay.includes(needle);
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function generatePassword(length = 22): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_=+";
  const buf = new Uint32Array(length);
  crypto.getRandomValues(buf);
  let out = "";
  for (const n of buf) out += chars[n % chars.length];
  return out;
}

export function passwordStrength(value: string): string {
  if (!value) return "";
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z\d]/].filter((r) => r.test(value)).length;
  const score = Math.min(4, Math.floor(value.length / 5) + classes - 1);
  return `${["Very weak", "Weak", "Okay", "Strong", "Very strong"][Math.max(0, score)]} · ${value.length} characters`;
}

export function hostOf(url: string): string {
  const raw = String(url || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw.includes("://") ? raw : `https://${raw}`);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
