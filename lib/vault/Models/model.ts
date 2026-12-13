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

export { vaultShowsOwnerNotes } from "./ownerNotes";

function sharesOf(item: Pick<VaultLogin, "shares">): VaultShare[] {
  return item.shares ?? [];
}

export function isPersonal(item: Pick<VaultLogin, "access" | "shares" | "mine" | "kind">): boolean {
  const mine = item.mine ?? item.access === "owner";
  return mine && item.access === "owner" && sharesOf(item).length === 0 && !isCatalogLogin(item);
}

/** Named people besides the owner. Catalog / General logins never count as Shared. */
export function isShared(item: Pick<VaultLogin, "shares" | "kind">): boolean {
  return !isCatalogLogin(item) && sharesOf(item).length > 0;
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
  if (sharesOf(item).some((row) => row.userId === userId)) return true;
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
      const hay = `${item.title} ${item.url} ${item.kind || ""} ${item.site || ""}`.toLowerCase();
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

function sampleToken(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(1000 + (buf[0] % 9000));
}

/** Fake values for localhost Add login testing. Does not save until you press Save. */
export function sampleLoginDraft(opts?: {
  title?: string;
  url?: string;
  people?: { id: Id<"users">; name: string; email: string }[];
  requireShares?: boolean;
  ownerNotes?: boolean;
}): {
  title: string;
  username: string;
  url: string;
  password: string;
  notes: string;
  ownerNotes: string;
  shares: VaultShare[];
} {
  const n = sampleToken();
  const base = opts?.title?.trim() || "Test login";
  const person = opts?.requireShares ? opts.people?.[0] : undefined;
  return {
    title: opts?.title?.trim() ? base : `${base} ${n}`,
    username: `vault.test.${n}@example.com`,
    url: opts?.url?.trim() || "https://example.com/login",
    password: generatePassword(),
    notes: `Sample data for testing (${n}).`,
    ownerNotes: opts?.ownerNotes ? `Owner sample ${n}.` : "",
    shares: person
      ? [{ userId: person.id, name: person.name, email: person.email, access: "read" }]
      : [],
  };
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

/** Bold row label: typed/saved name, else the catalog slot name. */
export function rowHeading(name: string | undefined, fallback: string) {
  return name?.trim() || fallback;
}

/** Computer rows keep "Computer X" bold; the typed name sits in the meta slot. */
export function computerListMeta(name: string | undefined, slotLabel: string, empty = "Add login") {
  const value = name?.trim() ?? "";
  if (!value) return empty;
  if (value.toLowerCase() === slotLabel.trim().toLowerCase()) return "";
  return value;
}

function sameLabel(a: string, b: string) {
  return a.trim().toLowerCase().replace(/^www\./, "") === b.trim().toLowerCase().replace(/^www\./, "");
}

const rememberedUsernames = new Map<string, string>();

export function rememberLoginUsername(id: string, username: string) {
  const value = username.trim();
  if (value) rememberedUsernames.set(id, value);
}

function displayUsername(id: string | undefined, username?: string) {
  const live = username?.trim() || "";
  if (live) return live;
  return (id && rememberedUsernames.get(id)) || "";
}

function websiteHost(url?: string) {
  const value = url?.trim() || "";
  if (!value) return "";
  return hostOf(value) || value;
}

/**
 * Personal / Shared subtitle: username or email, then the website.
 * Never show "No username".
 */
export function loginListMeta(
  fields: { id?: string; username?: string; url?: string },
  saved?: boolean,
) {
  const username = displayUsername(fields.id, fields.username);
  if (username) return username;
  const host = websiteHost(fields.url);
  if (host) return host;
  return saved ? "" : "Add login";
}

export function draftRowMeta(draft: { title?: string; username: string; url: string }, saved?: boolean) {
  const user = draft.username.trim();
  const host = websiteHost(draft.url);
  const title = draft.title?.trim() || "";
  const extraHost = host && title && sameLabel(host, title) ? "" : host;
  if (user) return [user, extraHost].filter(Boolean).join(" · ");
  if (host) return host;
  return saved ? "" : "Add login";
}

export function usernameRowMeta(username: string | undefined, saved?: boolean) {
  return loginListMeta({ username }, saved);
}

export function closedLoginMeta(item: { id?: string; username?: string; url?: string }) {
  return loginListMeta(item, true);
}
