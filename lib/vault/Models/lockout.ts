export const VAULT_MAX_FAILED_CODES = 5;

export const VAULT_LOCKOUT_MESSAGE =
  "Too many wrong codes. Ask a Password Vault admin to reset your authenticator.";

export function failedAttemptsAfterMiss(current: number | undefined): number {
  return Math.min((current ?? 0) + 1, VAULT_MAX_FAILED_CODES);
}

export function vaultCodesLocked(failedAttempts: number | undefined): boolean {
  return (failedAttempts ?? 0) >= VAULT_MAX_FAILED_CODES;
}

export function isVaultLockoutMessage(text: string): boolean {
  return text.includes("Too many wrong codes");
}

export function vaultWrongCodeMessage(failedAttempts: number): string {
  if (vaultCodesLocked(failedAttempts)) return VAULT_LOCKOUT_MESSAGE;
  const left = VAULT_MAX_FAILED_CODES - failedAttempts;
  if (left <= 2) {
    return `That code was not right. ${left} ${left === 1 ? "try" : "tries"} left before a Vault admin has to reset your authenticator.`;
  }
  return "That code was not right. Try the next one.";
}
