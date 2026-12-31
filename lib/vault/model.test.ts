import { describe, it, expect } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { filterLogins, isPersonal, isShared, scopeOf, viewerCanSee, type VaultLogin } from "./model";

const ME = "user_me" as Id<"users">;
const OTHER = "user_other" as Id<"users">;

function login(partial: Partial<VaultLogin> & Pick<VaultLogin, "id" | "title">): VaultLogin {
  return {
    username: "it@ietires.com",
    url: "https://example.com",
    password: "secret",
    notes: "",
    ownerNotes: "",
    ownerName: "Me",
    mine: true,
    access: "owner",
    shares: [],
    createdBy: ME,
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  };
}

describe("vault model", () => {
  it("keeps personal logins apart from ones shared with specific people", () => {
    const rows = [
      login({ id: "v1" as Id<"vaultLogins">, title: "Gmail" }),
      login({
        id: "v2" as Id<"vaultLogins">,
        title: "Walmart",
        shares: [{ userId: OTHER, name: "Sam", email: "sam@ietires.com", access: "write" }],
      }),
      login({
        id: "v3" as Id<"vaultLogins">,
        title: "ADP",
        createdBy: OTHER,
        ownerName: "Sam",
        mine: false,
        access: "read",
        shares: [{ userId: ME, name: "Me", email: "me@ietires.com", access: "read" }],
      }),
    ];
    expect(filterLogins(rows, "general", "").map((item) => item.title)).toEqual([]);
    expect(filterLogins(rows, "personal", "").map((item) => item.title)).toEqual(["Gmail"]);
    expect(filterLogins(rows, "shared", "").map((item) => item.title)).toEqual(["ADP", "Walmart"]);
  });

  it("keeps company catalog passwords off Personal and Shared", () => {
    const rows = [
      login({ id: "v1" as Id<"vaultLogins">, title: "Gmail" }),
      login({
        id: "v2" as Id<"vaultLogins">,
        title: "Walmart",
        kind: "walmart",
        shares: [{ userId: OTHER, name: "Sam", email: "sam@ietires.com", access: "read" }],
      }),
    ];
    expect(filterLogins(rows, "personal", "").map((item) => item.title)).toEqual(["Gmail"]);
    expect(filterLogins(rows, "shared", "").map((item) => item.title)).toEqual([]);
  });

  it("hides other people's personal logins even from a Vault admin", () => {
    const mine = login({ id: "v1" as Id<"vaultLogins">, title: "Gmail" });
    const sharedWithMe = login({
      id: "v2" as Id<"vaultLogins">,
      title: "Walmart",
      createdBy: OTHER,
      ownerName: "Sam",
      mine: false,
      access: "read",
      shares: [{ userId: ME, name: "Me", email: "me@ietires.com", access: "read" }],
    });
    const someoneElsePersonal = login({
      id: "v3" as Id<"vaultLogins">,
      title: "Bank",
      createdBy: OTHER,
      ownerName: "Sam",
      mine: false,
      access: "read",
      shares: [],
    });
    expect(viewerCanSee(mine, ME)).toBe(true);
    expect(viewerCanSee(sharedWithMe, ME)).toBe(true);
    expect(viewerCanSee(someoneElsePersonal, ME)).toBe(false);
  });

  it("moves a login to Personal when the last person is removed", () => {
    const shared = login({
      id: "v2" as Id<"vaultLogins">,
      title: "ADP",
      shares: [{ userId: OTHER, name: "Sam", email: "sam@ietires.com", access: "read" }],
    });
    const personal = { ...shared, shares: [] };
    expect(isShared(shared)).toBe(true);
    expect(scopeOf(shared)).toBe("shared");
    expect(isPersonal(personal)).toBe(true);
    expect(isShared(personal)).toBe(false);
    expect(scopeOf(personal)).toBe("personal");
    expect(filterLogins([personal], "shared", "")).toEqual([]);
    expect(filterLogins([personal], "personal", "").map((item) => item.title)).toEqual(["ADP"]);
  });

  it("never treats a General catalog login as Personal or Shared", () => {
    const row = login({ id: "v9" as Id<"vaultLogins">, title: "Wifi", kind: "wifi", site: "W08" });
    expect(scopeOf(row)).toBe("general");
    expect(isPersonal(row)).toBe(false);
    expect(isShared(row)).toBe(false);
  });

  it("finds a personal login by location code", () => {
    const rows = [
      login({ id: "v1" as Id<"vaultLogins">, title: "Spare keys", site: "W08" }),
      login({ id: "v2" as Id<"vaultLogins">, title: "Spare keys", site: "R10" }),
    ];
    expect(filterLogins(rows, "personal", "W08").map((item) => item.site)).toEqual(["W08"]);
  });
});
