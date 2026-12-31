import { describe, it, expect } from "vitest";
import {
  canViewScannerUsage,
  displayPersonName,
  fleetManagerId,
  groupPersonActions,
  formatTapAt,
  formatUsageAgo,
  hasUsageWindows,
  isScannerFleetManager,
  isTrackedAction,
  ALL_FILTER,
  MANAGERS_FILTER,
  peopleForFilter,
  peopleLine,
  periodSnapshot,
  splitFleetManagers,
  demoUsageSummary,
  summarizeUsage,
  usageFilterOptions,
  usageVerdict,
  USAGE_CONTROLS,
} from "./usage";

const NOW = 1_700_000_000_000;

describe("scanner usage", () => {
  it("only George, Terry, and Connor can open the sheet", () => {
    expect(canViewScannerUsage("chill@ietires.com")).toBe(true);
    expect(canViewScannerUsage("techsupport@ietires.com")).toBe(true);
    expect(canViewScannerUsage("terry@ietires.com")).toBe(true);
    expect(canViewScannerUsage("george@ietires.com")).toBe(true);
    expect(canViewScannerUsage("George@BlackAndRoundConsulting.com")).toBe(true);
    expect(canViewScannerUsage("cass@ietires.com")).toBe(false);
    expect(canViewScannerUsage("")).toBe(false);
  });

  it("groups Ethan, Mark, and Travis as the scanner managers", () => {
    expect(fleetManagerId("emon.myers13@gmail.com", "Ethan Myers")).toBe("ethan");
    expect(fleetManagerId("ethan@ietires.com", "")).toBe("ethan");
    expect(fleetManagerId("", "Ethan")).toBe("ethan");
    expect(fleetManagerId("mark@ietires.com", "Mark Myers")).toBe("mark");
    expect(fleetManagerId("", "Mark")).toBe("mark");
    expect(fleetManagerId("travis@ietires.com", "Travis Erwin")).toBe("travis");
    expect(fleetManagerId("traviserwin062308@yahoo.com", "")).toBe("travis");
    expect(isScannerFleetManager("terry@ietires.com", "Terry Myers")).toBe(false);
    expect(isScannerFleetManager("chill@ietires.com", "Connor Hill")).toBe(false);

    const split = splitFleetManagers([
      {
        name: "Travis",
        email: "travis@ietires.com",
        workCount: 4,
        failCount: 0,
        clickCount: 6,
        lastAt: NOW,
        topAction: "Assign",
        actions: [
          { action: "assign", label: "Assign", count: 4 },
          { action: "nav_scanner_fleet", label: "Opened Scanner Fleet", count: 2 },
        ],
      },
      {
        name: "Connor Hill",
        email: "chill@ietires.com",
        workCount: 1,
        failCount: 0,
        clickCount: 1,
        lastAt: NOW,
        topAction: "Assign",
        actions: [{ action: "assign", label: "Assign", count: 1 }],
      },
    ]);
    expect(split.managers.map((p) => p.name)).toEqual(["Ethan Myers", "Mark Myers", "Travis Erwin"]);
    expect(split.managers[0]).toMatchObject({ clickCount: 0, email: "" });
    expect(split.managers[1]).toMatchObject({ clickCount: 0, email: "" });
    expect(split.managers[2]).toMatchObject({ name: "Travis Erwin", workCount: 4, clickCount: 6 });
    expect(split.others.map((p) => p.name)).toEqual(["Connor Hill"]);

    const options = usageFilterOptions(split.managers.concat(split.others));
    expect(options[0]).toEqual({ id: ALL_FILTER, label: "All" });
    expect(options.map((o) => o.label)).toEqual(["All", "Managers", "Connor Hill", "Travis Erwin"]);
    expect(displayPersonName("travis@ietires.com", "Travis")).toBe("Travis Erwin");
    expect(peopleLine([{ name: "Connor Hill", email: "chill@ietires.com", count: 2, lastAt: NOW }])).toBe("Connor Hill");
    expect(peopleForFilter(split.managers.concat(split.others), MANAGERS_FILTER).map((p) => p.name)).toEqual([
      "Ethan Myers",
      "Mark Myers",
      "Travis Erwin",
    ]);
    expect(peopleForFilter(split.others, "chill@ietires.com").map((p) => p.name)).toEqual(["Connor Hill"]);
    const all = peopleForFilter(split.managers.concat(split.others), ALL_FILTER);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ name: "Everyone", workCount: 5, clickCount: 7, detail: "Travis Erwin and Connor Hill" });
  });

  it("counts named clicks per control", () => {
    const summary = summarizeUsage([
      { action: "login", userName: "Terry Myers", userEmail: "terry@ietires.com", createdAt: 2 },
      { action: "login", userName: "Connor Hill", userEmail: "chill@ietires.com", createdAt: 3 },
      { action: "login", userName: "Connor Hill", userEmail: "chill@ietires.com", createdAt: 4 },
      { action: "nav_scanner_fleet", userName: "Terry Myers", userEmail: "terry@ietires.com", createdAt: 5 },
      { action: "assign", userName: "Terry Myers", userEmail: "terry@ietires.com", createdAt: 6 },
      { action: "assign", userName: "Warehouse Manager", userEmail: "managerw08@ietires.com", createdAt: 7 },
      { action: "unknown", userName: "Nope", userEmail: "x@y.z", createdAt: 8 },
    ], NOW);
    expect(summary.logins.total).toBe(3);
    expect(summary.logins.people[0]).toMatchObject({ name: "Connor Hill", count: 2 });
    expect(summary.fleet.find((r) => r.action === "assign")?.total).toBe(2);
    expect(summary.fleet.find((r) => r.action === "nav_scanner_fleet")?.people[0].name).toBe("Terry Myers");
    expect(summary.totalClicks).toBe(3);
    expect(summary.uniquePeople).toBe(3);
    expect(summary.windows!.all.people.map((p) => p.name)).toEqual([
      "Terry Myers",
      "Warehouse Manager",
      "Connor Hill",
    ]);
    expect(isTrackedAction("assign")).toBe(true);
    expect(isTrackedAction("wipe")).toBe(false);
    expect(USAGE_CONTROLS.some((c) => c.action === "nav_scanner_fleet")).toBe(true);
  });

  it("separates real jobs from browsing and failed saves", () => {
    const summary = summarizeUsage([
      { action: "nav_scanner_fleet", userName: "Terry", userEmail: "terry@ietires.com", createdAt: NOW - 1000 },
      { action: "assign", userName: "Terry", userEmail: "terry@ietires.com", createdAt: NOW - 900 },
      { action: "assign_fail", userName: "Terry", userEmail: "terry@ietires.com", createdAt: NOW - 800 },
      { action: "row_open", userName: "Connor", userEmail: "chill@ietires.com", createdAt: NOW - 700 },
    ], NOW);
    const all = summary.windows!.all;
    expect(all.workCount).toBe(1);
    expect(all.failCount).toBe(1);
    expect(all.browseCount).toBe(2);
    expect(all.uniqueWorkers).toBe(1);
    expect(all.unusedWork.map((r) => r.action)).toContain("set_pin");
    expect(all.people.map((p) => p.name)).toEqual(["Terry", "Connor"]);
    expect(all.people[0]).toMatchObject({ name: "Terry", workCount: 1, failCount: 1, topAction: "Assign" });
    expect(all.people[0].actions).toMatchObject([
      { action: "assign", label: "Assign", count: 1, taps: [{ at: NOW - 900 }] },
      { action: "assign_fail", label: "Assign failed", count: 1, taps: [{ at: NOW - 800 }] },
      { action: "nav_scanner_fleet", label: "Opened Scanner Fleet", count: 1, taps: [{ at: NOW - 1000 }] },
    ]);
    expect(all.visitors[0]).toMatchObject({ name: "Connor" });
    expect(all.work.find((r) => r.action === "assign")?.failTotal).toBe(1);
    expect(groupPersonActions(all.people[0]).map((g) => g.id)).toEqual(["opening", "work", "browse"]);
    expect(groupPersonActions(all.people[0]).find((g) => g.id === "work")?.actions.map((row) => row.action)).toEqual([
      "assign",
      "assign_fail",
    ]);
    expect(groupPersonActions(all.people[1]).map((g) => g.id)).toEqual(["opening", "work", "browse"]);
    expect(groupPersonActions(all.people[1]).find((g) => g.id === "opening")?.actions.map((row) => row.count)).toEqual([
      0, 0,
    ]);
    expect(
      groupPersonActions({
        name: "Connor Hill",
        email: "chill@ietires.com",
        workCount: 3,
        failCount: 0,
        clickCount: 6,
        lastAt: NOW,
        topAction: "Assign",
        actions: [
          { action: "nav_scanner_fleet", label: "Opened Scanner Fleet", count: 2 },
          { action: "login", label: "IECentral login", count: 1 },
          { action: "assign", label: "Assign", count: 3 },
          { action: "row_open", label: "Opened a scanner", count: 1 },
        ],
      }).map((g) => [g.id, g.actions.map((row) => row.action)]),
    ).toEqual([
      ["opening", ["login", "nav_scanner_fleet"]],
      ["work", ["assign"]],
      ["browse", ["row_open"]],
    ]);
  });

  it("windows ignore older clicks so this week is not all-time noise", () => {
    const summary = summarizeUsage([
      { action: "assign", userName: "Old", userEmail: "old@ietires.com", createdAt: NOW - 40 * 24 * 60 * 60 * 1000 },
      { action: "assign", userName: "Terry", userEmail: "terry@ietires.com", createdAt: NOW - 2 * 24 * 60 * 60 * 1000 },
      { action: "unassign", userName: "Manager", userEmail: "managerw08@ietires.com", createdAt: NOW - 60 * 60 * 1000 },
    ], NOW);
    expect(summary.windows!.d7.workCount).toBe(2);
    expect(summary.windows!.d7.uniqueWorkers).toBe(2);
    expect(summary.windows!.d7.uniqueWarehouseWorkers).toBe(1);
    expect(summary.windows!.d30.workCount).toBe(2);
    expect(summary.windows!.all.workCount).toBe(3);
    expect(summary.windows!.all.uniqueWarehouseWorkers).toBe(2);
    expect(summary.windows!.d7.verdict.title).toBe("Light use");
    expect(summarizeUsage([
      { action: "assign", userName: "A", userEmail: "a@ietires.com", createdAt: NOW },
      { action: "assign", userName: "A", userEmail: "a@ietires.com", createdAt: NOW },
      { action: "assign", userName: "A", userEmail: "a@ietires.com", createdAt: NOW },
      { action: "unassign", userName: "B", userEmail: "b@ietires.com", createdAt: NOW },
      { action: "unassign", userName: "B", userEmail: "b@ietires.com", createdAt: NOW },
    ], NOW).windows!.all.verdict.title).toBe("In use");
  });

  it("calls out failed jobs when they outnumber saves", () => {
    expect(usageVerdict({
      workCount: 0,
      failCount: 4,
      browseCount: 1,
      uniqueWorkers: 0,
      uniqueWarehouseWorkers: 0,
      hottestWork: null,
      periodLabel: "7 days",
    }).title).toBe("Jobs are failing");
    expect(usageVerdict({
      workCount: 12,
      failCount: 0,
      browseCount: 3,
      uniqueWorkers: 3,
      uniqueWarehouseWorkers: 3,
      hottestWork: { action: "assign", label: "Assign", hint: "", scene: "assign", kind: "work", total: 9, failTotal: 0, lastAt: 1, people: [] },
      periodLabel: "7 days",
    }).title).toBe("In use");
    expect(summarizeUsage([
      { action: "assign", userName: "Connor Hill", userEmail: "chill@ietires.com", createdAt: NOW },
      { action: "assign", userName: "Terry Myers", userEmail: "terry@ietires.com", createdAt: NOW },
    ], NOW).windows!.all.verdict.title).toBe("Internal only");
  });

  it("reads a live payload that has not been redeployed yet", () => {
    const legacy = summarizeUsage([
      { action: "assign", userName: "Terry", userEmail: "terry@ietires.com", createdAt: NOW },
    ], NOW);
    const stripped = { logins: legacy.logins, fleet: legacy.fleet, totalClicks: legacy.totalClicks, uniquePeople: legacy.uniquePeople };
    expect(hasUsageWindows(stripped)).toBe(false);
    expect(periodSnapshot(stripped, "all", NOW).workCount).toBe(1);
    expect(formatUsageAgo(NOW - 3 * 60 * 1000, NOW)).toBe("3 min ago");
    expect(formatUsageAgo(null, NOW)).toBe("Never");
    expect(formatTapAt(NOW)).toMatch(/2023/);
  });

  it("demo week is busier than a quiet all-time and lists the floor with the managers", () => {
    const summary = demoUsageSummary(NOW);
    const week = summary.windows!.d7;
    const month = summary.windows!.d30;
    expect(week.workCount).toBeGreaterThan(20);
    expect(month.workCount).toBeGreaterThan(week.workCount);
    expect(summary.windows!.all.workCount).toBeGreaterThan(month.workCount);
    const workers = ["Ethan Myers", "Mark Myers", "Travis Erwin", "Connor Hill"];
    const signedInOnly = ["Jordan Hale", "Chris Benton", "Alyssa Reed", "Mike Santoro", "Terry Myers"];
    expect(week.people.filter((person) => person.workCount > 0).map((person) => person.name).sort()).toEqual([...workers].sort());
    for (const name of signedInOnly) {
      const person = week.people.find((row) => row.name === name);
      expect(person?.workCount).toBe(0);
      expect(person?.actions.every((row) => row.action === "login")).toBe(true);
    }
    expect(week.failCount).toBeGreaterThan(0);
    expect(week.failCount).toBeLessThan(week.workCount);
  });
});
