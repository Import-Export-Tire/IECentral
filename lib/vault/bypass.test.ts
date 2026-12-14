import { describe, it, expect } from "vitest";
import { isVaultMfaBypassCode, VAULT_MFA_BYPASS_CODE, vaultMfaBypassServer } from "./bypass";

describe("vault MFA testing bypass", () => {
  it("recognizes the six-zero test code", () => {
    expect(isVaultMfaBypassCode(VAULT_MFA_BYPASS_CODE)).toBe(true);
    expect(isVaultMfaBypassCode("00 0000")).toBe(true);
    expect(isVaultMfaBypassCode("123456")).toBe(false);
  });

  it("stays off unless VAULT_MFA_BYPASS=1", () => {
    expect(vaultMfaBypassServer()).toBe(false);
  });
});
