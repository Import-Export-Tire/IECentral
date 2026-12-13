import { describe, expect, it } from "vitest";
import {
  VAULT_FAILED_UNLOCK_WHILE_LOCKED,
  shouldAuditPasswordSight,
  vaultFailedUnlockSummary,
  vaultLockAllSummary,
  vaultSightSummary,
} from "./audit";

describe("vault password sight audit", () => {
  it("logs General and Shared, never Personal", () => {
    expect(shouldAuditPasswordSight({ kind: "aws", shares: [] })).toBe(true);
    expect(shouldAuditPasswordSight({ shares: [{ userId: "u1" }] })).toBe(true);
    expect(shouldAuditPasswordSight({ shares: [] })).toBe(false);
    expect(shouldAuditPasswordSight({})).toBe(false);
  });

  it("never puts the password value or the code in the summary", () => {
    expect(vaultSightSummary("reveal")).toBe("Showed the password");
    expect(vaultSightSummary("copy")).toBe("Copied the password");
    expect(vaultSightSummary("open")).toBe("Opened this login");
    expect(vaultFailedUnlockSummary(1)).toBe("Entered a wrong authenticator code. 4 tries left.");
    expect(vaultFailedUnlockSummary(4)).toBe("Entered a wrong authenticator code. 1 try left.");
    expect(vaultFailedUnlockSummary(5)).toContain("Authenticator is locked");
    expect(vaultFailedUnlockSummary(5)).not.toMatch(/\d{6}/);
    expect(VAULT_FAILED_UNLOCK_WHILE_LOCKED).not.toMatch(/\d{6}/);
    expect(vaultLockAllSummary()).toBe("Locked Password Vault on every browser.");
    expect(vaultLockAllSummary("Sam")).toBe("Locked Password Vault on every browser for Sam.");
  });
});
