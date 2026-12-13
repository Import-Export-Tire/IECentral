/** How complete a window is: source coverage vs calendar days, by store. */
import { dayCount, eachDay } from "../Foundation/dates";
import type { DayProfit, ProfitHistory, SourceSpan } from "./daily";
import { STORE_IDS, STORE_LABELS, type StoreId } from "./oea";

export type DataGroupKey = "oea" | "fedex" | "fees" | "claims";

export const DATA_GROUPS: {
  key: DataGroupKey;
  label: string;
  short: string;
  hint: string;
  weight: number;
  detectHoles: boolean;
}[] = [
  {
    key: "oea",
    label: "OEA sell / buy",
    short: "OEA",
    hint: "JMK marketplace Sld and Adj/RS",
    weight: 0.4,
    detectHoles: false,
  },
  {
    key: "fedex",
    label: "FedEx shipping",
    short: "FedEx",
    hint: "Detailed invoices matched to a PO",
    weight: 0.25,
    detectHoles: false,
  },
  {
    key: "fees",
    label: "Accounting fees",
    short: "Accounting",
    hint: "A store counts only when its own rec is in. These files are Amazon so far.",
    weight: 0.3,
    detectHoles: true,
  },
  {
    key: "claims",
    label: "FedEx claims",
    short: "Claims",
    hint: "Paid claim credits",
    weight: 0.05,
    detectHoles: false,
  },
];

export type GroupCoverage = {
  key: DataGroupKey;
  label: string;
  short: string;
  hint: string;
  weight: number;
  span: SourceSpan;
  calendarDays: number;
  coveredDays: number;
  ratio: number;
  status: "none" | "partial" | "full";
  note: string;
};

export type PeriodAccuracy = {
  score: number;
  present: number;
  complete: boolean;
  summary: string;
  groups: GroupCoverage[];
};

const HOLE_DAYS = 7;

export function activityDates(days: DayProfit[]): Record<DataGroupKey, Set<string>> {
  const oea = new Set<string>();
  const fedex = new Set<string>();
  const fees = new Set<string>();
  const claims = new Set<string>();
  days.forEach((row) => {
    if (row.sales || row.revenue || row.cogs) oea.add(row.date);
    if (row.shipping) fedex.add(row.date);
    if (row.fees) fees.add(row.date);
    if (row.claims) claims.add(row.date);
  });
  return { oea, fedex, fees, claims };
}

export function groupCoverage(
  from: string,
  to: string,
  span: SourceSpan,
  options: { activeDates?: Set<string>; requireActivity?: Set<string>; holeDays?: number } = {}
): { calendarDays: number; coveredDays: number; ratio: number; status: "none" | "partial" | "full" } {
  const calendarDays = dayCount(from, to);
  if (!calendarDays || !span.from || !span.to) {
    return { calendarDays, coveredDays: 0, ratio: 0, status: "none" };
  }

  const overlapFrom = from > span.from ? from : span.from;
  const overlapTo = to < span.to ? to : span.to;
  if (overlapFrom > overlapTo) {
    return { calendarDays, coveredDays: 0, ratio: 0, status: "none" };
  }

  const holeDays = options.holeDays ?? HOLE_DAYS;
  const active = options.activeDates;
  const required = options.requireActivity;
  let coveredDays = 0;

  if (!active) {
    coveredDays = dayCount(overlapFrom, overlapTo);
  } else {
    const days = eachDay(overlapFrom, overlapTo);
    let run = 0;
    const hole = new Set<string>();
    const flush = (end: number) => {
      if (run < holeDays) return;
      const start = end - run;
      const slice = days.slice(start, end);
      const hadSales = !required || slice.some((day) => required.has(day));
      if (hadSales) slice.forEach((day) => hole.add(day));
    };
    days.forEach((day, index) => {
      if (active.has(day)) {
        flush(index);
        run = 0;
        return;
      }
      run += 1;
    });
    flush(days.length);
    coveredDays = days.filter((day) => !hole.has(day)).length;
  }

  const ratio = coveredDays / calendarDays;
  const status = ratio <= 0 ? "none" : ratio >= 0.995 ? "full" : "partial";
  return { calendarDays, coveredDays, ratio, status };
}

