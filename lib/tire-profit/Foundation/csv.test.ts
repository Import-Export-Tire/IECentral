import { describe, expect, it } from "vitest";
import { parseCsvTable } from "./csv";

describe("parseCsvTable", () => {
  it("does not treat inch marks in a description as opening a quoted field", () => {
    const table = parseCsvTable('Item,Desc,Account Id\nLXST,32" mud tire,3168\n');
    expect(table[1]).toEqual(["LXST", '32" mud tire', "3168"]);
  });
});
