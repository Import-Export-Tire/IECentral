import { describe, expect, it } from "vitest";
import { cameraRowForSite, cameraRowsToSeed, cameraSheetRows, cameraVaultRows } from "./cameraSheet";

describe("camera sheet", () => {
  it("keeps every camera-website site, including ones with no password yet", () => {
    expect(cameraSheetRows().map((row) => row.site).sort()).toEqual([
      "R10",
      "R20",
      "R25",
      "R30",
      "R35",
      "W07",
      "W08",
      "W09",
    ]);
  });

  it("only seeds Camera / NVR slots that already have a password", () => {
    const rows = cameraVaultRows();
    expect(rows.map((row) => row.site).sort()).toEqual(["R20", "R25", "R30", "R35", "W08"]);
    expect(rows.every((row) => row.kind === "camera" && row.password.length > 0)).toBe(true);
    expect(rows.every((row) => row.title.includes("Camera / NVR"))).toBe(true);
  });

  it("skips sites that already have a camera login", () => {
    expect(cameraRowsToSeed([{ kind: "camera", site: "W08" }]).map((row) => row.site)).not.toContain("W08");
  });

  it("carries system and meeting notes onto empty Chestnut and Everson slots", () => {
    const chestnut = cameraRowForSite("W09");
    const everson = cameraRowForSite("R10");
    expect(chestnut?.password).toBe("");
    expect(chestnut?.system).toMatch(/Hikvision/);
    expect(chestnut?.notes).toMatch(/Terry/);
    expect(everson?.notes).toMatch(/Everson warehouse/);
  });
});
