import { afterEach, describe, expect, it } from "vitest";
import {
  decryptLoginSecrets,
  decryptSecret,
  encryptLoginSecrets,
  encryptSecret,
  isVaultCipher,
  listLoginFields,
  listLoginSecrets,
  listPayloadHasSecrets,
  rewrapLoginSecrets,
  rewrapSecret,
  secretNeedsRewrap,
  vaultUsesDedicatedKey,
} from "./crypto";

const KEY = "a".repeat(64);
const EMAIL_KEY = "b".repeat(64);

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

  it("encrypts usernames and notes the same way as passwords", async () => {
    process.env.VAULT_ENCRYPTION_KEY = KEY;
    const packed = await encryptLoginSecrets({
      username: "it@ietires.com",
      password: "WalmartPortal!2",
      notes: "Same password as payroll. Door PIN 4455.",
      ownerNotes: "Backup codes in the safe.",
    });
    expect(isVaultCipher(packed.username)).toBe(true);
    expect(isVaultCipher(packed.password)).toBe(true);
    expect(isVaultCipher(packed.notes)).toBe(true);
    expect(isVaultCipher(packed.ownerNotes)).toBe(true);
    expect(packed.notes).not.toContain("payroll");
    expect(packed.username).not.toContain("ietires");
    expect(await decryptLoginSecrets(packed)).toEqual({
      username: "it@ietires.com",
      password: "WalmartPortal!2",
      notes: "Same password as payroll. Door PIN 4455.",
      ownerNotes: "Backup codes in the safe.",
    });
    expect(await decryptLoginSecrets({ username: "legacy-plain", password: "", notes: "old note", ownerNotes: "" })).toEqual({
      username: "legacy-plain",
      password: "",
      notes: "old note",
      ownerNotes: "",
    });
  });

  it("never puts secrets on the list payload", () => {
    expect(listLoginSecrets()).toEqual({ username: "", password: "", notes: "", ownerNotes: "" });
    expect(listPayloadHasSecrets(listLoginSecrets())).toBe(false);
    expect(listPayloadHasSecrets({ username: "it@ietires.com", password: "", notes: "", ownerNotes: "" })).toBe(false);
    expect(listPayloadHasSecrets({ username: "", password: "x", notes: "", ownerNotes: "" })).toBe(true);
  });

  it("decrypts the username for collapsed rows and leaves password off the list", async () => {
    process.env.VAULT_ENCRYPTION_KEY = KEY;
    const packed = await encryptLoginSecrets({
      username: "it@ietires.com",
      password: "WalmartPortal!2",
      notes: "Door PIN 4455.",
      ownerNotes: "",
    });
    expect(await listLoginFields(packed)).toEqual({
      username: "it@ietires.com",
      password: "",
      notes: "",
      ownerNotes: "",
    });
  });

  it("still opens secrets sealed with the email key after the vault key is set, then reseals them", async () => {
    delete process.env.VAULT_ENCRYPTION_KEY;
    process.env.EMAIL_ENCRYPTION_KEY = EMAIL_KEY;
    const legacy = await encryptSecret("Door PIN 4455");
    expect(isVaultCipher(legacy)).toBe(true);

    process.env.VAULT_ENCRYPTION_KEY = KEY;
    expect(vaultUsesDedicatedKey()).toBe(true);
    expect(await decryptSecret(legacy)).toBe("Door PIN 4455");
    expect(await secretNeedsRewrap(legacy)).toBe(true);
    expect(await secretNeedsRewrap("Door PIN 4455")).toBe(true);
    expect(await secretNeedsRewrap("")).toBe(false);

    const wrapped = await rewrapSecret(legacy);
    expect(wrapped.changed).toBe(true);
    expect(wrapped.value).not.toBe(legacy);
    expect(await decryptSecret(wrapped.value)).toBe("Door PIN 4455");
    expect(await secretNeedsRewrap(wrapped.value)).toBe(false);

    delete process.env.VAULT_ENCRYPTION_KEY;
    process.env.EMAIL_ENCRYPTION_KEY = EMAIL_KEY;
    await expect(decryptSecret(wrapped.value)).rejects.toThrow(/decrypt/i);
  });

  it("rewrites leftover plaintext usernames and notes without touching empty fields", async () => {
    process.env.VAULT_ENCRYPTION_KEY = KEY;
    const out = await rewrapLoginSecrets({
      username: "it@ietires.com",
      password: "",
      notes: "Same password as payroll.",
      ownerNotes: "",
    });
    expect(out.changed).toBe(true);
    expect(isVaultCipher(out.fields.username)).toBe(true);
    expect(out.fields.password).toBe("");
    expect(isVaultCipher(out.fields.notes)).toBe(true);
    expect(out.fields.ownerNotes).toBe("");
    expect(out.fields.notes).not.toContain("payroll");
  });
});
