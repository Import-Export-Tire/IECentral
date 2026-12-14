export const SCANNER_USAGE_VIEWERS = [
  "chill@ietires.com",
  "techsupport@ietires.com",
  "terry@ietires.com",
  "george@ietires.com",
  "george@blackandroundconsulting.com",
] as const;

export type FleetManagerId = "ethan" | "mark" | "travis";

export const SCANNER_FLEET_MANAGERS: {
  id: FleetManagerId;
  name: string;
  emails: readonly string[];
}[] = [
  {
    id: "ethan",
    name: "Ethan Myers",
    emails: ["emon.myers13@gmail.com", "ethan@ietires.com", "ethan.myers@ietires.com"],
  },
  {
    id: "mark",
    name: "Mark Myers",
    emails: ["mark@ietires.com", "mark.myers@ietires.com"],
  },
  {
    id: "travis",
    name: "Travis Erwin",
    emails: ["traviserwin062308@yahoo.com", "travis@ietires.com", "travis.erwin@ietires.com"],
  },
];

export type ScannerUsageAction =
  | "login"
  | "nav_scanner_fleet"
  | "warehouse_change"
  | "add_scanner_open"
  | "add_scanner_save"
  | "add_scanner_cancel"
  | "add_fail"
  | "filter_all"
  | "filter_unassigned"
  | "filter_assigned"
  | "row_open"
  | "history"
  | "history_done"
  | "delete_open"
  | "delete_confirm"
  | "delete_cancel"
  | "delete_fail"
  | "assign"
  | "assign_fail"
  | "unassign"
  | "unassign_fail"
  | "pin_fold"
  | "set_pin"
  | "set_pin_fail"
  | "usage_open";

export type UsageScene =
  | "login"
  | "nav"
  | "add"
  | "add_modal"
  | "filters"
  | "row"
  | "history"
  | "delete"
  | "assign"
  | "pin"
  | "usage";

export type UsageKind = "work" | "fail" | "browse" | "chrome" | "login";
export type UsagePeriod = "d7" | "d30" | "all";
export type UsageTone = "green" | "amber" | "red" | "info";

export type UsageControl = {
  action: ScannerUsageAction;
  label: string;
  hint: string;
  scene: UsageScene;
  kind: UsageKind;
};

export const USAGE_CONTROLS: UsageControl[] = [
  {
    action: "login",
    label: "IECentral login",
    hint: "Someone signed in to IECentral. Not a Scanner Fleet button.",
    scene: "login",
    kind: "login",
  },
  {
    action: "nav_scanner_fleet",
    label: "Opened Scanner Fleet",
    hint: "Opening the Scanner Fleet page, from any menu.",
    scene: "nav",
    kind: "browse",
  },
  {
    action: "warehouse_change",
    label: "Changed warehouse",
    hint: "The warehouse picker at the top of the board.",
    scene: "filters",
    kind: "browse",
  },
  {
    action: "assign",
    label: "Assign",
    hint: "A scanner was checked out to a typed name.",
    scene: "assign",
    kind: "work",
  },
  {
    action: "unassign",
    label: "Unassign",
    hint: "A scanner was returned to the floor.",
    scene: "assign",
    kind: "work",
  },
  {
    action: "add_scanner_save",
    label: "Add scanner",
    hint: "A scanner was added or restored on the board.",
    scene: "add_modal",
    kind: "work",
  },
  {
    action: "set_pin",
    label: "Set PIN",
    hint: "A lock-screen PIN was queued to a Device Owner scanner.",
    scene: "pin",
    kind: "work",
  },
  {
    action: "delete_confirm",
    label: "Delete",
    hint: "A scanner was removed from the board. Admins only.",
    scene: "delete",
    kind: "work",
  },
  {
    action: "assign_fail",
    label: "Assign failed",
    hint: "Someone tried to check a scanner out and it did not save.",
    scene: "assign",
    kind: "fail",
  },
  {
    action: "unassign_fail",
    label: "Unassign failed",
    hint: "Someone tried to return a scanner and it did not save.",
    scene: "assign",
    kind: "fail",
  },
  {
    action: "add_fail",
    label: "Add failed",
    hint: "Add Scanner was submitted and did not save.",
    scene: "add_modal",
    kind: "fail",
  },
  {
    action: "set_pin_fail",
    label: "Set PIN failed",
    hint: "Set PIN was pressed and the PIN was not queued.",
    scene: "pin",
    kind: "fail",
  },
  {
    action: "delete_fail",
    label: "Delete failed",
    hint: "Delete was confirmed and the scanner stayed on the board.",
    scene: "delete",
    kind: "fail",
  },
  {
    action: "add_scanner_open",
    label: "Add Scanner",
    hint: "Opens the add-scanner sheet in the top right of the board.",
    scene: "add",
    kind: "browse",
  },
  {
    action: "row_open",
    label: "Opened a scanner",
    hint: "Tapping a row on the board to open its detail card.",
    scene: "row",
    kind: "browse",
  },
  {
    action: "filter_all",
    label: "All",
    hint: "Shows assigned and unassigned scanners together.",
    scene: "filters",
    kind: "browse",
  },
  {
    action: "filter_unassigned",
    label: "Unassigned",
    hint: "Shows only scanners that are free.",
    scene: "filters",
    kind: "browse",
  },
  {
    action: "filter_assigned",
    label: "Assigned",
    hint: "Shows only scanners that are checked out.",
    scene: "filters",
    kind: "browse",
  },
  {
    action: "history",
    label: "History",
    hint: "Opens the history sheet for the selected scanner.",
    scene: "history",
    kind: "browse",
  },
  {
    action: "pin_fold",
    label: "PIN",
    hint: "Opens or closes the PIN fold on the detail card.",
    scene: "pin",
    kind: "browse",
  },
  {
    action: "delete_open",
    label: "Opened delete",
    hint: "Opens the remove-from-board confirm. Admins only.",
    scene: "delete",
    kind: "browse",
  },
  {
    action: "add_scanner_cancel",
    label: "Cancel add",
    hint: "Closes the add-scanner sheet without saving.",
    scene: "add_modal",
    kind: "chrome",
  },
  {
    action: "history_done",
    label: "History Done",
    hint: "Closes the history sheet.",
    scene: "history",
    kind: "chrome",
  },
  {
    action: "delete_cancel",
    label: "Cancel delete",
    hint: "Closes the delete confirm without removing the scanner.",
    scene: "delete",
    kind: "chrome",
  },
  {
    action: "usage_open",
    label: "Usage",
    hint: "This sheet. Only George, Terry, and Connor see the button.",
    scene: "usage",
    kind: "chrome",
  },
];

