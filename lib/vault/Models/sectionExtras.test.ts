import { describe, expect, it } from "vitest";
import { canAddExtra, canAddSiteExtra, extrasForSite, nextExtraItem, nextSiteExtraItem, pruneEmptyExtras } from "./sectionExtras";

describe("section extras", () => {
  it("slugs extra cards without colliding with seed kinds", () => {
    const first = nextExtraItem(["oms", "unifi"], []);
    expect(first).toEqual({ kind: "new-login", label: "New login", placement: "card" });
    const second = nextExtraItem(["oms", "unifi", first.kind], [first]);
    expect(second.label).toBe("New login 2");
    expect(second.kind).toBe("new-login-2");
  });

  it("caps extra cards so a section cannot grow forever", () => {
    expect(canAddExtra(Array.from({ length: 11 }, (_, i) => ({
      kind: `extra-${i}`,
      label: `Extra ${i}`,
      placement: "card" as const,
    })))).toBe(true);
    expect(canAddExtra(Array.from({ length: 12 }, (_, i) => ({
      kind: `extra-${i}`,
      label: `Extra ${i}`,
      placement: "card" as const,
    })))).toBe(false);
  });

  it("adds a site extra under one location without colliding with seed kinds", () => {
    const first = nextSiteExtraItem(["wifi", "door"], [], "W07");
    expect(first).toEqual({
      kind: "new-login",
      label: "New login",
      placement: "site",
      sites: ["W07"],
    });
    const second = nextSiteExtraItem(["wifi", "door", first.kind], [first], "W07");
    expect(second.label).toBe("New login 2");
    expect(second.sites).toEqual(["W07"]);
    expect(extrasForSite([first, second], "W08")).toEqual([]);
    expect(canAddSiteExtra([first], "W07")).toBe(true);
    expect(
      canAddSiteExtra(
        Array.from({ length: 12 }, (_, i) => ({
          kind: `extra-${i}`,
          label: `Extra ${i}`,
          placement: "site" as const,
          sites: ["W07"],
        })),
        "W07",
      ),
    ).toBe(false);
  });

  it("drops unsaved extra rows once the composer is closed", () => {
    const extras = {
      company: [
        { kind: "new-login", label: "New login", placement: "card" as const },
        { kind: "starlink", label: "Starlink", placement: "card" as const },
      ],
    };
    const pruned = pruneEmptyExtras(extras, (kind) => kind === "starlink");
    expect(pruned.company.map((item) => item.kind)).toEqual(["starlink"]);
    expect(pruneEmptyExtras(extras, (kind) => kind === "starlink" || kind === "new-login")).toBe(extras);
  });
});
