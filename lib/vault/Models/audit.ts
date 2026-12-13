import { VAULT_MAX_FAILED_CODES, vaultCodesLocked } from "./lockout";

/** Show/copy/open of a password is audited for General and Shared, never Personal. */
export function shouldAuditPasswordSight(item: {
  kind?: string;
  shares?: { length: number } | unknown[];
}): boolean {
  if (item.kind) return true;
  return Array.isArray(item.shares) && item.shares.length > 0;
}

export type VaultSightAction = "reveal" | "copy" | "open";

export function vaultSightSummary(action: VaultSightAction): string {
  if (action === "copy") return "Copied the password";
  if (action === "open") return "Opened this login";
  return "Showed the password";
}

/** Failed TOTP. Never pass the code into this — the log must not store it. */
export function vaultFailedUnlockSummary(failedAttempts: number): string {
  if (vaultCodesLocked(failedAttempts)) {
    return "Entered a wrong authenticator code. Authenticator is locked until a Vault admin resets it.";
  }
  const left = VAULT_MAX_FAILED_CODES - failedAttempts;
  return `Entered a wrong authenticator code. ${left} ${left === 1 ? "try" : "tries"} left.`;
}

export const VAULT_FAILED_UNLOCK_WHILE_LOCKED =
  "Tried to unlock Password Vault while the authenticator is locked.";

export function vaultLockAllSummary(targetName?: string): string {
  const who = targetName?.trim();
  if (!who) return "Locked Password Vault on every browser.";
  return `Locked Password Vault on every browser for ${who}.`;
}
