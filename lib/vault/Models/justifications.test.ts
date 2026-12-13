import { describe, expect, it } from "vitest";
import { DEFAULT_SECTIONS, allItems } from "./catalog";
import { justificationFor, VAULT_JUSTIFICATIONS } from "./justifications";

describe("general tab justifications", () => {
  it("covers every live General slot, including extra desks", () => {
    for (const item of allItems(DEFAULT_SECTIONS)) {
      const row = justificationFor(item.kind);
      expect(row, `missing justification for ${item.kind}`).toBeTruthy();
      expect(row?.audience).not.toBe("retired");
    }
    expect(justificationFor("computer-3")?.kind).toBe("computer");
    expect(justificationFor("aws")?.audience).toBe("admin");
    expect(justificationFor("wifi")?.audience).toBe("basic");
    expect(justificationFor("adp")?.audience).toBe("retired");
    expect(VAULT_JUSTIFICATIONS.length).toBeGreaterThanOrEqual(allItems(DEFAULT_SECTIONS).length);
  });
});
