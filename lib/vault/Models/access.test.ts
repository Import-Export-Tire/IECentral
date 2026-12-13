import { describe, expect, it } from "vitest";
import {
  VAULT_ADMIN_PERMISSION,
  VAULT_PERMISSION,
  applyVaultAccessLevel,
  companySharePeople,
  vaultAccessDefault,
  vaultAccessIsOverridden,
  vaultAccessLevel,
  shouldRevokeVaultSessions,
  vaultAdminDefault,
  vaultCanReset,
  vaultCompanyShareDefault,
  vaultGranted,
  vaultIsAdmin,
  vaultMenuDefault,
  vaultRoleDefault,
} from "./access";

describe("vault access", () => {
  it("defaults Vault open for everyone, and Admin only to Connor Cass and Terry", () => {
    expect(vaultRoleDefault("super_admin")).toBe(true);
    expect(vaultRoleDefault("admin")).toBe(true);
    expect(vaultRoleDefault("warehouse_manager")).toBe(true);
    expect(vaultRoleDefault("employee")).toBe(true);
    expect(vaultMenuDefault(null)).toBe(false);
    expect(vaultMenuDefault({ role: "admin" })).toBe(true);
    expect(vaultMenuDefault({ role: "warehouse_manager" })).toBe(true);
    expect(vaultMenuDefault({ role: "employee" })).toBe(true);
    expect(vaultMenuDefault({ role: "admin", email: "ar@ietires.com", name: "Cassady Harris" })).toBe(true);
    expect(vaultMenuDefault({ role: "member", email: "chill@ietires.com", name: "Connor Hill" })).toBe(true);
  });

  it("defaults Vault Admin only to Connor, Cass, and Terry", () => {
    expect(vaultAdminDefault({ role: "super_admin", email: "andy@ietires.com", name: "Andy" })).toBe(false);
    expect(vaultAdminDefault({ role: "admin", email: "ar@ietires.com", name: "Cassady Harris" })).toBe(true);
    expect(vaultAdminDefault({ role: "admin", email: "cass@ietires.com", name: "Cassandra Harris" })).toBe(true);
    expect(vaultAdminDefault({ role: "member", name: "Connor Hill" })).toBe(true);
    expect(vaultAdminDefault({ role: "admin", name: "Terry Myers", email: "terry@ietires.com" })).toBe(true);
    expect(vaultIsAdmin({ role: "super_admin", email: "andy@ietires.com" })).toBe(false);
    expect(vaultIsAdmin({ role: "warehouse_manager", name: "Cassandra Harris" })).toBe(true);
    expect(vaultIsAdmin({ role: "admin", name: "Cass" })).toBe(true);
  });

  it("honors a Users page deny that turns Password Vault off", () => {
    expect(vaultGranted({ role: "warehouse_manager" })).toBe(true);
    expect(
      vaultGranted({
        role: "warehouse_manager",
        permissionOverrides: { [VAULT_PERMISSION]: false },
      }),
    ).toBe(false);
    expect(
      vaultGranted({
        role: "super_admin",
        permissionOverrides: { [VAULT_PERMISSION]: false },
      }),
    ).toBe(false);
  });

  it("lets Users add or remove a Vault admin without changing IECentral role", () => {
    expect(
      vaultIsAdmin({
        role: "warehouse_manager",
        email: "sam@ietires.com",
        permissionOverrides: { [VAULT_ADMIN_PERMISSION]: true },
      }),
    ).toBe(true);
    expect(
      vaultGranted({
        role: "warehouse_manager",
        email: "sam@ietires.com",
        permissionOverrides: { [VAULT_ADMIN_PERMISSION]: true },
      }),
    ).toBe(true);
    expect(
      vaultIsAdmin({
        role: "admin",
        email: "cass@ietires.com",
        name: "Cassandra Harris",
        permissionOverrides: { [VAULT_ADMIN_PERMISSION]: false },
      }),
    ).toBe(false);
    expect(
      vaultCanReset({
        role: "admin",
        email: "cass@ietires.com",
        name: "Cassandra Harris",
        permissionOverrides: { [VAULT_ADMIN_PERMISSION]: false },
      }),
    ).toBe(false);
  });

  it("keeps regular Vault access when Cass is taken off Vault Admin", () => {
    const cass = {
      role: "admin",
      email: "cass@ietires.com",
      name: "Cassandra Harris",
      permissionOverrides: { [VAULT_ADMIN_PERMISSION]: false },
    };
    expect(vaultIsAdmin(cass)).toBe(false);
    expect(vaultGranted(cass)).toBe(true);
    expect(vaultCanReset(cass)).toBe(false);
  });

  it("lets only Vault admins reset authenticators", () => {
    expect(vaultCanReset({ role: "super_admin", email: "andy@ietires.com" })).toBe(false);
    expect(vaultCanReset({ role: "admin", email: "terry@ietires.com", name: "Terry Myers" })).toBe(true);
    expect(
      vaultCanReset({
        role: "member",
        permissionOverrides: { [VAULT_PERMISSION]: true },
      }),
    ).toBe(false);
    expect(
      vaultCanReset({
        role: "member",
        permissionOverrides: { [VAULT_ADMIN_PERMISSION]: true },
      }),
    ).toBe(true);
  });

  it("maps Users page Admin, Basic, and None onto the two vault keys", () => {
    expect(vaultAccessLevel({ role: "member", name: "Connor Hill" })).toBe("admin");
    expect(vaultAccessLevel({ role: "super_admin", email: "andy@ietires.com" })).toBe("basic");
    expect(vaultAccessLevel({ role: "warehouse_manager" })).toBe("basic");
    expect(vaultAccessLevel({ role: "employee" })).toBe("basic");
    expect(vaultAccessDefault({ role: "warehouse_manager", permissionOverrides: { [VAULT_PERMISSION]: false } })).toBe(
      "basic",
    );
    expect(
      vaultAccessLevel({
        role: "warehouse_manager",
        permissionOverrides: { [VAULT_PERMISSION]: false },
      }),
    ).toBe("none");
    expect(
      vaultAccessIsOverridden({
        role: "member",
        name: "Connor Hill",
        permissionOverrides: { [VAULT_ADMIN_PERMISSION]: false },
      }),
    ).toBe(true);

    const warehouse = applyVaultAccessLevel({}, { menu: true, admin: false }, "basic");
    expect(warehouse).toEqual({});
    expect(applyVaultAccessLevel(warehouse, { menu: true, admin: false }, "admin")).toEqual({
      [VAULT_ADMIN_PERMISSION]: true,
    });
    expect(applyVaultAccessLevel({}, { menu: true, admin: false }, "none")).toEqual({
      [VAULT_PERMISSION]: false,
    });

    const connor = applyVaultAccessLevel({}, { menu: true, admin: true }, "basic");
    expect(connor).toEqual({ [VAULT_ADMIN_PERMISSION]: false });
    expect(applyVaultAccessLevel(connor, { menu: true, admin: true }, "none")).toEqual({
      [VAULT_PERMISSION]: false,
      [VAULT_ADMIN_PERMISSION]: false,
    });
    expect(applyVaultAccessLevel(connor, { menu: true, admin: true }, "admin")).toEqual({});
  });

  it("defaults company catalog sharing to Cass and Terry only", () => {
    expect(vaultCompanyShareDefault({ name: "Cassady Harris", email: "ar@ietires.com" })).toBe(true);
    expect(vaultCompanyShareDefault({ name: "Cassandra Harris", email: "cass@ietires.com" })).toBe(true);
    expect(vaultCompanyShareDefault({ name: "Terry Myers", email: "terry@ietires.com" })).toBe(true);
    expect(vaultCompanyShareDefault({ name: "Connor Hill", email: "chill@ietires.com" })).toBe(false);
    expect(vaultCompanyShareDefault({ name: "George Bohorquez", email: "george@blackandroundconsulting.com" })).toBe(false);
    const picked = companySharePeople([
      { name: "George Bohorquez", email: "george@blackandroundconsulting.com" },
      { name: "Terry Myers", email: "terry@ietires.com" },
      { name: "Connor Hill", email: "chill@ietires.com" },
      { name: "Cassady Harris", email: "ar@ietires.com" },
    ]);
    expect(picked.map((person) => person.name)).toEqual(["Terry Myers", "Cassady Harris"]);
  });

  it("drops every device session when the account is deactivated or set to None", () => {
    const basic = { name: "Sam", role: "member", isActive: true };
    expect(shouldRevokeVaultSessions(basic, { ...basic, isActive: false })).toBe(true);
    expect(
      shouldRevokeVaultSessions(basic, {
        ...basic,
        permissionOverrides: { [VAULT_PERMISSION]: false },
      }),
    ).toBe(true);
    expect(shouldRevokeVaultSessions(basic, { ...basic, name: "Samuel" })).toBe(false);
    expect(
      shouldRevokeVaultSessions(
        { name: "Connor Hill", isActive: true },
        { name: "Connor Hill", isActive: true, permissionOverrides: { [VAULT_ADMIN_PERMISSION]: false } },
      ),
    ).toBe(false);
  });
});
