import { describe, expect, it } from "vitest";
import {
  DEFAULT_SECTIONS,
  catalogOf,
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
  sectionMatchesQuery,
  siteMatchesQuery,
  slotMatchesQuery,
  type VaultCatalogSection,
} from "./catalog";

describe("vault catalog", () => {
  it("makes one cell per site for Wi-Fi, door, camera, and several site computers", () => {
    const wifi = siteSlots().filter((slot) => slot.kind === "wifi");
    expect(wifi.map((slot) => slot.site)).toEqual(VAULT_SITES.map((site) => site.code));
    expect(siteSlots().filter((slot) => slot.kind === "computer-it")).toEqual([
      expect.objectContaining({ site: "HQ", title: "HQ · IT PC" }),
    ]);
    expect(siteSlots().find((slot) => slot.kind === "computer" && slot.site === "HQ")).toEqual(
      expect.objectContaining({ title: "HQ · Computer 1", label: "Computer 1" }),
    );
    expect(siteSlots().filter((slot) => slot.kind === "computer" || slot.kind.startsWith("computer-"))
      .filter((slot) => slot.kind !== "computer-it" && slot.site === "W08")).toHaveLength(5);
    expect(VAULT_SITES.map((site) => site.code)).not.toContain("R15");
  });

  it("lists each location's passwords by what they are for", () => {
    const kinds = siteKinds();
    expect(slotsForSite(kinds, "W08").map((slot) => slot.kind)).toEqual([
      "computer",
      "computer-2",
      "computer-3",
      "computer-4",
      "computer-5",
      "wifi",
      "door",
      "camera",
    ]);
    expect(slotsForSite(kinds, "HQ").map((slot) => slot.kind)).toEqual([
      "computer",
      "computer-2",
      "computer-3",
      "computer-4",
      "computer-5",
      "computer-it",
      "wifi",
      "door",
      "camera",
    ]);
    expect(slotsForSite(kinds, "W09").filter((slot) => slot.kind === "computer" || /^computer-\d+$/.test(slot.kind))).toHaveLength(4);
    expect(siteHeading(VAULT_SITES.find((site) => site.code === "W08")!)).toBe("W08 · Latrobe");
    expect(siteHeading(VAULT_SITES.find((site) => site.code === "HQ")!)).toBe("HQ");
  });

  it("leaves printers on Scanner Fleet", () => {
    expect(allSlots().some((slot) => /print|copier/i.test(`${slot.kind} ${slot.label} ${slot.title}`))).toBe(false);
  });

  it("keeps AWS, GitHub, hosting, and DNS as Admin-only General slots", () => {
    const adminKinds = DEFAULT_SECTIONS.flatMap((section) =>
      section.items.filter((item) => item.adminOnly).map((item) => item.kind),
    ).sort();
    expect(adminKinds).toEqual(
      ["aws", "computer-it", "convex", "github", "godaddy", "netlify", "scanner-mdm", "unifi", "vercel"].sort(),
    );
  });

  it("keeps company portals off the site grid", () => {
    expect(companySlots().some((slot) => slot.kind === "walmart")).toBe(true);
    expect(companySlots().every((slot) => !slot.site)).toBe(true);
    expect(allSlots().some((slot) => slot.kind === "computer" && slot.site === "W08")).toBe(true);
  });

  it("puts UniFi on IT & hosting, even if a saved catalog still has it under Selling & office", () => {
    expect(DEFAULT_SECTIONS[0].items.some((item) => item.kind === "unifi")).toBe(false);
    expect(DEFAULT_SECTIONS[1].items.map((item) => item.kind)).toContain("unifi");
    const saved = catalogOf([
      {
        ...DEFAULT_SECTIONS[0],
        items: [...DEFAULT_SECTIONS[0].items, { kind: "unifi", label: "UniFi console", placement: "card" }],
      },
      {
        ...DEFAULT_SECTIONS[1],
        items: DEFAULT_SECTIONS[1].items.filter((item) => item.kind !== "unifi"),
      },
      DEFAULT_SECTIONS[2],
    ]);
    expect(saved[0].items.some((item) => item.kind === "unifi")).toBe(false);
    expect(saved[1].items.map((item) => item.kind)).toEqual([
      "scanner-mdm",
      "jmk",
      "godaddy",
      "unifi",
      "comcast",
      "github",
      "netlify",
      "vercel",
      "convex",
      "aws",
      "mailbox",
      "vendor",
    ]);
    expect(DEFAULT_SECTIONS[1].hint).toBe("Portals, API keys, and developer accounts.");
  });

  it("puts Comcast on IT & hosting, even if a saved catalog still has it under Selling & office", () => {
    expect(DEFAULT_SECTIONS[0].items.some((item) => item.kind === "comcast")).toBe(false);
    expect(DEFAULT_SECTIONS[1].items.map((item) => item.kind)).toContain("comcast");
    const saved = catalogOf([
      {
        ...DEFAULT_SECTIONS[0],
        items: [...DEFAULT_SECTIONS[0].items, { kind: "comcast", label: "Comcast business", placement: "card" }],
      },
      {
        ...DEFAULT_SECTIONS[1],
        items: DEFAULT_SECTIONS[1].items.filter((item) => item.kind !== "comcast"),
      },
      DEFAULT_SECTIONS[2],
    ]);
    expect(saved[0].items.some((item) => item.kind === "comcast")).toBe(false);
    expect(saved[1].items.map((item) => item.kind)).toContain("comcast");
  });

  it("drops retired Selling & office slots even if a saved catalog still has them", () => {
    const kinds = ["atd", "quickbooks", "adp", "microsoft365", "indeed"];
    expect(DEFAULT_SECTIONS[0].items.some((item) => kinds.includes(item.kind))).toBe(false);
    const saved = catalogOf([
      {
        ...DEFAULT_SECTIONS[0],
        items: [
          ...DEFAULT_SECTIONS[0].items,
          { kind: "atd", label: "ATD / dealer", placement: "card" },
          { kind: "quickbooks", label: "QuickBooks", placement: "card" },
          { kind: "adp", label: "ADP / payroll", placement: "card" },
          { kind: "microsoft365", label: "Microsoft 365 / Outlook", placement: "card" },
          { kind: "indeed", label: "Indeed / hiring", placement: "card" },
        ],
      },
      DEFAULT_SECTIONS[1],
      DEFAULT_SECTIONS[2],
    ]);
    expect(saved[0].items.some((item) => kinds.includes(item.kind))).toBe(false);
  });

  it("names the sites section Locations even if a saved catalog still says Stores", () => {
    expect(DEFAULT_SECTIONS[2].title).toBe("Locations");
    const saved = catalogOf([{ ...DEFAULT_SECTIONS[2], title: "Stores" }]);
    expect(saved.find((section) => section.id === "sites")?.title).toBe("Locations");
  });

  it("drops TireTrack Admin and IE Price System even if a saved catalog still has them", () => {
    const kinds = ["tiretrack", "ie-price"];
    expect(DEFAULT_SECTIONS.some((section) => section.items.some((item) => kinds.includes(item.kind)))).toBe(false);
    const saved = catalogOf([
      DEFAULT_SECTIONS[0],
      {
        ...DEFAULT_SECTIONS[1],
        items: [
          { kind: "tiretrack", label: "TireTrack Admin", placement: "card" },
          { kind: "ie-price", label: "IE Price System", placement: "card" },
          ...DEFAULT_SECTIONS[1].items,
        ],
      },
      DEFAULT_SECTIONS[2],
    ]);
    expect(saved[1].items.some((item) => kinds.includes(item.kind))).toBe(false);
  });

  it("matches a filled site cell without mixing W08 and R10", () => {
    const w08 = { kind: "wifi", site: "W08" };
    const r10 = { kind: "wifi", site: "R10" };
    const slot = siteSlots().find((row) => row.kind === "wifi" && row.site === "W08")!;
    expect(matchSlot(slot, [w08, r10])).toEqual(w08);
    expect(slotKey("wifi", "W08")).not.toBe(slotKey("wifi", "R10"));
  });

  it("keeps several mailbox logins on the company list instead of one slot", () => {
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

  it("lets a location grow past the default desk count", () => {
    expect(slotsForSite(siteKinds(), "W08", 6).map((slot) => slot.kind)).toContain("computer-6");
    expect(unmatchedLogins([{ kind: "computer-6", site: "W08" } as never])).toEqual([]);
  });

  it("finds General slots by location as well as name", () => {
    const wifi = siteSlots().find((slot) => slot.kind === "wifi" && slot.site === "W08")!;
    expect(slotMatchesQuery(wifi, { title: "Store wifi", username: "IE-W08" }, "latrobe")).toBe(true);
    expect(slotMatchesQuery(wifi, { title: "Store wifi" }, "W08")).toBe(true);
    expect(slotMatchesQuery(wifi, { title: "Store wifi" }, "amazon")).toBe(false);
    expect(siteMatchesQuery(VAULT_SITES[2], siteKinds(), [{ kind: "wifi", site: "W08", title: "Store wifi" }], "latrobe")).toBe(
      true,
    );
    expect(sectionMatchesQuery(DEFAULT_SECTIONS[0], [{ kind: "walmart", title: "Walmart supplier" }], [], "walmart")).toBe(
      true,
    );
    expect(sectionMatchesQuery(DEFAULT_SECTIONS[2], [], VAULT_SITES, "R10")).toBe(true);
  });
});
