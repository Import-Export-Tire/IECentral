import { describe, it, expect } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { closedLoginMeta, computerListMeta, draftRowMeta, filterLogins, isPersonal, isShared, loginListMeta, rememberLoginUsername, rowHeading, sampleLoginDraft, scopeOf, viewerCanSee, type VaultLogin } from "./model";
import { vaultShowsOwnerNotes } from "./ownerNotes";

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

  it("treats a missing shares list as empty so list rows cannot crash the page", () => {
    const row = login({ id: "v4" as Id<"vaultLogins">, title: "Old row", shares: undefined as unknown as VaultLogin["shares"] });
    expect(isPersonal(row)).toBe(true);
    expect(isShared(row)).toBe(false);
    expect(viewerCanSee(row, ME)).toBe(true);
    expect(filterLogins([row], "personal", "").map((item) => item.title)).toEqual(["Old row"]);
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

  it("shows General owner notes only to Vault admins", () => {
    expect(vaultShowsOwnerNotes("wifi", { isAdmin: true, isOwner: false })).toBe(true);
    expect(vaultShowsOwnerNotes("wifi", { isAdmin: false, isOwner: true })).toBe(false);
    expect(vaultShowsOwnerNotes(undefined, { isAdmin: false, isOwner: true })).toBe(true);
    expect(vaultShowsOwnerNotes(undefined, { isAdmin: true, isOwner: false })).toBe(false);
  });

  it("fills sample login fields so Add login can be saved without typing", () => {
    const first = sampleLoginDraft();
    const second = sampleLoginDraft();
    expect(first.title).toMatch(/^Test login \d{4}$/);
    expect(first.username).toMatch(/^vault\.test\.\d{4}@example\.com$/);
    expect(first.url).toBe("https://example.com/login");
    expect(first.password.length).toBeGreaterThanOrEqual(22);
    expect(first.notes).toMatch(/Sample data for testing/);
    expect(first.ownerNotes).toBe("");
    expect(first.shares).toEqual([]);
    expect(first.username).not.toBe(second.username);
    expect(first.password).not.toBe(second.password);

    const slotted = sampleLoginDraft({
      title: "Walmart supplier",
      url: "https://seller.walmart.com",
      ownerNotes: true,
    });
    expect(slotted.title).toBe("Walmart supplier");
    expect(slotted.url).toBe("https://seller.walmart.com");
    expect(slotted.ownerNotes).toMatch(/^Owner sample \d{4}\.$/);

    const shared = sampleLoginDraft({
      requireShares: true,
      people: [{ id: OTHER, name: "Sam", email: "sam@ietires.com" }],
    });
    expect(shared.shares).toEqual([{ userId: OTHER, name: "Sam", email: "sam@ietires.com", access: "read" }]);
  });

  it("finds a personal login by location code", () => {
    const rows = [
      login({ id: "v1" as Id<"vaultLogins">, title: "Spare keys", site: "W08" }),
      login({ id: "v2" as Id<"vaultLogins">, title: "Spare keys", site: "R10" }),
    ];
    expect(filterLogins(rows, "personal", "W08").map((item) => item.site)).toEqual(["W08"]);
  });

  it("uses the login name as the bold row heading", () => {
    expect(rowHeading("amd", "New login")).toBe("amd");
    expect(rowHeading("  Walmart  ", "Walmart supplier")).toBe("Walmart");
    expect(rowHeading("", "New login")).toBe("New login");
    expect(rowHeading(undefined, "New login")).toBe("New login");
  });

  it("puts a computer's typed name in the meta slot, not the heading", () => {
    expect(computerListMeta("Front desk", "Computer 3")).toBe("Front desk");
    expect(computerListMeta("Computer 3", "Computer 3")).toBe("");
    expect(computerListMeta("", "Computer 3")).toBe("Add login");
    expect(computerListMeta("", "Computer 3", "")).toBe("");
  });

  it("shows username or email, then the website, never No username", () => {
    expect(loginListMeta({ username: "it@ietires.com", url: "https://seller.walmart.com" }, true)).toBe(
      "it@ietires.com",
    );
    expect(loginListMeta({ username: "", url: "https://accounts.google.com" }, true)).toBe("accounts.google.com");
    expect(loginListMeta({ username: "", url: "" }, true)).toBe("");
    expect(loginListMeta({ username: "", url: "" })).toBe("Add login");
    expect(closedLoginMeta({ username: "it@ietires.com" })).toBe("it@ietires.com");
    rememberLoginUsername("login-1", "sam@ietires.com");
    expect(loginListMeta({ id: "login-1", username: "", url: "https://gmail.com" }, true)).toBe("sam@ietires.com");
  });

  it("builds row meta from the draft username and website", () => {
    expect(draftRowMeta({ username: "vault.test.6679@example.com", url: "https://example.com" })).toBe(
      "vault.test.6679@example.com · example.com",
    );
    expect(draftRowMeta({ username: "", url: "" })).toBe("Add login");
    expect(draftRowMeta({ username: "", url: "https://example.com" }, true)).toBe("example.com");
  });

  it("does not repeat the website in meta when it is already the row name", () => {
    expect(
      draftRowMeta({ title: "aliveai.app", username: "", url: "https://aliveai.app" }, true),
    ).toBe("aliveai.app");
    expect(
      draftRowMeta({ title: "example.com", username: "a@b.com", url: "https://www.example.com" }),
    ).toBe("a@b.com");
  });
});
