import { describe, expect, it } from "vitest";
import {
  belongsAtHq,
  catalogCaption,
  filterAssets,
  formatAssetId,
  formatCatalogId,
  idPrefixForCode,
  isInScopeSite,
  isKnownAssetType,
  isKnownStatus,
  isValidAssetId,
  modelKey,
  modelName,
  siteLabel,
  statusChoices,
  statusLabel,
  maxSequenceForCode,
  nextSequence,
  normalizeSerial,
  typeCodeFor,
  type Asset,
} from "./Register";

const SAMPLE_ASSETS: Asset[] = [
  {
    assetId: "IET-PC-000042",
    assetType: "computer",
    status: "deployed",
    manufacturer: "Dell",
    model: "OptiPlex 5090",
    serialNumber: "EX-SN-PC-0042",
    locationId: "loc-w08",
    assignedTo: { displayName: "Alex Rivera" },
  },
  {
    assetId: "IET-SCN-000004",
    assetType: "barcode-scanner",
    status: "deployed",
    manufacturer: "ScanExample",
    model: "SE-1900-BT",
    serialNumber: "EX-SN-SCN-0004",
    locationId: "loc-w08",
  },
  {
    assetId: "IET-MHE-000012",
    assetType: "material-handling",
    status: "deployed",
    manufacturer: "ExampleLift",
    model: "OP-32",
    serialNumber: "EX-SN-MHE-0012",
    locationId: "loc-w08",
  },
  {
    assetId: "IET-PRN-000007",
    assetType: "printer",
    status: "deployed",
    manufacturer: "Kyocera",
    model: "ECOSYS P3145dn",
    serialNumber: "EX-SN-PRN-0007",
    locationId: "loc-r20",
  },
  {
    assetId: "IET-MON-000015",
    assetType: "monitor",
    status: "deployed",
    manufacturer: "ViewExample",
    model: "VE-24-IPS",
    serialNumber: "EX-SN-MON-0015",
    locationId: "loc-w08",
    assignedTo: { displayName: "Alex Rivera" },
  },
  {
    assetId: "IET-NET-000003",
    assetType: "network-device",
    status: "deployed",
    manufacturer: "ExampleNet",
    model: "EN-24P-PoE",
    serialNumber: "EX-SN-NET-0003",
    locationId: "loc-w08",
  },
];

describe("filterAssets", () => {
  it("keeps every sample when site is all and query is empty", () => {
    expect(filterAssets(SAMPLE_ASSETS, "all", "")).toHaveLength(SAMPLE_ASSETS.length);
  });

  it("filters by site", () => {
    const rows = filterAssets(SAMPLE_ASSETS, "loc-r20", "");
    expect(rows.map((row) => row.assetId)).toEqual(["IET-PRN-000007"]);
  });

  it("filters by serial", () => {
    const rows = filterAssets(SAMPLE_ASSETS, "all", "EX-SN-MHE-0012");
    expect(rows.map((row) => row.assetId)).toEqual(["IET-MHE-000012"]);
  });

  it("filters by assigned person name", () => {
    const rows = filterAssets(SAMPLE_ASSETS, "all", "alex rivera");
    expect(rows.map((row) => row.assetId).sort()).toEqual(["IET-MON-000015", "IET-PC-000042"]);
  });
});

describe("catalogCaption", () => {
  it("joins make, model, and type", () => {
    expect(catalogCaption({
      manufacturer: "Lenovo",
      model: "10VG000SUS",
      assetType: "computer",
    })).toBe("Lenovo 10VG000SUS · Computer");
  });
});

describe("modelName", () => {
  it("shows only the model", () => {
    expect(modelName({ manufacturer: "Intel", model: "NUC11PAHi7" })).toBe("NUC11PAHi7");
    expect(modelName({ manufacturer: "Acer", model: "" })).toBe("—");
    expect(modelName({ manufacturer: "Ubiquiti", model: null })).toBe("—");
  });
});

describe("HQ site", () => {
  it("treats HQ as its own in-scope location", () => {
    expect(isInScopeSite("loc-hq")).toBe(true);
    expect(isInScopeSite("HQ")).toBe(true);
    expect(siteLabel("loc-hq")).toBe("HQ");
    expect(belongsAtHq({ locationId: "HQ" })).toBe(true);
    expect(belongsAtHq({ locationId: "loc-w08", description: "HQ front office PC" })).toBe(true);
    expect(belongsAtHq({ locationId: "loc-w08", description: "W08 Dan workstation" })).toBe(false);
  });
});

describe("asset IDs", () => {
  it("formats a padded IET id", () => {
    expect(formatAssetId("PC", 42)).toBe("IET-PC-000042");
    expect(formatCatalogId(7)).toBe("cat-000007");
    expect(idPrefixForCode("CAT")).toBe("cat-");
    expect(idPrefixForCode("EVT")).toBe("IET-EVT-");
    expect(idPrefixForCode("PC")).toBe("IET-PC-");
  });

  it("rejects a bad type code", () => {
    expect(() => formatAssetId("pc", 1)).toThrow(/Invalid type code/);
  });

  it("never reuses an existing sequence", () => {
    const existing = ["IET-PC-000001", "IET-PC-000042", "IET-PRN-000007"];
    expect(maxSequenceForCode(existing, "PC")).toBe(42);
    expect(nextSequence(1, existing, "PC")).toBe(43);
    expect(nextSequence(50, existing, "PC")).toBe(50);
    expect(nextSequence(undefined, [], "EVT")).toBe(1);
  });

  it("maps types to codes and validates known values", () => {
    expect(typeCodeFor("computer")).toBe("PC");
    expect(typeCodeFor("barcode-scanner")).toBe("SCN");
    expect(() => typeCodeFor("toaster")).toThrow(/Unknown asset type/);
    expect(isKnownAssetType("printer")).toBe(true);
    expect(isKnownStatus("deployed")).toBe(true);
    expect(isKnownStatus("stored")).toBe(false);
    expect(statusLabel("repair")).toBe("Maintenance");
    expect(statusChoices().map((row) => row.id)).not.toContain("spare");
    expect(statusChoices().map((row) => row.id)).not.toContain("inventory");
    expect(statusChoices("spare").some((row) => row.id === "spare")).toBe(true);
    expect(isInScopeSite("loc-w08")).toBe(true);
    expect(isInScopeSite("loc-r15")).toBe(false);
    expect(isValidAssetId("IET-PC-000042")).toBe(true);
    expect(isValidAssetId("W08-001")).toBe(false);
  });

  it("normalizes serials", () => {
    expect(normalizeSerial("  abc  ")).toBe("abc");
    expect(normalizeSerial("")).toBeUndefined();
    expect(normalizeSerial("   ")).toBeUndefined();
  });

  it("builds a stable catalog key", () => {
    expect(modelKey({
      assetType: "monitor",
      manufacturer: " Acer ",
      model: "221V8LB",
    })).toBe("monitor||acer|221v8lb");
  });
});
