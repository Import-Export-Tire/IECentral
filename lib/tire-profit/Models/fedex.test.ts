import { describe, expect, it } from "vitest";
import { isEsseyShipper, isMarketplaceShipment, parseFedexRows } from "./fedex";

describe("parseFedexRows", () => {
  it("keeps the PO column and Ref#2, and skips a store name sitting in a reference", () => {
    const lines = parseFedexRows([
      {
        "Original Ref#2": "40706510/36581736",
        "Original Ref#3/PO Number": "111-3060746-3176201",
        "Express or Ground Tracking ID": "1",
        "Net Charge Amount": "28.52",
        "Shipment Date": "20261001",
      },
      {
        "Original Ref#2": "111-8141064-0781849",
        "Original Ref#3/PO Number": "Amazon",
        "Express or Ground Tracking ID": "2",
        "Net Charge Amount": "19.51",
        "Shipment Date": "20261002",
      },
    ]);

    expect(lines[0].orderIds).toEqual(["111-3060746-3176201", "40706510/36581736"]);
    expect(lines[1].orderIds).toEqual(["111-8141064-0781849"]);
    expect(lines[1].store).toBe("amazon");
    expect(isMarketplaceShipment(lines[0])).toBe(true);
    expect(isMarketplaceShipment(lines[1])).toBe(true);
    expect(isMarketplaceShipment({ orderId: "Channel Advisor", sku: "", store: undefined })).toBe(true);
    expect(isMarketplaceShipment({ orderId: "23689031", sku: "" })).toBe(false);
    expect(isMarketplaceShipment({ orderId: "", sku: "" })).toBe(false);
    expect(isEsseyShipper("ESSEY TIRE CENTER")).toBe(true);
    expect(isEsseyShipper("Shipping Department")).toBe(false);
  });
});
