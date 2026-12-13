import { describe, expect, it } from "vitest";
import { marketplaceIdFor, parseOea, parseOeaRows } from "./oea";

function row(overrides: Record<string, string> = {}) {
  return {
    "Item Id": "LXST",
    "Item Description": "tire",
    "Account Id": "3671",
    "Abbreviated Name": "WALMART",
    "Inv Id": "C01FEN",
    "PO Id": "12912761416",
    "Trn Pur": "Sld",
    "Qty Sl/Rc": "-2",
    "U/Cost FET/In": "32.33",
    "Ext Cost FET In": "-64.66",
    "U/Sell FET/In": "65.58",
    "Ext Sell FET In": "-131.16",
    "Activity Date": "10/1/26",
    ...overrides,
  };
}

describe("parseOea", () => {
  it("keeps marketplace Sld and Adj/RS only", () => {
    const parsed = parseOea([
      row(),
      row({ "Trn Pur": "Adj/RS", "Inv Id": "C0RET", "Qty Sl/Rc": "2", "Ext Sell FET In": "131.16", "Ext Cost FET In": "64.66" }),
      row({ "Account Id": "9999", "Abbreviated Name": "STORE" }),
      row({ "Trn Pur": "ReS" }),
      row({ "Trn Pur": "TrI" }),
      row({ "Account Id": "3168", "Abbreviated Name": "AMAZON", "Inv Id": "C0AMZ" }),
      row({ "Account Id": "1119", "Abbreviated Name": "Ebay", "Inv Id": "C0EB" }),
    ]);

    expect(parsed.read).toBe(7);
    expect(parsed.kept).toBe(4);
    expect(parsed.droppedOtherAccount).toBe(1);
    expect(parsed.droppedOtherPurpose).toBe(2);
    expect(parsed.lines.map((line) => [line.accountId, line.purpose, line.isReturn])).toEqual([
      ["3671", "Sld", false],
      ["3671", "Adj/RS", true],
      ["3168", "Sld", false],
      ["1119", "Sld", false],
    ]);
    expect(parsed.lines[2].marketplace).toBe("Amazon");
    expect(parsed.lines[3].marketplace).toBe("eBay");
  });

  it("labels Walmart from the account id when the name is junk", () => {
    const [line] = parseOeaRows([row({ "Abbreviated Name": "5805FL08" })]);
    expect(line.marketplace).toBe("Walmart");
    expect(marketplaceIdFor("3168")).toBe("amazon");
    expect(marketplaceIdFor("1119")).toBe("ebay");
    expect(marketplaceIdFor("3671")).toBe("walmart");
  });
});
