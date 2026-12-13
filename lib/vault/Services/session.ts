import { vaultCodesLocked } from "../Models/lockout";

/** Unlock and idle use the same window so the UI cannot outlive the server. */
export const VAULT_UNLOCK_MS = 5 * 60 * 1000;
export const VAULT_IDLE_COUNTDOWN_SEC = 30;
export const VAULT_IDLE_WARN_MS = VAULT_UNLOCK_MS - VAULT_IDLE_COUNTDOWN_SEC * 1000;
export const VAULT_IDLE_LOCK_ANIM_MS = 520;
export const VAULT_MAX_DEVICE_SESSIONS = 8;

export function newVaultSessionToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hashVaultSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token.trim()));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function vaultSessionOpen(
  mfa: { unlockedUntil?: number; failedAttempts?: number } | null | undefined,
  now = Date.now(),
): boolean {
  if (!mfa) return false;
  if (vaultCodesLocked(mfa.failedAttempts)) return false;
  return (mfa.unlockedUntil ?? 0) > now;
}

export function vaultDeviceSessionOpen(
  session: { expiresAt?: number } | null | undefined,
  mfa: { failedAttempts?: number } | null | undefined,
  now = Date.now(),
): boolean {
  if (!session) return false;
  if (vaultCodesLocked(mfa?.failedAttempts)) return false;
  return (session.expiresAt ?? 0) > now;
}
