import { describe, it, expect } from "vitest";
import {
  isVaultMfaBypassCode,
  VAULT_MFA_BYPASS_CODE,
  vaultClientError,
  vaultMfaBypassServer,
} from "./bypass";

describe("vault MFA testing bypass", () => {
  it("recognizes the six-zero test code", () => {
    expect(isVaultMfaBypassCode(VAULT_MFA_BYPASS_CODE)).toBe(true);
    expect(isVaultMfaBypassCode("00 0000")).toBe(true);
    expect(isVaultMfaBypassCode("123456")).toBe(false);
  });

  it("stays off unless VAULT_MFA_BYPASS=1", () => {
    expect(vaultMfaBypassServer()).toBe(false);
  });

  it("does not show Convex overlay text as the unlock error", () => {
    expect(
      vaultClientError(
        new Error("[CONVEX M(vault:unlock)] [Request ID: abc] Server Error"),
        "That code was not right. Try the next one.",
      ),
    ).toBe("That code was not right. Try the next one.");
    expect(vaultClientError(new Error("Called by client"), "Skip could not unlock.")).toBe("Skip could not unlock.");
    expect(vaultClientError(new Error("That code was not right. Try the next one."), "fallback")).toBe(
      "That code was not right. Try the next one.",
    );
    expect(
      vaultClientError(
        new Error(
          "[CONVEX M(vault:unlock)] [Request ID: abc] Server Error\n\nUncaught Error: Too many wrong codes. Ask a Password Vault admin to reset your authenticator.",
        ),
        "That code was not right. Try the next one.",
      ),
    ).toBe("Too many wrong codes. Ask a Password Vault admin to reset your authenticator.");
  });
});
