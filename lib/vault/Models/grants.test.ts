import { describe, expect, it } from "vitest";
import { DEFAULT_SECTIONS } from "./catalog";
import {
  canViewCatalogLogin,
  filterSectionsForViewer,
  grantedSiteCodes,
  peopleForSection,
  peopleForSite,
} from "./grants";

const MANAGER = "user_manager";
const OTHER = "user_other";
const grants = [
  { sectionKey: "portals", userId: MANAGER, name: "Pat", email: "pat@ietires.com" },
  { sectionKey: "sites", site: "W08", userId: MANAGER, name: "Pat", email: "pat@ietires.com" },
  { sectionKey: "sites", site: "R10", userId: OTHER, name: "Sam", email: "sam@ietires.com" },
];

describe("vault grants", () => {
  it("lets every Basic user see the same company catalog", () => {
    const sections = filterSectionsForViewer(DEFAULT_SECTIONS, {
      isAdmin: false,
      userId: MANAGER,
      grants: [],
    });
    expect(sections).toHaveLength(DEFAULT_SECTIONS.length);
    expect(grantedSiteCodes(grants, MANAGER, "sites")).toEqual(new Set(["W08"]));
    expect(canViewCatalogLogin({ kind: "walmart" }, DEFAULT_SECTIONS, { isAdmin: false, userId: MANAGER, grants: [] })).toBe(
      true,
    );
    expect(canViewCatalogLogin({ kind: "wifi", site: "W08" }, DEFAULT_SECTIONS, { isAdmin: false, userId: MANAGER, grants: [] })).toBe(
      true,
    );
    expect(
      canViewCatalogLogin({ kind: "computer-3", site: "W08" }, DEFAULT_SECTIONS, { isAdmin: false, userId: MANAGER, grants: [] }),
    ).toBe(true);
    expect(canViewCatalogLogin({ kind: "wifi", site: "R10" }, DEFAULT_SECTIONS, { isAdmin: false, userId: MANAGER, grants: [] })).toBe(
      true,
    );
    expect(canViewCatalogLogin({ kind: "aws" }, DEFAULT_SECTIONS, { isAdmin: false, userId: MANAGER, grants: [] })).toBe(
      false,
    );
    expect(sections.some((section) => section.items.some((item) => item.kind === "aws"))).toBe(false);
    expect(sections.some((section) => section.items.some((item) => item.kind === "wifi"))).toBe(true);
  });

  it("lets a vault admin see every general section and location", () => {
    const sections = filterSectionsForViewer(DEFAULT_SECTIONS, { isAdmin: true, userId: MANAGER, grants: [] });
    expect(sections).toHaveLength(DEFAULT_SECTIONS.length);
    expect(canViewCatalogLogin({ kind: "wifi", site: "R35" }, DEFAULT_SECTIONS, { isAdmin: true, userId: MANAGER, grants: [] })).toBe(
      true,
    );
    expect(canViewCatalogLogin({ kind: "aws" }, DEFAULT_SECTIONS, { isAdmin: true, userId: MANAGER, grants: [] })).toBe(
      true,
    );
    expect(sections.some((section) => section.items.some((item) => item.kind === "aws"))).toBe(true);
  });

  it("lists people on a section or a single location", () => {
    expect(peopleForSection(grants, "portals").map((row) => row.name)).toEqual(["Pat"]);
    expect(peopleForSite(grants, "sites", "W08").map((row) => row.name)).toEqual(["Pat"]);
    expect(peopleForSite(grants, "sites", "R10").map((row) => row.name)).toEqual(["Sam"]);
  });
});
