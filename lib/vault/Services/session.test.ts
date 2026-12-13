import { describe, expect, it } from "vitest";
import {
  VAULT_IDLE_WARN_MS,
  VAULT_UNLOCK_MS,
  hashVaultSessionToken,
  newVaultSessionToken,
  vaultDeviceSessionOpen,
  vaultSessionOpen,
} from "./session";

describe("vault session", () => {
  it("keeps the server unlock window at five minutes, same as UI idle", () => {
    expect(VAULT_UNLOCK_MS).toBe(5 * 60 * 1000);
    expect(VAULT_IDLE_WARN_MS).toBe(VAULT_UNLOCK_MS - 30 * 1000);
  });

  it("treats Lock, expiry, and code lockout as a closed session", () => {
    const now = 1_000_000;
    expect(vaultSessionOpen({ unlockedUntil: now + 1 }, now)).toBe(true);
    expect(vaultSessionOpen({ unlockedUntil: 0 }, now)).toBe(false);
    expect(vaultSessionOpen({ unlockedUntil: now - 1 }, now)).toBe(false);
    expect(vaultSessionOpen({ unlockedUntil: now + VAULT_UNLOCK_MS, failedAttempts: 5 }, now)).toBe(false);
  });

  it("binds an open vault to a device token, not the whole account", () => {
    const now = 1_000_000;
    expect(vaultDeviceSessionOpen({ expiresAt: now + 1 }, {}, now)).toBe(true);
    expect(vaultDeviceSessionOpen({ expiresAt: now + 1 }, { failedAttempts: 5 }, now)).toBe(false);
    expect(vaultDeviceSessionOpen(null, {}, now)).toBe(false);
  });

  it("hashes session tokens so the server never stores the raw value", async () => {
    const token = newVaultSessionToken();
    expect(token).toHaveLength(64);
    expect(await hashVaultSessionToken(token)).toHaveLength(64);
    expect(await hashVaultSessionToken(token)).toBe(await hashVaultSessionToken(token));
    expect(await hashVaultSessionToken(token)).not.toBe(token);
  });
});
