import { describe, expect, it } from "vitest";
import { VAULT_SESSION_STORAGE_PREFIX, vaultSessionStorageKeys, withVaultSession } from "./deviceSession";

describe("vault device session args", () => {
  it("omits the token until this browser has one, so older Convex still accepts the call", () => {
    expect(withVaultSession({ userId: "user_1" }, "")).toEqual({ userId: "user_1" });
    expect(withVaultSession({ userId: "user_1" }, "abc")).toEqual({ userId: "user_1", sessionToken: "abc" });
  });

  it("only treats vault session keys as device tokens", () => {
    expect(
      vaultSessionStorageKeys([
        `${VAULT_SESSION_STORAGE_PREFIX}user_1`,
        "ie_central_user_id",
        "iecentral-vault-favorites:user_1",
        null,
      ]),
    ).toEqual([`${VAULT_SESSION_STORAGE_PREFIX}user_1`]);
  });
});
