import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const Catalog = require("./Catalog.js");
globalThis.FedexCatalog = Catalog;
const Audit = require("./Audit.js");

function indexFor(row) {
  return Catalog.indexFromJson({
    items: [
      {
        k: Catalog.compactId(row.id),
        id: row.id,
        s: row.s,
        w: row.w,
        od: row.od,
        sw: row.sw,
      },
    ],
  });
}

function ship(partial) {
  return Object.assign(
    {
      trackingId: "T1",
      invoiceNumber: "940",
      customerReference: "",
      ref2: "",
      ref3: "",
      isPickup: false,
      oversizeAmount: 0,
      additionalHandlingDimension: 0,
      additionalHandlingWeight: 0,
      actualWeight: null,
      ratedWeight: null,
      dimLength: null,
      dimWidth: null,
      dimHeight: null,
      longestSide: null,
      secondLongest: null,
      lengthPlusGirth: null,
      netCharge: 0,
      charges: [],
    },
    partial
  );
}

function girth(l, w, h) {
  var dims = [l, w, h].sort(function (a, b) {
    return b - a;
  });
  return {
    dimLength: l,
    dimWidth: w,
    dimHeight: h,
    longestSide: dims[0],
    secondLongest: dims[1],
    lengthPlusGirth: dims[0] + 2 * dims[1] + 2 * dims[2],
  };
}

describe("FedexAudit", function () {
  it("lists a single when catalog weight is 50 lb or less and AHS-Weight was billed", function () {
    var catalog = indexFor({ id: "FS014356", s: "IET", w: 49, od: 25, sw: 8 });
    var result = Audit.audit(
      [
        ship(
          Object.assign(girth(25, 25, 8), {
            trackingId: "382695903708",
            customerReference: "FS014356",
            additionalHandlingWeight: 14.06,
            actualWeight: 60,
          })
        ),
      ],
      catalog
    );
    var row = result.shipments[0];
    expect(row.flags.map(function (f) { return f.id; })).toEqual(["catalog_weight"]);
    expect(Audit.listed(row)).toBe(true);
    expect(row.packType).toBe("single");
  });

  it("hides a single when catalog weight is over 50 lb", function () {
    var catalog = indexFor({ id: "HEAVY1", s: "IET", w: 53, od: 25, sw: 8 });
    var result = Audit.audit(
      [
        ship(
          Object.assign(girth(25, 25, 8), {
            customerReference: "HEAVY1",
            additionalHandlingWeight: 14.06,
            actualWeight: 60,
          })
        ),
      ],
      catalog
    );
    expect(result.shipments[0].flags).toEqual([]);
    expect(Audit.listed(result.shipments[0])).toBe(false);
  });

  it("lists a double for AHS-Dim even when the pair carton still qualifies", function () {
    var catalog = indexFor({ id: "VRCVC275", s: "IET", w: 20, od: 25, sw: 9 });
    var result = Audit.audit(
      [
        ship(
          Object.assign(girth(25, 25, 18), {
            trackingId: "382696459666",
            customerReference: "VRCVC275",
            additionalHandlingDimension: 9.62,
            actualWeight: 45,
          })
        ),
      ],
      catalog
    );
    var row = result.shipments[0];
    expect(row.packType).toBe("double");
    expect(row.catalogCarton.meetsDimension).toBe(true);
    expect(row.flags.map(function (f) { return f.id; })).toEqual(["catalog_dimension"]);
    expect(Audit.listed(row)).toBe(true);
  });

  it("hides a single whose catalog carton still meets AHS-Dim", function () {
    var catalog = indexFor({ id: "AHADH73", s: "IET", w: 30, od: 34, sw: 11 });
    var result = Audit.audit(
      [
        ship(
          Object.assign(girth(34, 34, 11), {
            trackingId: "382606453340",
            customerReference: "AHADH73",
            additionalHandlingDimension: 9.62,
          })
        ),
      ],
      catalog
    );
    expect(result.shipments[0].catalogCarton.meetsDimension).toBe(true);
    expect(result.shipments[0].flags).toEqual([]);
    expect(Audit.listed(result.shipments[0])).toBe(false);
  });

  it("skips pickup rows and unmatched SKUs", function () {
    var catalog = indexFor({ id: "FS014356", s: "IET", w: 49, od: 25, sw: 8 });
    var result = Audit.audit(
      [
        ship(
          Object.assign(girth(25, 25, 8), {
            customerReference: "FS014356",
            additionalHandlingWeight: 14.06,
            isPickup: true,
          })
        ),
        ship(
          Object.assign(girth(25, 25, 8), {
            customerReference: "NO-SUCH-SKU",
            additionalHandlingWeight: 14.06,
          })
        ),
      ],
      catalog
    );
    expect(result.shipments.every(function (row) { return row.flags.length === 0; })).toBe(true);
  });
});