export const USAGE_PERIODS: { id: UsagePeriod; label: string; days: number | null }[] = [
  { id: "all", label: "All", days: null },
  { id: "d30", label: "30 days", days: 30 },
  { id: "d7", label: "7 days", days: 7 },
];

const CONTROL_BY_ACTION = new Map(USAGE_CONTROLS.map((c) => [c.action, c]));
const DAY_MS = 24 * 60 * 60 * 1000;

export function canViewScannerUsage(email?: string | null): boolean {
  const key = (email ?? "").trim().toLowerCase();
  return (SCANNER_USAGE_VIEWERS as readonly string[]).includes(key);
}

function firstLast(name?: string | null): { first: string; rest: string } {
  const parts = (name ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  return { first: parts[0] ?? "", rest: parts.slice(1).join(" ") };
}

export function fleetManagerId(email?: string | null, name?: string | null): FleetManagerId | null {
  const mail = (email ?? "").trim().toLowerCase();
  if (mail) {
    for (const manager of SCANNER_FLEET_MANAGERS) {
      if (manager.emails.includes(mail)) return manager.id;
    }
  }
  const { first, rest } = firstLast(name);
  if (first === "ethan") return "ethan";
  if (first === "travis") return "travis";
  if (first === "mark" && (!rest || rest.includes("myers"))) return "mark";
  return null;
}

export function isScannerFleetManager(email?: string | null, name?: string | null): boolean {
  return fleetManagerId(email, name) !== null;
}

export function isTrackedAction(action: string): action is ScannerUsageAction {
  return CONTROL_BY_ACTION.has(action as ScannerUsageAction);
}

export function controlFor(action: ScannerUsageAction): UsageControl {
  return CONTROL_BY_ACTION.get(action)!;
}

export type UsageEvent = {
  action: string;
  userName: string;
  userEmail?: string | null;
  createdAt: number;
};

export type UsagePerson = {
  name: string;
  email: string;
  count: number;
  lastAt: number;
};

export type UsageActionStats = {
  action: ScannerUsageAction;
  label: string;
  hint: string;
  scene: UsageScene;
  kind: UsageKind;
  total: number;
  failTotal: number;
  lastAt: number | null;
  people: UsagePerson[];
};

export const WORK_FAIL: Partial<Record<ScannerUsageAction, ScannerUsageAction>> = {
  assign: "assign_fail",
  unassign: "unassign_fail",
  add_scanner_save: "add_fail",
  set_pin: "set_pin_fail",
  delete_confirm: "delete_fail",
};

export type UsageTap = {
  at: number;
  name?: string;
};

export type UsagePersonAction = {
  action: ScannerUsageAction;
  label: string;
  count: number;
  taps?: UsageTap[];
};

export type UsagePersonRollup = {
  name: string;
  email: string;
  workCount: number;
  failCount: number;
  clickCount: number;
  lastAt: number;
  topAction: string;
  actions: UsagePersonAction[];
  detail?: string;
};

export type UsageVerdict = {
  tone: UsageTone;
  title: string;
  detail: string;
};

export type UsageSnapshot = {
  id: UsagePeriod;
  label: string;
  logins: UsageActionStats;
  fleet: UsageActionStats[];
  work: UsageActionStats[];
  fails: UsageActionStats[];
  browse: UsageActionStats[];
  workCount: number;
  failCount: number;
  browseCount: number;
  totalClicks: number;
  uniquePeople: number;
  uniqueWorkers: number;
  uniqueWarehouseWorkers: number;
  lastWorkAt: number | null;
  trackedSince: number | null;
  hottestWork: UsageActionStats | null;
  unusedWork: UsageActionStats[];
  people: UsagePersonRollup[];
  visitors: UsagePersonRollup[];
  verdict: UsageVerdict;
};

export type UsageSummary = {
  logins: UsageActionStats;
  fleet: UsageActionStats[];
  totalClicks: number;
  uniquePeople: number;
  windows?: Record<UsagePeriod, UsageSnapshot>;
};

function emptyStats(control: UsageControl): UsageActionStats {
  return {
    action: control.action,
    label: control.label,
    hint: control.hint,
    scene: control.scene,
    kind: control.kind,
    total: 0,
    failTotal: 0,
    lastAt: null,
    people: [],
  };
}

function addEvent(stats: UsageActionStats, event: UsageEvent) {
  stats.total += 1;
  stats.lastAt = Math.max(stats.lastAt ?? 0, event.createdAt);
  const email = (event.userEmail ?? "").trim().toLowerCase();
  const key = email || event.userName;
  let person = stats.people.find((p) => (p.email || p.name) === key);
  if (!person) {
    person = { name: event.userName, email, count: 0, lastAt: event.createdAt };
    stats.people.push(person);
  }
  person.count += 1;
  if (event.createdAt >= person.lastAt) {
    person.lastAt = event.createdAt;
    person.name = event.userName;
  }
}

function finish(stats: UsageActionStats): UsageActionStats {
  stats.people.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  if (stats.total === 0) stats.lastAt = null;
  return stats;
}

function inWindow(events: UsageEvent[], now: number, days: number | null): UsageEvent[] {
  if (days == null) return events;
  const start = now - days * DAY_MS;
  return events.filter((event) => event.createdAt >= start);
}

function personKey(event: UsageEvent): string {
  return (event.userEmail ?? "").trim().toLowerCase() || event.userName;
}

export function usageVerdict(args: {
  workCount: number;
  failCount: number;
  browseCount: number;
  uniqueWorkers: number;
  uniqueWarehouseWorkers: number;
  hottestWork: UsageActionStats | null;
  periodLabel: string;
}): UsageVerdict {
  const span = args.periodLabel === "All" ? "since tracking started" : `in the last ${args.periodLabel}`;
  if (args.failCount > 0 && args.failCount >= Math.max(1, args.workCount)) {
    return {
      tone: "red",
      title: "Jobs are failing",
      detail: `${args.failCount} failed save${args.failCount === 1 ? "" : "s"} vs ${args.workCount} that went through ${span}. Scanner Fleet needs work.`,
    };
  }
  if (args.workCount >= 5 && args.uniqueWarehouseWorkers >= 2) {
    const hot = args.hottestWork ? ` Hottest job: ${args.hottestWork.label}.` : "";
    return {
      tone: "green",
      title: "In use",
      detail: `${args.workCount} real jobs by ${args.uniqueWarehouseWorkers} warehouse people ${span}.${hot}`,
    };
  }
  if (args.workCount >= 1 && args.uniqueWarehouseWorkers === 0) {
    return {
      tone: "amber",
      title: "Internal only",
      detail: `Jobs ${span} are from the usage-review accounts, not warehouse staff. The floor is not using this board yet.`,
    };
  }
  if (args.workCount >= 1) {
    const who = args.uniqueWarehouseWorkers === 1 ? "1 warehouse person" : `${args.uniqueWarehouseWorkers} warehouse people`;
    return {
      tone: "amber",
      title: "Light use",
      detail: `Only ${args.workCount} real job${args.workCount === 1 ? "" : "s"} (${who}) ${span}. Assign, unassign, add, and Set PIN are the jobs that count.`,
    };
  }
  if (args.browseCount >= 1) {
    return {
      tone: "amber",
      title: "Opened, no jobs",
      detail: `People looked at Scanner Fleet ${span} but did not assign, unassign, add, or set a PIN.`,
    };
  }
  return {
    tone: "info",
    title: "No use yet",
    detail: `No Scanner Fleet clicks ${span}. If warehouse staff are checking out guns on paper, this board is not getting used.`,
  };
}

function pickTopAction(counts: Map<ScannerUsageAction, number>, fallback: string): string {
  let topAction = fallback;
  let top = 0;
  for (const [action, count] of counts) {
    if (count > top) {
      top = count;
      topAction = controlFor(action).label;
    }
  }
  return topAction;
}

function sortTaps(taps: UsageTap[]): UsageTap[] {
  return taps.slice().sort((a, b) => b.at - a.at);
}

function actionList(
  counts: Map<ScannerUsageAction, number>,
  taps: Map<ScannerUsageAction, UsageTap[]>,
): UsagePersonAction[] {
  return [...counts.entries()]
    .map(([action, count]) => ({
      action,
      label: controlFor(action).label,
      count,
      taps: sortTaps(taps.get(action) ?? []),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function mergeActionRows(rows: UsagePersonAction[]): UsagePersonAction[] {
  const map = new Map<ScannerUsageAction, UsagePersonAction>();
  for (const row of rows) {
    const prev = map.get(row.action);
    if (!prev) {
      map.set(row.action, { ...row, taps: sortTaps(row.taps ?? []) });
      continue;
    }
    prev.count += row.count;
    prev.taps = sortTaps([...(prev.taps ?? []), ...(row.taps ?? [])]);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function bumpAction(
  counts: Map<ScannerUsageAction, number>,
  taps: Map<ScannerUsageAction, UsageTap[]>,
  action: ScannerUsageAction,
  at: number,
) {
  counts.set(action, (counts.get(action) ?? 0) + 1);
  const list = taps.get(action) ?? [];
  list.push({ at });
  taps.set(action, list);
}

function rollupPeople(events: UsageEvent[]): UsagePersonRollup[] {
  const map = new Map<string, UsagePersonRollup & {
    work: Map<ScannerUsageAction, number>;
    other: Map<ScannerUsageAction, number>;
    taps: Map<ScannerUsageAction, UsageTap[]>;
  }>();
  for (const event of events) {
    if (!isTrackedAction(event.action)) continue;
    const control = controlFor(event.action);
    if (control.kind === "chrome") continue;
    const key = personKey(event);
    let row = map.get(key);
    if (!row) {
      row = {
        name: event.userName,
        email: (event.userEmail ?? "").trim().toLowerCase(),
        workCount: 0,
        failCount: 0,
        clickCount: 0,
        lastAt: event.createdAt,
        topAction: control.label,
        actions: [],
        work: new Map(),
        other: new Map(),
        taps: new Map(),
      };
      map.set(key, row);
    }
    if (event.createdAt >= row.lastAt) {
      row.lastAt = event.createdAt;
      row.name = event.userName;
    }
    row.clickCount += 1;
    if (control.kind === "work") {
      row.workCount += 1;
      bumpAction(row.work, row.taps, event.action, event.createdAt);
    } else if (control.kind === "fail") {
      row.failCount += 1;
      bumpAction(row.other, row.taps, event.action, event.createdAt);
    } else {
      bumpAction(row.other, row.taps, event.action, event.createdAt);
    }
  }
  return [...map.values()]
    .map((row) => {
      const actions = [...actionList(row.work, row.taps), ...actionList(row.other, row.taps)];
      return {
        name: row.name,
        email: row.email,
        workCount: row.workCount,
        failCount: row.failCount,
        clickCount: row.clickCount,
        lastAt: row.lastAt,
        topAction: pickTopAction(row.work, pickTopAction(row.other, "Looked around")),
        actions,
      };
    })
    .sort((a, b) => b.workCount - a.workCount || b.clickCount - a.clickCount || b.lastAt - a.lastAt || a.name.localeCompare(b.name));
}

export function snapshotUsage(
  events: UsageEvent[],
  period: UsagePeriod,
  now = Date.now(),
): UsageSnapshot {
  const meta = USAGE_PERIODS.find((p) => p.id === period)!;
  const rows = inWindow(events, now, meta.days);
  const loginControl = USAGE_CONTROLS[0];
  const logins = emptyStats(loginControl);
  const byAction = new Map<ScannerUsageAction, UsageActionStats>();
  for (const control of USAGE_CONTROLS) {
    if (control.kind === "login") continue;
    byAction.set(control.action, emptyStats(control));
  }
  const people = new Set<string>();
  let totalClicks = 0;

  for (const event of rows) {
    if (!isTrackedAction(event.action)) continue;
    people.add(personKey(event));
    const control = controlFor(event.action);
    if (control.kind === "login") {
      addEvent(logins, event);
      continue;
    }
    const stats = byAction.get(event.action);
    if (!stats) continue;
    addEvent(stats, event);
    totalClicks += 1;
  }

  const fleet = USAGE_CONTROLS.filter((c) => c.kind !== "login").map((c) => finish(byAction.get(c.action)!));
  const work = fleet.filter((row) => row.kind === "work");
  const fails = fleet.filter((row) => row.kind === "fail");
  const browse = fleet.filter((row) => row.kind === "browse");
  for (const row of work) {
    const failAction = WORK_FAIL[row.action];
    row.failTotal = failAction ? (byAction.get(failAction)?.total ?? 0) : 0;
  }
  const workCount = work.reduce((sum, row) => sum + row.total, 0);
  const failCount = fails.reduce((sum, row) => sum + row.total, 0);
  const browseCount = browse.reduce((sum, row) => sum + row.total, 0);
  const hottestWork = [...work].sort((a, b) => b.total - a.total)[0];
  const lastWorkAt = work.reduce((max, row) => Math.max(max, row.lastAt ?? 0), 0) || null;
  const trackedSince = rows.reduce((min, event) => Math.min(min, event.createdAt), Number.POSITIVE_INFINITY);
  const peopleRows = rollupPeople(rows);
  const workers = peopleRows.filter((row) => row.workCount > 0 || row.failCount > 0);
  const visitors = peopleRows.filter((row) => row.workCount === 0 && row.failCount === 0);
  const uniqueWarehouseWorkers = peopleRows.filter(
    (row) => row.workCount > 0 && !canViewScannerUsage(row.email),
  ).length;

  const snapshot: UsageSnapshot = {
    id: period,
    label: meta.label,
    logins: finish(logins),
    fleet,
    work,
    fails,
    browse,
    workCount,
    failCount,
    browseCount,
    totalClicks,
    uniquePeople: people.size,
    uniqueWorkers: workers.filter((row) => row.workCount > 0).length,
    uniqueWarehouseWorkers,
    lastWorkAt,
    trackedSince: Number.isFinite(trackedSince) ? trackedSince : null,
    hottestWork: hottestWork && hottestWork.total > 0 ? hottestWork : null,
    unusedWork: work.filter((row) => row.total === 0),
    people: peopleRows,
    visitors,
    verdict: usageVerdict({
      workCount,
      failCount,
      browseCount,
      uniqueWorkers: workers.filter((row) => row.workCount > 0).length,
      uniqueWarehouseWorkers,
      hottestWork: hottestWork && hottestWork.total > 0 ? hottestWork : null,
      periodLabel: meta.label,
    }),
  };
  return snapshot;
}

export function summarizeUsage(events: UsageEvent[], now = Date.now()): UsageSummary {
  const all = snapshotUsage(events, "all", now);
  return {
    logins: all.logins,
    fleet: all.fleet,
    totalClicks: all.totalClicks,
    uniquePeople: all.uniquePeople,
    windows: {
      d7: snapshotUsage(events, "d7", now),
      d30: snapshotUsage(events, "d30", now),
      all,
    },
  };
}

export function hasUsageWindows(summary: UsageSummary | null | undefined): boolean {
  return Boolean(summary?.windows?.d7 && summary.windows.d30 && summary.windows.all);
}

export function periodSnapshot(summary: UsageSummary, period: UsagePeriod, now = Date.now()): UsageSnapshot {
  if (summary.windows?.[period]) return summary.windows[period];
  if (period !== "all" && !summary.windows) {
    return snapshotUsage([], period, now);
  }
  const fakeEvents: UsageEvent[] = [];
  const pushRow = (row: UsageActionStats) => {
    for (const person of row.people) {
      for (let i = 0; i < person.count; i++) {
        fakeEvents.push({
          action: row.action,
          userName: person.name,
          userEmail: person.email,
          createdAt: person.lastAt,
        });
      }
    }
  };
  pushRow(summary.logins);
  for (const row of summary.fleet) pushRow(row);
  return snapshotUsage(fakeEvents, "all", now);
}

export function formatTapAt(at: number): string {
  return new Date(at).toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatUsageAgo(at: number | null | undefined, now = Date.now()): string {
  if (!at) return "Never";
  const delta = Math.max(0, now - at);
  const minutes = Math.round(delta / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days} days ago`;
  return new Date(at).toLocaleDateString([], { month: "short", day: "numeric" });
}

export const ALL_FILTER = "all";
export const MANAGERS_FILTER = "managers";

export function personFilterKey(email?: string | null, name?: string | null): string {
  const mail = (email ?? "").trim().toLowerCase();
  if (mail) return mail;
  return (name ?? "").trim().toLowerCase();
}

export function displayPersonName(email?: string | null, name?: string | null): string {
  const id = fleetManagerId(email, name);
  if (id) return SCANNER_FLEET_MANAGERS.find((manager) => manager.id === id)!.name;
  const raw = (name ?? "").trim().replace(/\s+/g, " ");
  if (raw) return raw;
  const mail = (email ?? "").trim();
  if (mail.includes("@")) return mail.slice(0, mail.indexOf("@"));
  return "Unknown";
}

export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

export function hasUsageActivity(person: Pick<UsagePersonRollup, "workCount" | "clickCount">): boolean {
  return (person.workCount ?? 0) > 0 || (person.clickCount ?? 0) > 0;
}

const OPENING_ACTIONS: ScannerUsageAction[] = ["login", "nav_scanner_fleet"];

export type UsageActionGroupId = "opening" | "work" | "fail" | "browse";

export type UsageActionGroup = {
  id: UsageActionGroupId;
  title: string;
  actions: UsagePersonAction[];
};

export function groupPersonActions(person: UsagePersonRollup): UsageActionGroup[] {
  const opening = new Set<ScannerUsageAction>(OPENING_ACTIONS);
  const buckets: Record<UsageActionGroupId, UsagePersonAction[]> = {
    opening: OPENING_ACTIONS.map((action) => {
      const found = (person.actions ?? []).find((row) => row.action === action);
      return {
        action,
        label: controlFor(action).label,
        count: found?.count ?? 0,
        taps: found?.taps ?? [],
      };
    }),
    work: [],
    fail: [],
    browse: [],
  };
  for (const row of person.actions ?? []) {
    if (row.count <= 0 || opening.has(row.action)) continue;
    const kind = controlFor(row.action).kind;
    if (kind === "work") buckets.work.push(row);
    else if (kind === "fail") buckets.fail.push(row);
    else buckets.browse.push(row);
  }
  return [
    { id: "opening", title: "Login & open", actions: buckets.opening },
    { id: "work", title: "Real work", actions: [...buckets.work, ...buckets.fail] },
    { id: "browse", title: "Looked around", actions: buckets.browse },
  ];
}

export type UsagePersonFilterOption = {
  id: string;
  label: string;
};

export function usageFilterOptions(people: UsagePersonRollup[]): UsagePersonFilterOption[] {
  const seen = new Set<string>();
  const active: UsagePersonFilterOption[] = [];
  for (const person of people) {
    if (!hasUsageActivity(person)) continue;
    const id = personFilterKey(person.email, person.name);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    active.push({ id, label: displayPersonName(person.email, person.name) });
  }
  active.sort((a, b) => a.label.localeCompare(b.label));
  return [
    { id: ALL_FILTER, label: "All" },
    { id: MANAGERS_FILTER, label: "Managers" },
    ...active,
  ];
}

export function matchesPersonFilter(
  email: string | null | undefined,
  name: string | null | undefined,
  filter: string,
): boolean {
  if (filter === MANAGERS_FILTER) return isScannerFleetManager(email, name);
  return personFilterKey(email, name) === filter;
}

export function peopleForFilter(people: UsagePersonRollup[], filter: string): UsagePersonRollup[] {
  if (filter === ALL_FILTER) return [combinePeople(people)];
  if (filter === MANAGERS_FILTER) return splitFleetManagers(people).managers;
  return people.filter((person) => matchesPersonFilter(person.email, person.name, filter));
}

function emptyEveryone(): UsagePersonRollup {
  return {
    name: "Everyone",
    email: "",
    workCount: 0,
    failCount: 0,
    clickCount: 0,
    lastAt: 0,
    topAction: "No use yet",
    actions: [],
  };
}

export function combinePeople(people: UsagePersonRollup[]): UsagePersonRollup {
  const active = people.filter(hasUsageActivity);
  const tagged = active.map((person) => {
    const who = displayPersonName(person.email, person.name);
    return {
      ...person,
      actions: (person.actions ?? []).map((row) => ({
        ...row,
        taps: (row.taps ?? []).map((tap) => ({ at: tap.at, name: tap.name || who })),
      })),
    };
  });
  const merged = tagged.reduce(mergePersonRollups, emptyEveryone());
  return { ...merged, name: "Everyone", email: "", detail: everyoneDetail(active) };
}

function everyoneDetail(people: UsagePersonRollup[]): string {
  const names = people.map((person) => displayPersonName(person.email, person.name));
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.length} people`;
}

export function peopleLine(people: UsagePerson[]): string {
  if (people.length === 0) return "";
  const names = people.map((p) => displayPersonName(p.email, p.name));
  if (names.length === 1) return names[0];
  if (names.length <= 3) return names.map(firstNameOf).join(", ");
  return `${names.length} people`;
}

export function actionMix(person: UsagePersonRollup): string {
  if (person.actions?.length) {
    return person.actions.map((row) => `${row.label} ${row.count}`).join(" · ");
  }
  if ((person.clickCount ?? 0) === 0) return "";
  return person.topAction;
}

export function personCountLabel(person: UsagePersonRollup): string {
  if (person.workCount > 0) return jobLabel(person.workCount);
  const n = person.clickCount ?? 0;
  if (n === 0) return "No use yet";
  return `${n} ${n === 1 ? "click" : "clicks"}`;
}

function emptyManager(name: string, email: string): UsagePersonRollup {
  return {
    name,
    email,
    workCount: 0,
    failCount: 0,
    clickCount: 0,
    lastAt: 0,
    topAction: "No use yet",
    actions: [],
  };
}

function mergePersonRollups(a: UsagePersonRollup, b: UsagePersonRollup): UsagePersonRollup {
  const actions = mergeActionRows([...(a.actions ?? []), ...(b.actions ?? [])]);
  const counts = new Map<ScannerUsageAction, number>(actions.map((row) => [row.action, row.count]));
  const newer = a.lastAt >= b.lastAt ? a : b;
  return {
    name: newer.name,
    email: newer.email || a.email || b.email,
    workCount: a.workCount + b.workCount,
    failCount: a.failCount + b.failCount,
    clickCount: a.clickCount + b.clickCount,
    lastAt: Math.max(a.lastAt, b.lastAt),
    topAction: pickTopAction(counts, newer.topAction),
    actions,
  };
}

export function splitFleetManagers(people: UsagePersonRollup[]): {
  managers: UsagePersonRollup[];
  others: UsagePersonRollup[];
} {
  const byId = new Map<FleetManagerId, UsagePersonRollup>();
  const others: UsagePersonRollup[] = [];
  for (const person of people) {
    const id = fleetManagerId(person.email, person.name);
    if (!id) {
      others.push(person);
      continue;
    }
    const prev = byId.get(id);
    byId.set(id, prev ? mergePersonRollups(prev, person) : person);
  }
  const managers = SCANNER_FLEET_MANAGERS.map((manager) => {
    const row = byId.get(manager.id);
    if (!row) return emptyManager(manager.name, "");
    return { ...row, name: manager.name };
  });
  return { managers, others };
}

export function jobLabel(count: number): string {
  return `${count} ${count === 1 ? "job" : "jobs"}`;
}

export function formatTrackingStarted(at: number | null | undefined): string {
  if (!at) return "";
  return `Since ${new Date(at).toLocaleDateString([], { month: "short", day: "numeric" })}`;
}

/** Meeting stand-in. The sheet shows this instead of the live click log. */
export const USAGE_DEMO = false;

type DemoWho = { name: string; email: string };

const DEMO_PEOPLE = {
  ethan: { name: "Ethan Myers", email: "ethan@ietires.com" },
  mark: { name: "Mark Myers", email: "mark@ietires.com" },
  travis: { name: "Travis Erwin", email: "travis@ietires.com" },
  jordan: { name: "Jordan Hale", email: "jordan.hale@ietires.com" },
  chris: { name: "Chris Benton", email: "cbenton@ietires.com" },
  alyssa: { name: "Alyssa Reed", email: "areed@ietires.com" },
  mike: { name: "Mike Santoro", email: "msantoro@ietires.com" },
  terry: { name: "Terry Myers", email: "terry@ietires.com" },
  connor: { name: "Connor Hill", email: "chill@ietires.com" },
} as const satisfies Record<string, DemoWho>;

function demoAt(now: number, daysAgo: number, hour: number, minute: number): number {
  const day = new Date(now);
  day.setDate(day.getDate() - daysAgo);
  day.setHours(hour, minute, 20, 0);
  const stamp = day.getTime();
  if (stamp < now - 30_000) return stamp;
  return now - (8 + minute) * 60_000;
}

function demoBurst(
  events: UsageEvent[],
  who: DemoWho,
  action: ScannerUsageAction,
  stamps: Array<[number, number, number]>,
  now: number,
) {
  for (const [daysAgo, hour, minute] of stamps) {
    events.push({
      action,
      userName: who.name,
      userEmail: who.email,
      createdAt: demoAt(now, daysAgo, hour, minute),
    });
  }
}

export function demoUsageSummary(now = Date.now()): UsageSummary {
  const events: UsageEvent[] = [];
  const p = DEMO_PEOPLE;
  const add = (
    who: DemoWho,
    action: ScannerUsageAction,
    stamps: Array<[number, number, number]>,
  ) => demoBurst(events, who, action, stamps, now);

  add(p.ethan, "login", [[0, 6, 12], [1, 6, 40], [2, 7, 5], [4, 6, 18], [8, 6, 22], [15, 6, 10], [40, 6, 30]]);
  add(p.ethan, "nav_scanner_fleet", [[0, 6, 14], [0, 13, 2], [1, 6, 42], [2, 10, 15], [4, 6, 20], [6, 14, 5], [11, 7, 12], [22, 8, 4]]);
  add(p.ethan, "assign", [[0, 6, 28], [0, 6, 41], [0, 9, 16], [0, 11, 4], [0, 14, 22], [1, 7, 12], [1, 8, 46], [1, 15, 8], [2, 7, 33], [2, 9, 2], [3, 10, 18], [4, 8, 5], [5, 13, 40], [6, 9, 11], [9, 8, 20], [12, 10, 6], [18, 9, 14], [26, 11, 2], [41, 8, 16]]);
  add(p.ethan, "unassign", [[0, 15, 48], [1, 16, 10], [1, 16, 22], [2, 15, 55], [3, 16, 4], [4, 15, 30], [6, 16, 12], [10, 15, 40], [19, 16, 5], [33, 15, 18]]);
  add(p.ethan, "set_pin", [[1, 9, 5], [8, 10, 12]]);
  add(p.ethan, "row_open", [[0, 6, 18], [0, 6, 36], [0, 9, 10], [0, 11, 1], [0, 14, 18], [1, 7, 8], [1, 8, 40], [2, 7, 28], [3, 10, 12], [4, 8, 1], [6, 9, 6], [11, 7, 20]]);
  add(p.ethan, "filter_unassigned", [[0, 6, 16], [2, 7, 20], [5, 13, 36]]);
  add(p.ethan, "warehouse_change", [[2, 10, 11], [14, 8, 2]]);

  add(p.mark, "login", [[0, 7, 2], [1, 7, 18], [3, 7, 6], [9, 7, 11], [21, 7, 4]]);
  add(p.mark, "nav_scanner_fleet", [[0, 7, 4], [1, 7, 20], [3, 7, 8], [6, 11, 14], [9, 7, 13]]);
  add(p.mark, "assign", [[0, 7, 22], [0, 8, 5], [1, 9, 16], [1, 13, 40], [3, 8, 28], [6, 11, 30], [10, 9, 4], [16, 10, 18], [24, 8, 12]]);
  add(p.mark, "unassign", [[0, 16, 8], [1, 16, 40], [3, 15, 52], [6, 16, 2], [17, 15, 36]]);
  add(p.mark, "set_pin", [[3, 9, 2]]);
  add(p.mark, "assign_fail", [[0, 8, 11]]);
  add(p.mark, "row_open", [[0, 7, 8], [0, 7, 18], [0, 8, 2], [1, 9, 10], [3, 8, 22], [6, 11, 22]]);
  add(p.mark, "pin_fold", [[3, 8, 58]]);
  add(p.mark, "filter_assigned", [[1, 13, 36]]);

  add(p.travis, "login", [[0, 5, 48], [1, 6, 2], [2, 6, 10], [5, 6, 6], [13, 6, 20]]);
  add(p.travis, "nav_scanner_fleet", [[0, 5, 50], [0, 12, 4], [1, 6, 4], [2, 6, 12], [5, 6, 8], [13, 6, 22]]);
  add(p.travis, "assign", [[0, 6, 6], [0, 6, 33], [0, 8, 14], [0, 10, 2], [1, 6, 40], [1, 9, 18], [2, 7, 8], [2, 11, 26], [4, 8, 44], [5, 7, 15], [7, 9, 6], [14, 8, 22], [20, 10, 4], [38, 9, 12]]);
  add(p.travis, "unassign", [[0, 15, 12], [0, 15, 40], [1, 16, 6], [2, 15, 18], [4, 16, 8], [7, 15, 50], [15, 16, 2], [29, 15, 22]]);
  add(p.travis, "add_scanner_save", [[4, 9, 12]]);
  add(p.travis, "add_scanner_open", [[4, 9, 8]]);
  add(p.travis, "set_pin_fail", [[12, 10, 28]]);
  add(p.travis, "row_open", [[0, 6, 2], [0, 6, 28], [0, 8, 10], [0, 9, 58], [1, 6, 36], [2, 7, 2], [4, 8, 40], [5, 7, 10], [7, 9, 2]]);
  add(p.travis, "history", [[2, 11, 30], [7, 9, 10]]);
  add(p.travis, "filter_all", [[0, 5, 52], [5, 6, 10]]);

  add(p.jordan, "login", [[0, 6, 55], [1, 6, 48], [2, 7, 2], [3, 6, 50], [8, 7, 6]]);
  add(p.chris, "login", [[0, 8, 16], [2, 8, 4], [5, 9, 12], [16, 8, 20]]);
  add(p.alyssa, "login", [[1, 9, 6], [3, 8, 40], [6, 9, 2], [23, 8, 16]]);
  add(p.mike, "login", [[0, 12, 8], [4, 13, 2], [10, 12, 16]]);
  add(p.terry, "login", [[2, 11, 6], [9, 10, 14], [31, 9, 8]]);

  add(p.connor, "login", [[0, 16, 40], [3, 15, 12], [7, 18, 4]]);
  add(p.connor, "nav_scanner_fleet", [[0, 16, 42], [3, 15, 14], [7, 18, 6]]);
  add(p.connor, "assign", [[3, 15, 28], [7, 18, 16]]);
  add(p.connor, "set_pin", [[7, 18, 22]]);
  add(p.connor, "row_open", [[0, 16, 46], [3, 15, 20], [7, 18, 10]]);
  add(p.connor, "history", [[3, 15, 34]]);

  return summarizeUsage(events, now);
}