const NOTE_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shortDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${NOTE_MONTHS[Number(month) - 1]} ${Number(day)}, ${year}`;
}

export function groupNote(
  status: GroupCoverage["status"],
  span: SourceSpan,
  from: string,
  to: string
): string {
  if (status === "full") return "Covers this range";
  if (status === "none" || !span.from || !span.to) return "Not in this range";
  const stops = span.to < to && span.to >= from;
  const starts = span.from > from && span.from <= to;
  if (starts && stops) return `${shortDate(span.from)} – ${shortDate(span.to)}`;
  if (stops) return `Stops ${shortDate(span.to)}`;
  if (starts) return `Starts ${shortDate(span.from)}`;
  return "Missing days inside this range";
}

export function formatAccuracy(score: number): string {
  if (!Number.isFinite(score) || score <= 0) return "0%";
  if (score >= 0.9999) return "100%";
  if (score >= 0.99) return `${(score * 100).toFixed(2)}%`;
  if (score >= 0.1) return `${(score * 100).toFixed(1)}%`;
  return `${(score * 100).toFixed(2)}%`;
}

export function feeStoreCoverage(days: DayProfit[], from: string, to: string): {
  ratio: number;
  covered: number;
  needed: number;
  withFees: StoreId[];
  missing: StoreId[];
} {
  const byDate = new Map<string, Partial<Record<StoreId, DayProfit>>>();
  const withFees = new Set<StoreId>();
  const withSales = new Set<StoreId>();
  days.forEach((row) => {
    if (row.date < from || row.date > to) return;
    if (!STORE_IDS.includes(row.marketplace as StoreId)) return;
    const store = row.marketplace as StoreId;
    const bucket = byDate.get(row.date) || {};
    bucket[store] = row;
    byDate.set(row.date, bucket);
  });
  let needed = 0;
  let covered = 0;
  byDate.forEach((bucket) => {
    STORE_IDS.forEach((store) => {
      const row = bucket[store];
      if (!row || !(row.sales || row.revenue || row.cogs)) return;
      withSales.add(store);
      needed += 1;
      if (row.fees) {
        withFees.add(store);
        covered += 1;
      }
    });
  });
  return {
    ratio: needed ? covered / needed : 0,
    covered,
    needed,
    withFees: STORE_IDS.filter((store) => withFees.has(store)),
    missing: STORE_IDS.filter((store) => withSales.has(store) && !withFees.has(store)),
  };
}

function feeStoreNote(
  have: StoreId[],
  missing: StoreId[],
  span: SourceSpan,
  from: string,
  to: string
): string {
  if (!have.length) return "Not in this range";
  if (!missing.length) return groupNote("full", span, from, to);
  const haveText = have.map((store) => STORE_LABELS[store]).join(" and ");
  const missingNames = missing.map((store) => STORE_LABELS[store]);
  const missingText =
    missingNames.length === 1
      ? missingNames[0]
      : `${missingNames.slice(0, -1).join(", ")} or ${missingNames[missingNames.length - 1]}`;
  const through = span.to && span.to < to && span.to >= from ? ` through ${shortDate(span.to)}` : "";
  return `${haveText} only${through}. No ${missingText} recs`;
}

export function periodAccuracy(
  from: string,
  to: string,
  coverage: ProfitHistory["coverage"],
  active: Partial<Record<DataGroupKey, Set<string>>> = {},
  days: DayProfit[] = []
): PeriodAccuracy {
  const groups = DATA_GROUPS.map((group) => {
    const span = coverage[group.key];
    const cover = groupCoverage(from, to, span, {
      activeDates: group.detectHoles ? active[group.key] : undefined,
      requireActivity: group.detectHoles ? active.oea : undefined,
    });
    let note = groupNote(cover.status, span, from, to);
    if (group.key === "fees" && days.length) {
      const fee = feeStoreCoverage(days, from, to);
      cover.ratio = fee.ratio;
      cover.coveredDays = fee.covered;
      cover.calendarDays = fee.needed || cover.calendarDays;
      cover.status = fee.ratio <= 0 ? "none" : fee.ratio >= 0.995 ? "full" : "partial";
      note = feeStoreNote(fee.withFees, fee.missing, span, from, to);
    }
    return {
      key: group.key,
      label: group.label,
      short: group.short,
      hint: group.hint,
      weight: group.weight,
      span,
      note,
      ...cover,
    };
  });

  const score = groups.reduce((sum, group) => sum + group.weight * group.ratio, 0);
  const present = groups.filter((group) => group.ratio > 0).length;
  const complete = score >= 0.995;
  const onlyOea = present === 1 && groups[0].ratio > 0;
  const gaps = groups.filter((group) => group.status !== "full");
  let summary = gaps
    .map((group) => {
      const note = /^(Stops|Starts|Not|Missing)/.test(group.note)
        ? `${group.note.charAt(0).toLowerCase()}${group.note.slice(1)}`
        : group.note;
      return /^(Amazon|Walmart|eBay)/.test(group.note) ? `${group.short}: ${group.note}` : `${group.short} ${note}`;
    })
    .join(". ");
  if (summary) summary = `${summary}.`;
  if (complete) summary = "Not missing data for this range.";
  else if (onlyOea) summary = "Only sell/buy is on file. Shipping, fees, and claims do not cover this range.";
  else if (!summary) summary = `${present} of 4 data groups cover this range.`;

  return { score, present, complete, summary, groups };
}
