import { describe, expect, it } from "vitest";
import { isPaidClaimStatus, looksLikeClaims, parseClaimRows } from "./claims";

const activity = {
  "Payer Account": "119692466",
  TrackingId: "384024746753",
  ClaimAmount: "150.00",
  ClaimNumber: "C-262013715",
  ClaimStatus: "PAY",
  ClaimType: "Loss",
  CustomerReferenceNumber: "114-7528243-7373018",
  "Total Amount Paid": "100.00",
};

describe("parseClaimRows", () => {
  it("keeps IET paid claims and drops AOT", () => {
    expect(looksLikeClaims([activity])).toBe(true);
    const lines = parseClaimRows([
      activity,
      { ...activity, TrackingId: "1", ClaimStatus: "DECLINE", "Total Amount Paid": "0.00", ClaimNumber: "C-DECLINE" },
      { ...activity, "Payer Account": "209023135", TrackingId: "2", ClaimNumber: "C-AOT" },
      {
        "Tracking Number": "383969581021",
        "Case Number": "C-261609217",
        "Status Type": "Paid",
        "Payment Amount": "100.00",
        "Claim Amount": "150.00",
        "Customer Reference Number": "113-7774117-9261051",
      },
    ]);
    expect(lines).toHaveLength(3);
    expect(lines.map((line) => line.claimNumber)).toEqual(["C-262013715", "C-DECLINE", "C-261609217"]);
    expect(lines[0].isPaid).toBe(true);
    expect(lines[0].paid).toBe(100);
    expect(lines[1].isPaid).toBe(false);
    expect(lines[2].isPaid).toBe(true);
    expect(lines[2].trackingId).toBe("383969581021");
  });

  it("books the payment date and still covers an open claim filed later", () => {
    const lines = parseClaimRows([
      {
        "Payer Account": "119692466",
        TrackingId: "1",
        ClaimNumber: "C-PAID",
        ClaimStatus: "PAY",
        "Total Amount Paid": "100.00",
        "Payment Date (dd/mm/yyyy)": "27/10/2026",
        "Claim Resolution Date (dd/mm/yyyy)": "26/10/2026",
        "Claim File Date (dd/mm/yyyy)": "14/10/2026",
      },
      {
        "Payer Account": "119692466",
        TrackingId: "2",
        ClaimNumber: "C-OPEN",
        ClaimStatus: "",
        "Total Amount Paid": "",
        "Claim File Date (dd/mm/yyyy)": "13/11/2026",
        "Ship Date (dd/mm/yyyy)": "02/11/2026",
      },
    ]);
    expect(lines[0].date).toBe("2026-10-27");
    expect(lines[0].activityDate).toBe("2026-10-27");
    expect(lines[0].isPaid).toBe(true);
    expect(lines[1].isPaid).toBe(false);
    expect(lines[1].activityDate).toBe("2026-11-13");
  });

  it("does not treat close-no-payment as paid even though the word pay appears", () => {
    expect(isPaidClaimStatus("CLOSE NO PAYMENT", 0)).toBe(false);
    expect(isPaidClaimStatus("CLOSE NO PAYMENT", 50)).toBe(false);
    expect(isPaidClaimStatus("PAY", 100)).toBe(true);
    expect(isPaidClaimStatus("Denied", 100)).toBe(false);
  });
});
