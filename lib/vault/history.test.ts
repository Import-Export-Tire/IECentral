import { describe, expect, it } from "vitest";
import { describeFieldChanges, describeShareChanges } from "./history";

describe("vault history copy", () => {
  it("names changed fields and never includes the password value", () => {
    const summary = describeFieldChanges(
      {
        title: "Walmart",
        username: "old",
        url: "https://walmart.com",
        password: "aaa",
        notes: "",
      },
      {
        title: "Walmart",
        username: "new",
        url: "https://walmart.com",
        password: "bbb",
        notes: "",
      },
    );
    expect(summary).toBe("Changed username and password");
    expect(summary).not.toContain("aaa");
    expect(summary).not.toContain("bbb");
  });

  it("describes people added and removed on a shared login", () => {
    const summary = describeShareChanges(
      [{ userId: "a", access: "read", name: "Alex" }],
      [
        { userId: "a", access: "write", name: "Alex" },
        { userId: "b", access: "read", name: "Sam" },
      ],
    );
    expect(summary).toContain("Changed to Write for Alex");
    expect(summary).toContain("Added Read for Sam");
  });
});
