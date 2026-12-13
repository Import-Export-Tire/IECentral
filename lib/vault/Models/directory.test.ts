import { describe, expect, it } from "vitest";
import { isVaultDirectoryUser } from "./directory";

describe("vault directory", () => {
  it("keeps active office accounts with an email and a password", () => {
    expect(
      isVaultDirectoryUser({
        isActive: true,
        email: "pat@ietires.com",
        passwordHash: "x",
        role: "office_manager",
      }),
    ).toBe(true);
  });

  it("drops scanner/employee portal people and accounts that cannot sign in", () => {
    expect(
      isVaultDirectoryUser({
        isActive: true,
        email: "gun@ietires.com",
        passwordHash: "x",
        role: "employee",
      }),
    ).toBe(false);
    expect(isVaultDirectoryUser({ isActive: false, email: "a@b.c", passwordHash: "x", role: "admin" })).toBe(false);
    expect(isVaultDirectoryUser({ isActive: true, email: "", passwordHash: "x", role: "admin" })).toBe(false);
    expect(isVaultDirectoryUser({ isActive: true, email: "a@b.c", role: "admin" })).toBe(false);
  });
});
