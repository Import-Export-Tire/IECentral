import { describe, expect, it } from "vitest";
import { qtyLayoutFor } from "./QtyLayout";

describe("qtyLayoutFor", () => {
  it("uses one digit when every count is a single figure", () => {
    const layout = qtyLayoutFor(
      [{ items: [{ hereBySite: { "loc-r10": 2 }, countTotal: 4 }] }],
      "loc-r10",
    );
    expect(layout).toEqual({ qtyCh: 1, slackCh: 0 });
  });

  it("pads to the widest count on screen, capped at 4", () => {
    const layout = qtyLayoutFor(
      [{
        items: [
          { hereBySite: { "loc-w08": 12 }, countTotal: 12 },
          { hereBySite: { "loc-w08": 1 }, countTotal: 3 },
        ],
      }],
      "loc-w08",
    );
    expect(layout.qtyCh).toBe(2);
    expect(layout.slackCh).toBe(1);
  });
});
