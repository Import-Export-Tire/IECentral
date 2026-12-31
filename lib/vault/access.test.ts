import { describe, expect, it } from "vitest";
import {
  VAULT_ADMIN_PERMISSION,
  VAULT_PERMISSION,
  companySharePeople,
  vaultAdminDefault,
  vaultCanReset,
  vaultCompanyShareDefault,
  vaultGranted,
  vaultIsAdmin,
  vaultMenuDefault,
  vaultRoleDefault,
} from "./access";

describe("vault access", () => {
  it("defaults Vault open to super_admin, plus Connor Cass and Terry", () => {
    expect(vaultRoleDefault("super_admin")).toBe(true);
    expect(vaultRoleDefault("admin")).toBe(false);
    expect(vaultMenuDefault({ role: "super_admin" })).toBe(true);
    expect(vaultMenuDefault({ role: "admin" })).toBe(false);
    expect(vaultMenuDefault({ role: "admin", email: "ar@ietires.com", name: "Cassady Harris" })).toBe(true);
    expect(vaultMenuDefault({ role: "admin", email: "cass@ietires.com", name: "Cassandra Harris" })).toBe(true);
    expect(vaultMenuDefault({ role: "member", email: "chill@ietires.com", name: "Connor Hill" })).toBe(true);
    expect(vaultMenuDefault({ role: "super_admin", email: "terry@ietires.com", name: "Terry Myers" })).toBe(true);
  });

  it("defaults Vault Admin only to Connor, Cass, and Terry", () => {
    expect(vaultAdminDefault({ role: "super_admin", email: "user@ietires.com", name: "Someone" })).toBe(false);
    expect(vaultAdminDefault({ role: "admin", email: "ar@ietires.com", name: "Cassady Harris" })).toBe(true);
    expect(vaultAdminDefault({ role: "admin", email: "cass@ietires.com", name: "Cassandra Harris" })).toBe(true);
    expect(vaultAdminDefault({ role: "member", name: "Connor Hill" })).toBe(true);
    expect(vaultAdminDefault({ role: "admin", name: "Terry Myers", email: "terry@ietires.com" })).toBe(true);
    expect(vaultIsAdmin({ role: "super_admin", email: "user@ietires.com" })).toBe(false);
    expect(vaultIsAdmin({ role: "warehouse_manager", name: "Cassandra Harris" })).toBe(true);
    expect(vaultIsAdmin({ role: "admin", name: "Cass" })).toBe(true);
  });

  it("honors a Users page grant or deny for opening the Vault", () => {
    expect(
      vaultGranted({
        role: "warehouse_manager",
        permissionOverrides: { [VAULT_PERMISSION]: true },
      }),
    ).toBe(true);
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
    expect(vaultCanReset({ role: "super_admin", email: "user@ietires.com" })).toBe(false);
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
});
