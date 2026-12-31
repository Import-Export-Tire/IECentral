import { describe, expect, it } from "vitest";
import {
  DEFAULT_SECTIONS,
  VAULT_SITES,
  allSlots,
  companySlots,
  kindSlug,
  matchRepeatable,
  matchSlot,
  siteHeading,
  siteKinds,
  siteSlots,
  slotsForSite,
  slotKey,
  unmatchedLogins,
  type VaultCatalogSection,
} from "./catalog";

describe("vault catalog", () => {
  it("makes one cell per site for Wi-Fi, door, camera, and site computers", () => {
    const wifi = siteSlots().filter((slot) => slot.kind === "wifi");
    expect(wifi.map((slot) => slot.site)).toEqual(VAULT_SITES.map((site) => site.code));
    expect(siteSlots().filter((slot) => slot.kind === "computer-it")).toEqual([
      expect.objectContaining({ site: "HQ", title: "HQ · IT PC" }),
    ]);
    expect(siteSlots().find((slot) => slot.kind === "computer" && slot.site === "HQ")).toEqual(
      expect.objectContaining({ title: "HQ · Front office PC" }),
    );
    expect(VAULT_SITES.map((site) => site.code)).not.toContain("R15");
  });

  it("lists each location's passwords by what they are for", () => {
    const kinds = siteKinds();
    expect(slotsForSite(kinds, "W08").map((slot) => slot.kind)).toEqual([
      "computer",
      "wifi",
      "door",
      "camera",
    ]);
    expect(slotsForSite(kinds, "HQ").map((slot) => slot.kind)).toEqual([
      "computer",
      "computer-it",
      "wifi",
      "door",
      "camera",
    ]);
    expect(siteHeading(VAULT_SITES.find((site) => site.code === "W08")!)).toBe("W08 · Latrobe");
    expect(siteHeading(VAULT_SITES.find((site) => site.code === "HQ")!)).toBe("HQ");
  });

  it("leaves printers on Scanner Fleet", () => {
    expect(allSlots().some((slot) => /print|copier/i.test(`${slot.kind} ${slot.label} ${slot.title}`))).toBe(false);
  });

  it("keeps company portals off the site grid", () => {
    expect(companySlots().some((slot) => slot.kind === "walmart")).toBe(true);
    expect(companySlots().every((slot) => !slot.site)).toBe(true);
    expect(allSlots().some((slot) => slot.kind === "computer" && slot.site === "W08")).toBe(true);
  });

  it("matches a filled site cell without mixing W08 and R10", () => {
    const w08 = { kind: "wifi", site: "W08" };
    const r10 = { kind: "wifi", site: "R10" };
    const slot = siteSlots().find((row) => row.kind === "wifi" && row.site === "W08")!;
    expect(matchSlot(slot, [w08, r10])).toEqual(w08);
    expect(slotKey("wifi", "W08")).not.toBe(slotKey("wifi", "R10"));
  });

  it("keeps mailboxes as a list, not one cell", () => {
    const rows = [
      { kind: "mailbox", site: undefined },
      { kind: "mailbox" },
      { kind: "walmart" },
    ];
    expect(matchRepeatable("mailbox", rows)).toHaveLength(2);
    expect(unmatchedLogins([{ title: "Gmail" } as never]).length).toBe(1);
  });

  it("lets a custom catalog add a second portals section", () => {
    const extra: VaultCatalogSection[] = [
      ...DEFAULT_SECTIONS,
      {
        id: "portals-2",
        title: "More portals",
        hint: "",
        items: [{ kind: "costco", label: "Costco", placement: "card" }],
      },
    ];
    expect(companySlots(extra).some((slot) => slot.kind === "costco")).toBe(true);
    expect(unmatchedLogins([{ kind: "costco" }], extra)).toEqual([]);
    expect(kindSlug("More portals", ["more-portals", "walmart"])).toBe("more-portals-2");
  });
});
