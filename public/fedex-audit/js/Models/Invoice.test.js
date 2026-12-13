import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const Invoice = require("./Invoice.js");

const HEADER =
  "Express or Ground Tracking ID,Original Customer Reference,Bill to Account Number,Net Charge Amount,Invoice Number,Tracking ID Charge Description,Tracking ID Charge Amount,Recipient Name,Dim Length,Dim Width,Dim Height,Actual Weight Amount";

describe("FedexInvoice", function () {
  it("reads a Billing CSV into a shipment with AHS-Weight", function () {
    var csv =
      HEADER +
      "\n" +
      "382695903708,FS014356,123,40.00,940550715,Add'l Handling-Weight,14.06,Acme,25,25,8,60";
    var rows = Invoice.parseTextFile(csv, "test.csv");
    expect(rows).toHaveLength(1);
    expect(rows[0].trackingId).toBe("382695903708");
    expect(rows[0].customerReference).toBe("FS014356");
    expect(rows[0].invoiceNumber).toBe("940550715");
    expect(rows[0].additionalHandlingWeight).toBe(14.06);
    expect(rows[0].dimHeight).toBe(8);
    expect(rows[0].actualWeight).toBe(60);
  });

  it("rejects a file that is not a FedEx invoice export", function () {
    expect(function () {
      Invoice.parseTextFile("hello,world\n1,2", "notes.csv");
    }).toThrow(/FedEx invoice export/);
  });
});
