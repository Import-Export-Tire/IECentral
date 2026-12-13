import { describe, expect, it } from "vitest";
import { inventoryCsv } from "./CsvExport";

describe("inventoryCsv", () => {
  it("quotes cells and maps the site label", () => {
    const csv = inventoryCsv([
      {
        assetId: "IET-MON-000001",
        assetType: "monitor",
        status: "deployed",
        locationId: "loc-r10",
        manufacturer: 'Acer "R10"',
        model: "221V8LB",
        serialNumber: "SN1",
        description: "Front desk",
        notes: "ok",
      },
    ]);
    const lines = csv.split("\n");
    expect(lines[0]).toBe("type,status,site,manufacturer,model,serial,description,notes");
    expect(lines[1]).toContain("R10 · Everson");
    expect(lines[1]).toContain('"Acer ""R10"""');
  });
});
