import { describe, expect, it } from "vitest";
import { VAULT_SITES } from "./catalog";
import {
  SITE_DESK_COUNTS,
  canAddDesk,
  canRemoveDesk,
  catalogKind,
  computerIndex,
  computerKind,
  deskCountForSite,
  deskCountsFromAssets,
  deskOverridesToPush,
  deskSlotTitle,
  inventoryLocationToSite,
  sanitizeDeskCounts,
  isComputerLoginKind,
  isDeskKind,
  maxFilledDesk,
} from "./siteDesks";

describe("site desks", () => {
  it("keeps each location in the 4–5 computer range by default", () => {
    const counts = VAULT_SITES.map((site) => SITE_DESK_COUNTS[site.code]);
    expect(counts.every((count) => count >= 4 && count <= 5)).toBe(true);
    expect(SITE_DESK_COUNTS.W08).toBe(5);
    expect(SITE_DESK_COUNTS.HQ).toBe(5);
  });

  it("numbers computer kinds so the first slot still matches existing logins", () => {
    expect(computerKind(1)).toBe("computer");
    expect(computerKind(2)).toBe("computer-2");
    expect(computerIndex("computer")).toBe(1);
    expect(computerIndex("computer-5")).toBe(5);
    expect(computerIndex("computer-it")).toBe(null);
    expect(isDeskKind("computer-3")).toBe(true);
    expect(isComputerLoginKind("computer-it")).toBe(true);
    expect(isComputerLoginKind("wifi")).toBe(false);
    expect(catalogKind("computer-4")).toBe("computer");
    expect(catalogKind("wifi")).toBe("wifi");
  });

  it("maps Asset Inventory location ids onto Vault site codes", () => {
    expect(inventoryLocationToSite("loc-w08")).toBe("W08");
    expect(inventoryLocationToSite("loc-r20")).toBe("R20");
    expect(inventoryLocationToSite("loc-hq")).toBe("HQ");
    expect(inventoryLocationToSite("loc-r15")).toBeUndefined();
  });

  it("counts live computers and laptops per store and ignores retired gear", () => {
    expect(
      deskCountsFromAssets([
        { assetType: "computer", status: "deployed", locationId: "loc-w08" },
        { assetType: "laptop", status: "inventory", locationId: "loc-w08" },
        { assetType: "computer", status: "retired", locationId: "loc-w08" },
        { assetType: "monitor", status: "deployed", locationId: "loc-w08" },
        { assetType: "computer", status: "deployed", locationId: "loc-r10" },
      ]),
    ).toEqual({ W08: 2, R10: 1 });
  });

  it("raises a location to inventory or saved logins without dropping below 4–5", () => {
    expect(deskCountForSite("W08")).toBe(5);
    expect(deskCountForSite("W08", { inventory: 7 })).toBe(7);
    expect(deskCountForSite("W08", { inventory: 1 })).toBe(5);
    expect(deskCountForSite("W08", { override: 3, filled: 4 })).toBe(4);
    expect(deskCountForSite("W09", { override: 6 })).toBe(6);
    expect(canRemoveDesk(5, 4)).toBe(true);
    expect(canRemoveDesk(5, 5)).toBe(false);
    expect(canAddDesk(12)).toBe(false);
  });

  it("pushes extra local computers Convex does not have yet", () => {
    expect(deskOverridesToPush({ HQ: 7, W08: 5, nope: 9 }, { HQ: 5 })).toEqual([{ site: "HQ", count: 7 }]);
    expect(sanitizeDeskCounts({ HQ: 8, W08: 5.5, nope: 3 })).toEqual({ HQ: 8 });
  });

  it("numbers every desk as Computer X", () => {
    const hq = VAULT_SITES.find((site) => site.code === "HQ")!;
    const w08 = VAULT_SITES.find((site) => site.code === "W08")!;
    expect(deskSlotTitle(hq, 1)).toEqual({ title: "HQ · Computer 1", label: "Computer 1" });
    expect(deskSlotTitle(w08, 2).label).toBe("Computer 2");
    expect(maxFilledDesk([{ kind: "computer-4", site: "W08" }, { kind: "wifi", site: "W08" }], "W08")).toBe(4);
  });
});
