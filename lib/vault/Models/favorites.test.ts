import { describe, it, expect } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { applyRemoteFavorites, favoriteIdsToPush, filterFavoriteLogins } from "./favorites";
import type { VaultLogin } from "./model";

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

describe("vault favorites", () => {
  it("collects hearted personal and shared logins, not catalog slots", () => {
    const personal = login({ id: "v1" as Id<"vaultLogins">, title: "Gmail" });
    const shared = login({
      id: "v2" as Id<"vaultLogins">,
      title: "ADP",
      shares: [{ userId: OTHER, name: "Sam", email: "sam@ietires.com", access: "read" }],
    });
    const catalog = login({ id: "v3" as Id<"vaultLogins">, title: "Walmart", kind: "walmart" });
    const ids = new Set([personal.id, shared.id, catalog.id]);
    expect(filterFavoriteLogins([personal, shared, catalog], ids, "").map((item) => item.title)).toEqual([
      "ADP",
      "Gmail",
    ]);
  });

  it("filters favorites by name or location", () => {
    const rows = [
      login({ id: "v1" as Id<"vaultLogins">, title: "Spare keys", site: "W08" }),
      login({ id: "v2" as Id<"vaultLogins">, title: "Bank" }),
    ];
    const ids = new Set(rows.map((row) => row.id));
    expect(filterFavoriteLogins(rows, ids, "W08").map((item) => item.title)).toEqual(["Spare keys"]);
    expect(filterFavoriteLogins(rows, ids, "bank").map((item) => item.title)).toEqual(["Bank"]);
  });

  it("pushes local hearts Convex does not have yet", () => {
    expect(favoriteIdsToPush(["a", "b", "a", ""], ["b"])).toEqual(["a"]);
  });

  it("keeps in-flight heart toggles on top of the server list", () => {
    expect([...applyRemoteFavorites(["a", "b"], [["b", false], ["c", true]])].sort()).toEqual(["a", "c"]);
  });

  it("omits logins that are not hearted", () => {
    const rows = [
      login({ id: "v1" as Id<"vaultLogins">, title: "Gmail" }),
      login({ id: "v2" as Id<"vaultLogins">, title: "Bank" }),
    ];
    expect(filterFavoriteLogins(rows, new Set(["v1"]), "").map((item) => item.title)).toEqual(["Gmail"]);
  });
});
