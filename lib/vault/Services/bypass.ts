/** Temporary testing bypass for Vault TOTP. Do not enable on production Convex. */

export const VAULT_MFA_BYPASS_CODE = "000000";

export function vaultLocalHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1";
}

export function vaultMfaBypassUi(): boolean {
  if (process.env.NEXT_PUBLIC_VAULT_MFA_BYPASS === "1") return true;
  return vaultLocalHost();
}

export function vaultMfaBypassServer(): boolean {
  return process.env.VAULT_MFA_BYPASS === "1";
}

export function isVaultMfaBypassCode(code: string): boolean {
  return String(code || "").replace(/\D/g, "") === VAULT_MFA_BYPASS_CODE;
}

function storageKey(userId: string) {
  return `iecentral-vault-test-secret:${userId}`;
}

export function rememberVaultTestSecret(userId: string, secret: string) {
  const value = secret.replace(/ /g, "").trim();
  try {
    localStorage.setItem(storageKey(userId), value);
  } catch {
    /* ignore quota / private mode */
  }
  try {
    sessionStorage.setItem(storageKey(userId), value);
  } catch {
    /* ignore */
  }
}

export function vaultTestSecret(userId: string): string | null {
  try {
    return localStorage.getItem(storageKey(userId)) || sessionStorage.getItem(storageKey(userId));
  } catch {
    return null;
  }
}

export function forgetVaultTestSecret(userId: string) {
  try {
    localStorage.removeItem(storageKey(userId));
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.removeItem(storageKey(userId));
  } catch {
    /* ignore */
  }
}

/** Convex logs failed mutations to console.error; Next.js turns that into the red overlay. */
export async function quietVaultTestCall<T>(fn: () => Promise<T>): Promise<T> {
  const error = console.error;
  const warn = console.warn;
  const hush = (...args: unknown[]) => {
    const text = args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(" ");
    if (/\[CONVEX [A-Z]\(vault/i.test(text) || /Password Vault is locked/i.test(text)) return;
    error.apply(console, args);
  };
  console.error = hush as typeof console.error;
  console.warn = hush as typeof console.warn;
  try {
    return await fn();
  } finally {
    console.error = error;
    console.warn = warn;
  }
}

export function vaultClientError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : "";
  if (!raw) return fallback;
  const uncaught = raw.match(/Uncaught Error:\s*(.+?)(?:\n|$)/i);
  if (uncaught?.[1]) {
    const extracted = uncaught[1].trim();
    if (extracted && !/^Server Error/i.test(extracted)) return extracted;
  }
  const cleaned = raw
    .replace(/^\[CONVEX[^\]]*\]\s*/i, "")
    .replace(/^\[Request ID:[^\]]*\]\s*/i, "")
    .trim();
  const first = cleaned.split("\n")[0]?.trim() || "";
  if (!first || /Server Error/i.test(first) || /Called by client/i.test(first)) {
    return fallback;
  }
  return first;
}
