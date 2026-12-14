import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("convex contract", () => {
  it("this folder has every keepModules file and safe assignScanner args", () => {
    const script = path.resolve("scripts/checkConvexHealth.mjs");
    const result = spawnSync(process.execPath, [script, "--local"], {
      encoding: "utf8",
      cwd: path.resolve("."),
    });
    expect(result.status, result.stdout + result.stderr).toBe(0);
  });
});
