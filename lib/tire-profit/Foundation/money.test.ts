import { describe, expect, it } from "vitest";
import { money, plContribution } from "./money";

describe("money", () => {
  it("reads Excel accounting negatives", () => {
    expect(money("(16.95)")).toBe(-16.95);
    expect(money(" (15.20)")).toBe(-15.2);
    expect(money(" 136.84 ")).toBe(136.84);
    expect(money(" -   ")).toBe(0);
    expect(money("-")).toBe(0);
  });
});

describe("plContribution", () => {
  it("shows costs as negative and credits as positive, matching net", () => {
    expect(plContribution("in", 300)).toBe(300);
    expect(plContribution("out", 100)).toBe(-100);
    expect(plContribution("out", -5)).toBe(5);
    expect(plContribution("out", 0)).toBe(0);
    expect(plContribution("in", -248.99)).toBe(-248.99);
  });
});
