import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const Catalog = require("./Catalog.js");

function shipment(partial) {
  return Object.assign(
    {
      customerReference: "",
      ref2: "",
      ref3: "",
      recipientName: "",
      recipientCompany: "",
      dimLength: null,
      dimWidth: null,
      dimHeight: null,
    },
    partial
  );
}

describe("FedexCatalog", function () {
  it("strips seller suffix and spaces on Item ID", function () {
    expect(Catalog.compactId(" vrCVC275_A ")).toBe("VRCVC275");
  });

  it("joins Original Customer Reference before ref2 / ref3", function () {
    var keys = Catalog.keysFromShipment(
      shipment({ customerReference: "FS014356", ref2: "OTHER", ref3: "PO-1" })
    );
    expect(keys[0]).toBe("FS014356");
    expect(keys.indexOf("OTHER")).toBeGreaterThan(-1);
  });

  it("packs a billed pair as OD × OD × 2×SW", function () {
    var row = { od: 25, sw: 9, weight: 20, itemId: "VRCVC275", seller: "IET" };
    var pack = shipment({ dimLength: 25, dimWidth: 25, dimHeight: 18 });
    expect(Catalog.looksLikePair(pack, row)).toBe(true);
    expect(Catalog.packQty(pack, row)).toBe(2);
    var carton = Catalog.cartonFromRow(row, 2);
    expect(carton.dimHeight).toBe(18);
    expect(carton.weight).toBe(40);
    expect(carton.pair).toBe(true);
  });

  it("packs a billed single as OD × OD × SW", function () {
    var row = { od: 25, sw: 8, weight: 49, itemId: "FS014356", seller: "IET" };
    var pack = shipment({ dimLength: 25, dimWidth: 25, dimHeight: 8 });
    expect(Catalog.looksLikeSingle(pack, row)).toBe(true);
    expect(Catalog.packQty(pack, row)).toBe(1);
    var carton = Catalog.cartonFromRow(row, 1);
    expect(carton.dimHeight).toBe(8);
    expect(carton.weight).toBe(49);
    expect(carton.pair).toBe(false);
  });

  it("does not treat a SKU suffix like -2 as pack qty", function () {
    var row = { od: 25, sw: 8, weight: 49 };
    var pack = shipment({
      customerReference: "PI482310030015-2",
      dimLength: 25,
      dimWidth: 25,
      dimHeight: 8,
    });
    expect(Catalog.packQty(pack, row)).toBe(1);
  });
});
