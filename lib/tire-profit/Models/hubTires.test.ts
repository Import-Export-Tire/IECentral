import { describe, expect, it } from "vitest";
import { catalogFromNames, resolveHubTire, skuCore } from "./hubTires";

const catalog = catalogFromNames([
  { itemId: "BS007157[", description: "275/50R22 111T BR ALENZA AS 02", mfgId: "BRIDG", mfgItem: "007157" },
  { itemId: "FS000185", description: "LT235/80R17/E 120R FI TRAN AT2", mfgId: "FIR", mfgItem: "000185" },
  { itemId: "VTGVT13623[", description: "235/75R15/XL 109T VT SUV", mfgId: "VTG", mfgItem: "VT13623" },
  { itemId: "LXST", description: "ST235/80R16", mfgId: "LXN", mfgItem: "LXST" },
]);

describe("hub tire names", () => {
  it("leaves a real OEA tire alone", () => {
    expect(resolveHubTire("LXST", "ST235/80R16", "BR 007157 (1)", catalog)).toEqual({
      itemId: "LXST",
      description: "ST235/80R16",
    });
  });

  it("maps a Tire Hub FedEx SKU onto the OEA tire", () => {
    expect(resolveHubTire("TH", "TH DROPSHIP", "BR 007157 (1)", catalog)).toEqual({
      itemId: "BS007157[",
      description: "275/50R22 111T BR ALENZA AS 02",
    });
    expect(resolveHubTire("TH", "TH DROPSHIP", "FS 000185 (1)", catalog).itemId).toBe("FS000185");
    expect(resolveHubTire("NGT", "NGT DROPSHIP", "VT 13623 (1)", catalog).itemId).toBe("VTGVT13623[");
  });

  it("still lists by manufacturer SKU when OEA has never seen that tire", () => {
    expect(resolveHubTire("TH", "TH DROPSHIP", "BR 001475 (2)", catalog)).toEqual({
      itemId: "BR001475",
      description: "BR 001475",
    });
  });

  it("strips qty and program suffixes from the label", () => {
    expect(skuCore("FS 009166_T")).toBe("FS 009166");
    expect(skuCore("135045_N")).toBe("135045");
    expect(skuCore("BR 007157 (1)")).toBe("BR 007157");
  });

  it("keeps TH when the label has no SKU", () => {
    expect(resolveHubTire("TH", "TH DROPSHIP", "", catalog)).toEqual({
      itemId: "TH",
      description: "TH DROPSHIP",
    });
  });
});
