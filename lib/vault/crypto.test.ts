import { afterEach, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, isVaultCipher } from "./crypto";

const KEY = "a".repeat(64);

describe("vault crypto", () => {
  const previousVault = process.env.VAULT_ENCRYPTION_KEY;
  const previousEmail = process.env.EMAIL_ENCRYPTION_KEY;

  afterEach(() => {
    if (previousVault === undefined) delete process.env.VAULT_ENCRYPTION_KEY;
    else process.env.VAULT_ENCRYPTION_KEY = previousVault;
    if (previousEmail === undefined) delete process.env.EMAIL_ENCRYPTION_KEY;
    else process.env.EMAIL_ENCRYPTION_KEY = previousEmail;
  });

  it("round-trips a password and leaves plaintext readable", async () => {
    process.env.VAULT_ENCRYPTION_KEY = KEY;
    const cipher = await encryptSecret("WalmartPortal!2");
    expect(isVaultCipher(cipher)).toBe(true);
    expect(cipher).not.toContain("Walmart");
    expect(await decryptSecret(cipher)).toBe("WalmartPortal!2");
    expect(await decryptSecret("already-plain")).toBe("already-plain");
  });

  it("fails closed when no key is set", async () => {
    delete process.env.VAULT_ENCRYPTION_KEY;
    delete process.env.EMAIL_ENCRYPTION_KEY;
    await expect(encryptSecret("secret")).rejects.toThrow(/encryption key/i);
  });
});
