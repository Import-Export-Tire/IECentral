/** Temporary testing bypass for Vault TOTP. Do not enable on production Convex. */

export const VAULT_MFA_BYPASS_CODE = "000000";

export function vaultMfaBypassUi(): boolean {
  if (process.env.NEXT_PUBLIC_VAULT_MFA_BYPASS === "1") return true;
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1";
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
