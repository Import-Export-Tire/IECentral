import { describe, expect, it } from "vitest";
import {
  VAULT_LOCKOUT_MESSAGE,
  VAULT_MAX_FAILED_CODES,
  failedAttemptsAfterMiss,
  isVaultLockoutMessage,
  vaultCodesLocked,
  vaultWrongCodeMessage,
} from "./lockout";

describe("vault TOTP lockout", () => {
  it("locks after five wrong codes and stays locked", () => {
    expect(failedAttemptsAfterMiss(undefined)).toBe(1);
    expect(failedAttemptsAfterMiss(4)).toBe(5);
    expect(failedAttemptsAfterMiss(5)).toBe(5);
    expect(vaultCodesLocked(4)).toBe(false);
    expect(vaultCodesLocked(5)).toBe(true);
    expect(VAULT_MAX_FAILED_CODES).toBe(5);
  });

  it("tells them how many tries remain, then to ask an admin", () => {
    expect(vaultWrongCodeMessage(1)).toBe("That code was not right. Try the next one.");
    expect(vaultWrongCodeMessage(4)).toContain("1 try left");
    expect(vaultWrongCodeMessage(5)).toBe(VAULT_LOCKOUT_MESSAGE);
    expect(isVaultLockoutMessage(VAULT_LOCKOUT_MESSAGE)).toBe(true);
  });
});
