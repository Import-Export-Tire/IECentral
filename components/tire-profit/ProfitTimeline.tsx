"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Card from "@/components/ui/Card";
import { formatMoney, plContribution, signedMoneyClass } from "@/lib/tire-profit/Foundation/money";
import {
  addDays,
  addMonths,
  addYears,
  clampDay,
  dayCount,
  endOfMonth,
  endOfYear,
  inRange,
  monthKey,
  startOfMonth,
  startOfYear,
  yearKey,
} from "@/lib/tire-profit/Foundation/dates";
import {
  collapseByDate,
  daysForStores,
  emptyDay,
  hasStoreSplit,
  sumDays,
  type DayProfit,
} from "@/lib/tire-profit/Models/daily";
import { activityDates, formatAccuracy, periodAccuracy } from "@/lib/tire-profit/Models/accuracy";
import { STORE_IDS, STORE_LABELS, type StoreId } from "@/lib/tire-profit/Models/oea";
import type { AddedFile } from "@/lib/tire-profit/Services/integrate";
import { useProfitHistory } from "./useProfitHistory";

type Grain = "year" | "month" | "week" | "day";
type ChartRow = { bucket: string; net: number; revenue: number; from: string; to: string };
type Spot = { from: string; to: string; grain: Grain };
type SourceKey = "oea" | "fedex" | "fees" | "claims" | "other";
type StoreFilter = "all" | StoreId[];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SOURCES: { key: SourceKey; label: string; detail: string }[] = [
  { key: "oea", label: "Sales", detail: "Revenue and cost of goods, from OEA" },
  { key: "fedex", label: "Shipping", detail: "FedEx bills" },
  { key: "fees", label: "Fees", detail: "Marketplace fees, from Accounting" },
  { key: "claims", label: "Claims", detail: "FedEx claim payments" },
  { key: "other", label: "Other", detail: "Pickup and anything left over" },
];
const GRAINS: Grain[] = ["year", "month", "week", "day"];

const ALL_SOURCES: Record<SourceKey, boolean> = {
  oea: true,
  fedex: true,
  fees: true,
  claims: true,
  other: true,
};

function weekday(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function barCount(grain: Grain, from: string, to: string): number {
  const days = dayCount(from, to);
  if (grain === "day") return days;
  if (grain === "week") return Math.ceil(days / 7);
  if (grain === "month") {
    let count = 0;
    let cursor = startOfMonth(from);
    const last = startOfMonth(to);
    while (cursor <= last) {
      count += 1;
      cursor = addMonths(cursor, 1);
    }
    return count;
  }
  return Number(yearKey(to)) - Number(yearKey(from)) + 1;
}

function grainFits(grain: Grain, from: string, to: string): boolean {
  const bars = barCount(grain, from, to);
  if (bars < 2) return false;
  if (grain === "day") return bars <= 93;
  if (grain === "week") return bars <= 52;
  return true;
}

function grainFor(from: string, to: string): Grain {
  const days = dayCount(from, to);
  const pick = (grain: Grain) => (grainFits(grain, from, to) ? grain : null);
  if (days > 800) return pick("year") || pick("month") || pick("week") || "day";
  if (days > 120) return pick("month") || pick("week") || pick("year") || "day";
  if (days > 45) return pick("week") || pick("day") || pick("month") || "day";
  return pick("day") || pick("week") || pick("month") || "day";
}

function fitGrain(grain: Grain, from: string, to: string): Grain | null {
  if (grainFits(grain, from, to)) return grain;
  const fallback = grainFor(from, to);
  if (grainFits(fallback, from, to)) return fallback;
  return GRAINS.find((item) => grainFits(item, from, to)) || null;
}

function shortSpan(from: string, to: string): string {
  const month = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1];
  const date = (day: string) => Number(day.slice(8));
  if (from === to) return `${month(from)} ${date(from)}`;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${month(from)} ${date(from)}–${date(to)}`;
  return `${month(from)} ${date(from)} – ${month(to)} ${date(to)}`;
}

function bucketLabel(unit: Grain, start: string, end: string, windowFrom: string, windowTo: string): string {
  if (unit === "year") return yearKey(start);
  if (unit === "month" && isCalendarMonth(start, end)) {
    const name = MONTHS[Number(start.slice(5, 7)) - 1];
    return yearKey(windowFrom) === yearKey(windowTo) ? name : `${name} ${yearKey(start)}`;
  }
  if (unit === "week") {
    const name = MONTHS[Number(start.slice(5, 7)) - 1];
    return yearKey(windowFrom) === yearKey(windowTo) ? `${name} ${Number(start.slice(8))}` : `${name} ${Number(start.slice(8))}, ${yearKey(start)}`;
  }
  if (unit === "day" && start === end) return `${Number(start.slice(5, 7))}/${Number(start.slice(8))}`;
  return shortSpan(start, end);
}

function isCalendarMonth(from: string, to: string): boolean {
  return from === startOfMonth(from) && to === endOfMonth(from);
}

function isCalendarYear(from: string, to: string): boolean {
  return from === startOfYear(from) && to === endOfYear(from);
}

function rangeLabel(from: string, to: string, last = ""): string {
  if (from === to) {
    const [year, month, day] = from.split("-");
    return `${MONTHS[Number(month) - 1]} ${Number(day)}, ${year}`;
  }
  if (
    yearKey(from) === yearKey(to) &&
    from.slice(5) === "01-01" &&
    (to === endOfYear(from) || to === last)
  ) {
    return yearKey(from);
  }
  if (isCalendarMonth(from, to)) {
    return `${MONTHS[Number(from.slice(5, 7)) - 1]} ${yearKey(from)}`;
  }
  const a = `${MONTHS[Number(from.slice(5, 7)) - 1]} ${Number(from.slice(8))}, ${yearKey(from)}`;
  const b = `${MONTHS[Number(to.slice(5, 7)) - 1]} ${Number(to.slice(8))}, ${yearKey(to)}`;
  return `${a} – ${b}`;
}

function isYearWindow(from: string, to: string, last = ""): boolean {
  return (
    yearKey(from) === yearKey(to) &&
    from.slice(5) === "01-01" &&
    (to === endOfYear(from) || to === last)
  );
}

function isMonthWindow(from: string, to: string): boolean {
  return monthKey(from) === monthKey(to) && from === startOfMonth(from) && from !== to;
}

function shiftRange(from: string, to: string, delta: number, first: string, last: string): { from: string; to: string } {
  let nextFrom = from;
  let nextTo = to;
  if (isYearWindow(from, to, last) || isCalendarYear(from, to)) {
    nextFrom = startOfYear(addYears(from, delta));
    nextTo = endOfYear(nextFrom);
  } else if (isMonthWindow(from, to) || isCalendarMonth(from, to)) {
    nextFrom = startOfMonth(addMonths(from, delta));
    nextTo = endOfMonth(nextFrom);
  } else {
    const size = dayCount(from, to);
    nextFrom = addDays(from, delta * size);
    nextTo = addDays(nextFrom, size - 1);
  }
  nextFrom = clampDay(nextFrom, first, last);
  nextTo = clampDay(nextTo, first, last);
  if (nextFrom > nextTo) return { from: first, to: last };
  return { from: nextFrom, to: nextTo };
}

function projectDay(row: DayProfit, sources: Record<SourceKey, boolean>): DayProfit {
  const revenue = sources.oea ? row.revenue : 0;
  const cogs = sources.oea ? row.cogs : 0;
  const shipping = sources.fedex ? row.shipping : 0;
  const fees = sources.fees ? row.fees : 0;
  const claims = sources.claims ? row.claims : 0;
  const other = sources.other ? row.other : 0;
  const sales = sources.oea ? row.sales : 0;
  return {
    ...row,
    revenue,
    cogs,
    shipping,
    fees,
    claims,
    other,
    sales,
    net: revenue - cogs - shipping - fees - other + claims,
  };
}

function hasActivity(row: DayProfit): boolean {
  return Boolean(row.sales || row.revenue || row.cogs || row.shipping || row.fees || row.claims || row.other || row.net);
}

function heatClass(net: number, peak: number): string {
  if (!net || !peak) return "bg-[var(--bg-tertiary)]";
  const t = Math.min(1, Math.abs(net) / peak);
  if (net > 0) {
    if (t > 0.66) return "bg-emerald-500/70 text-white";
    if (t > 0.33) return "bg-emerald-500/40";
    return "bg-emerald-500/20";
  }
  if (t > 0.66) return "bg-red-500/70 text-white";
  if (t > 0.33) return "bg-red-500/40";
  return "bg-red-500/20";
}

function completionColor(score: number): string {
  const t = Math.min(1, Math.max(0, score));
  return `hsl(${Math.round(t * 120)} 72% 42%)`;
}

function ChartTip({ row }: { row: ChartRow }) {
  const kept = marginOf(row.net, row.revenue);
  return (
    <div className="pointer-events-none rounded-xl border theme-border-secondary bg-[var(--bg-secondary)] px-3 py-2 shadow-[0_10px_28px_rgba(15,23,42,0.12)]">
      <p className="text-[11px] font-medium theme-text-tertiary">{rangeLabel(row.from, row.to)}</p>
      <p className={`mt-0.5 text-sm font-semibold tabular-nums ${signedMoneyClass(row.net)}`}>{formatMoney(row.net)}</p>
      {kept ? <p className="mt-0.5 text-[11px] theme-text-tertiary">{kept} kept</p> : null}
    </div>
  );
}

function axisMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}m`;
  if (abs >= 10000) return `${sign}$${Math.round(abs / 1000)}k`;
  if (abs >= 1000) {
    const thousands = Math.round(abs / 100) / 10;
    return `${sign}$${Number.isInteger(thousands) ? thousands.toFixed(0) : thousands}k`;
  }
  return `${sign}$${Math.round(abs)}`;
}

const COUNT_MS = 680;

function prefersStill() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function easeOut(t: number) {
  return 1 - (1 - t) ** 3;
}

function useAnimatedNumber(target: number, duration = COUNT_MS) {
  const [value, setValue] = useState(target);
  const valueRef = useRef(target);
  const frame = useRef(0);

  useEffect(() => {
    const from = valueRef.current;
    if (!Number.isFinite(target) || from === target || prefersStill()) {
      valueRef.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const next = t === 1 ? target : from + (target - from) * easeOut(t);
      valueRef.current = next;
      setValue(next);
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [target, duration]);

  return value;
}

type MotionBar = {
  key: string;
  bucket: string;
  from: string;
  to: string;
  revenue: number;
  targetNet: number;
  net: number;
  pos: number;
  span: number;
};

type ChartFrame = {
  bars: MotionBar[];
  low: number;
  high: number;
};

function domainOf(nets: number[]) {
  if (!nets.length) return { low: 0, high: 1 };
  const low = Math.min(0, ...nets);
  const high = Math.max(0, ...nets);
  const span = Math.max(high - low, 1);
  return { low: low - span * 0.04, high: high + span * 0.08 };
}

function placeRows(rows: ChartRow[]): MotionBar[] {
  const count = Math.max(rows.length, 1);
  return rows.map((row, index) => ({
    key: `${row.from}:${row.to}:${index}`,
    bucket: row.bucket,
    from: row.from,
    to: row.to,
    revenue: row.revenue,
    targetNet: row.net,
    net: row.net,
    pos: (index + 0.5) / count,
    span: 0.82 / count,
  }));
}

function sampleBars(current: MotionBar[], index: number, count: number) {
  if (current.length === 1) return { net: current[0].net, pos: current[0].pos, span: current[0].span };
  const scaled = (count <= 1 ? 0 : index / (count - 1)) * (current.length - 1);
  const i = Math.min(current.length - 1, Math.floor(scaled));
  const blend = scaled - i;
  const left = current[i];
  const right = current[Math.min(current.length - 1, i + 1)];
  return {
    net: left.net + (right.net - left.net) * blend,
    pos: left.pos + (right.pos - left.pos) * blend,
    span: left.span + (right.span - left.span) * blend,
  };
}

function seedBar(current: MotionBar[], row: ChartRow, index: number, count: number) {
  const hit = current.filter((bar) => bar.from <= row.to && row.from <= bar.to);
  if (!hit.length) {
    if (!current.length) {
      const slots = Math.max(count, 1);
      return { net: row.net, pos: (index + 0.5) / slots, span: 0.82 / slots };
    }
    return sampleBars(current, index, count);
  }
  const left = Math.min(...hit.map((bar) => bar.pos - bar.span / 2));
  const right = Math.max(...hit.map((bar) => bar.pos + bar.span / 2));
  return {
    net: hit.reduce((chosen, bar) => (Math.abs(bar.net) > Math.abs(chosen) ? bar.net : chosen), hit[0].net),
    pos: (left + right) / 2,
    span: Math.max(right - left, 0.001),
  };
}

function settledFrame(rows: ChartRow[]): ChartFrame {
  const bars = placeRows(rows);
  return { bars, ...domainOf(bars.map((bar) => bar.net)) };
}

function useChartMotion(rows: ChartRow[]) {
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const signature = rows.map((row) => `${row.bucket}:${row.net}:${row.from}:${row.to}`).join("|");
  const visualRef = useRef<ChartFrame | null>(null);
  const [frame, setFrame] = useState<ChartFrame>(() => settledFrame(rows));
  if (!visualRef.current) visualRef.current = frame;

  useEffect(() => {
    const target = rowsRef.current;
    const placed = placeRows(target);
    const current = visualRef.current ?? settledFrame(target);
    const unchanged =
      current.bars.length === placed.length &&
      current.bars.every((bar, index) => bar.from === placed[index].from && bar.to === placed[index].to && bar.net === placed[index].net && bar.bucket === placed[index].bucket);
    if (unchanged || prefersStill()) {
      const next = settledFrame(target);
      visualRef.current = next;
      setFrame(next);
      return;
    }
    const count = Math.max(target.length, 1);
    const origin = target.map((row, index) => seedBar(current.bars, row, index, count));
    const start = performance.now();
    let raf = 0;
    const draw = (eased: number) => {
      const bars = placed.map((end, index) => {
        const fromBar = origin[index];
        return {
          ...end,
          net: fromBar.net + (end.net - fromBar.net) * eased,
          pos: fromBar.pos + (end.pos - fromBar.pos) * eased,
          span: fromBar.span + (end.span - fromBar.span) * eased,
        };
      });
      const next: ChartFrame = { bars, ...domainOf(bars.map((bar) => bar.net)) };
      visualRef.current = next;
      setFrame(next);
    };
    draw(0);
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / COUNT_MS);
      draw(t === 1 ? 1 : easeOut(t));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [signature]);

  return frame;
}

function FadeSwap({ text, className = "" }: { text: string; className?: string }) {
  const [shown, setShown] = useState(text);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (text === shown) return;
    if (prefersStill()) {
      setShown(text);
      setVisible(true);
      return;
    }
    setVisible(false);
    const timer = window.setTimeout(() => {
      setShown(text);
      setVisible(true);
    }, 140);
    return () => window.clearTimeout(timer);
  }, [text, shown]);

  return (
    <span className={className} style={{ opacity: visible ? 1 : 0, transition: "opacity 140ms ease" }}>
      {shown}
    </span>
  );
}

function marginOf(net: number, revenue: number): string | null {
  if (!revenue) return null;
  return `${((net / revenue) * 100).toFixed(1)}%`;
}

function signedPct(value: number): string {
  const pct = value * 100;
  const body = `${Math.abs(pct).toFixed(Math.abs(pct) >= 10 ? 0 : 1)}%`;
  if (pct > 0) return `+${body}`;
  if (pct < 0) return `−${body}`;
  return body;
}

function Money({
  stored,
  side,
  className = "",
}: {
  stored: number;
  side: "in" | "out";
  className?: string;
}) {
  const amount = plContribution(side, stored);
  const shown = useAnimatedNumber(amount);
  return (
    <span className={`tabular-nums ${signedMoneyClass(amount)} ${className}`}>{formatMoney(shown)}</span>
  );
}

function Chip({
  active,
  children,
  onClick,
  title,
  disabled,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`h-8 shrink-0 rounded-full px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:h-7 ${
        active
          ? "bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      }`}
    >
      {children}
    </button>
  );
}

function ChipTrack({
  label,
  children,
  mobile = "row",
}: {
  label: string;
  children: ReactNode;
  mobile?: "row" | "grid" | "equal";
}) {
  const track =
    mobile === "grid"
      ? "grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-tertiary)] p-1 [&>button]:w-full [&>button]:px-1 sm:flex sm:flex-nowrap sm:gap-0.5 sm:overflow-x-auto sm:rounded-full sm:p-0.5 sm:[&>button]:w-auto sm:[&>button]:px-3 sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden"
      : mobile === "equal"
        ? "grid grid-cols-5 gap-1 rounded-xl bg-[var(--bg-tertiary)] p-1 [&>button]:w-full [&>button]:px-0.5 sm:flex sm:flex-nowrap sm:gap-0.5 sm:overflow-x-auto sm:rounded-full sm:p-0.5 sm:[&>button]:w-auto sm:[&>button]:px-3 sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden"
        : "flex min-w-0 flex-wrap gap-0.5 rounded-full bg-[var(--bg-tertiary)] p-0.5 sm:flex-nowrap sm:overflow-x-auto sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden";
  return (
    <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
      <span className="shrink-0 text-[11px] font-medium theme-text-tertiary sm:text-xs">{label}</span>
      <div role="group" aria-label={label} className={track}>
        {children}
      </div>
    </div>
  );
}

function AccuracyMeter({ score, label, caption }: { score: number; label: string; caption?: string }) {
  const shown = useAnimatedNumber(score);
  const r = 7;
  const c = 2 * Math.PI * r;
  const color = completionColor(shown);
  return (
    <span title={label} className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-1.5">
      <svg width="18" height="18" viewBox="0 0 18 18" className="shrink-0" aria-hidden>
        <circle cx="9" cy="9" r={r} fill="none" stroke="var(--bg-tertiary)" strokeWidth="2.5" />
        <circle
          cx="9"
          cy="9"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={`${c * Math.min(1, Math.max(0, shown))} ${c}`}
          transform="rotate(-90 9 9)"
        />
      </svg>
      <span className="text-xs font-semibold tabular-nums theme-text-primary">{formatAccuracy(shown)}</span>
      {caption ? <span className="text-xs font-medium theme-text-tertiary">{caption}</span> : null}
    </span>
  );
}

function CoverageBar({ ratio }: { ratio: number }) {
  return (
    <div className="mt-1 h-1 rounded-full bg-[var(--bg-tertiary)] overflow-hidden">
      <div
        className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
        style={{ width: `${Math.round(Math.min(1, Math.max(0, ratio)) * 1000) / 10}%` }}
      />
    </div>
  );
}

const LINE_NOTES: Record<string, string> = {
  Revenue: "What the marketplaces paid for sold tires.",
  COGS: "What those tires cost.",
  Shipping: "Matched orders keep their FedEx charge. Other marketplace charges stay in the total on the bill date and are not divided across orders.",
  Fees: "Marketplace fees matched to an order.",
  Other: "Pickups, plus fees and claims that didn't match an order.",
  Claims: "FedEx claim payments matched to an order.",
  Net: "Revenue minus costs, plus claims.",
};

function BridgeLine({
  row,
  revenue,
  scale,
}: {
  row: { label: string; amount: number; emphasize?: boolean; always?: boolean };
  revenue: number;
  scale: number;
}) {
  const open = Boolean(row.always || row.amount);
  const amount = useAnimatedNumber(row.amount);
  const keptTarget = row.label === "Net" && revenue ? (row.amount / revenue) * 100 : 0;
  const keptShown = useAnimatedNumber(keptTarget);
  const note = LINE_NOTES[row.label];
  const kept = row.label === "Net" && revenue ? `${keptShown.toFixed(1)}%` : null;
  return (
    <div
      aria-hidden={!open}
      className={`grid overflow-hidden transition-[grid-template-rows] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        open ? "grid-rows-[1fr]" : "pointer-events-none grid-rows-[0fr]"
      }`}
    >
      <div
        className={`min-h-0 overflow-hidden transition-opacity duration-300 ease-out motion-reduce:transition-none ${
          open ? "opacity-100 delay-100" : "opacity-0 delay-0"
        }`}
      >
      <div className="grid grid-cols-[8.75rem_minmax(0,1fr)_18ch] items-center gap-x-2 pb-1.5">
        <span className="flex items-baseline gap-1 text-xs">
          <span
            tabIndex={open && note ? 0 : undefined}
            className={`group relative outline-none ${note ? "cursor-help" : ""} ${row.emphasize ? "font-semibold theme-text-primary" : "theme-text-tertiary"}`}
          >
            {row.label}
            {note ? (
              <span
                role="tooltip"
                className="pointer-events-none absolute left-0 top-full z-30 mt-1 w-44 rounded-lg border theme-border-secondary bg-[var(--bg-secondary)] px-2.5 py-1.5 text-[11px] font-normal leading-snug theme-text-secondary opacity-0 shadow-[0_8px_24px_rgba(15,23,42,0.12)] transition-opacity group-hover:opacity-100 group-focus:opacity-100 sm:left-full sm:top-1/2 sm:ml-2 sm:mt-0 sm:-translate-y-1/2"
              >
                {note}
              </span>
            ) : null}
          </span>
          {kept ? (
            <span tabIndex={open ? 0 : undefined} className="group relative inline-block w-[8ch] cursor-help font-bold tabular-nums theme-text-primary outline-none">
              ({kept})
              <span
                role="tooltip"
                className="pointer-events-none absolute left-0 top-full z-30 mt-1 w-44 rounded-lg border theme-border-secondary bg-[var(--bg-secondary)] px-2.5 py-1.5 text-[11px] font-normal leading-snug theme-text-secondary opacity-0 shadow-[0_8px_24px_rgba(15,23,42,0.12)] transition-opacity group-hover:opacity-100 group-focus:opacity-100 sm:left-full sm:top-1/2 sm:ml-2 sm:mt-0 sm:-translate-y-1/2"
              >
                % of revenue kept
              </span>
            </span>
          ) : null}
        </span>
        <span className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
          <span
            className={`block h-full rounded-full ${amount < 0 ? "bg-red-500/75" : "bg-[var(--accent-primary)]"}`}
            style={{
              width: `${Math.max(
                amount ? 1.5 : 0,
                Math.round((Math.min(scale, Math.abs(amount)) / scale) * 1000) / 10
              )}%`,
            }}
          />
        </span>
        <span className={`whitespace-nowrap text-left text-xs tabular-nums ${row.emphasize ? "font-semibold" : "font-medium"}`}>
          <span className={signedMoneyClass(amount)}>{formatMoney(amount)}</span>
        </span>
      </div>
      </div>
    </div>
  );
}

function Bridge({
  revenue,
  rows,
}: {
  revenue: number;
  rows: { label: string; amount: number; emphasize?: boolean; always?: boolean }[];
}) {
  const scale = Math.max(Math.abs(revenue), 1);
  return (
    <div>
      {rows.map((row) => (
        <BridgeLine key={row.label} row={row} revenue={revenue} scale={scale} />
      ))}
    </div>
  );
}

const CHART_PAD = { left: 48, right: 8, top: 8, bottom: 22 };

function estimateTickWidth(text: string) {
  return Math.max(8, text.length * 6.6);
}

function weekTick(bar: MotionBar, prev: MotionBar | undefined, bars: MotionBar[]): string {
  const first = bars[0];
  if (!first) return "";
  const sameMonth = bars.every((item) => item.from.slice(0, 7) === first.from.slice(0, 7));
  const sameYear = bars.every((item) => yearKey(item.from) === yearKey(first.from));
  const monthChanged = !prev || prev.from.slice(0, 7) !== bar.from.slice(0, 7);
  if (sameMonth) return String(Number(bar.from.slice(8)));
  if (!monthChanged) return "";
  const name = MONTHS[Number(bar.from.slice(5, 7)) - 1];
  return sameYear ? name : `${name} ${yearKey(bar.from)}`;
}

function dayTick(bar: MotionBar, prev: MotionBar | undefined, bars: MotionBar[]): string {
  const first = bars[0];
  if (!first) return "";
  const sameMonth = bars.every((item) => item.from.slice(0, 7) === first.from.slice(0, 7));
  const monthChanged = !prev || prev.from.slice(0, 7) !== bar.from.slice(0, 7);
  if (sameMonth) return String(Number(bar.from.slice(8)));
  if (monthChanged) return MONTHS[Number(bar.from.slice(5, 7)) - 1];
  return bars.length <= 16 ? String(Number(bar.from.slice(8))) : "";
}

function axisTicks(bars: MotionBar[], unit: Grain, plotWidth: number, left: number): string[] {
  const texts = bars.map((bar, index) => {
    if (unit === "week") return weekTick(bar, bars[index - 1], bars);
    if (unit === "day") return dayTick(bar, bars[index - 1], bars);
    return bar.bucket;
  });
  const xs = bars.map((bar) => left + bar.pos * plotWidth);
  const shown = texts.map(() => false);
  const placed: { x: number; w: number }[] = [];
  const fits = (x: number, w: number) => placed.every((item) => Math.abs(x - item.x) >= (w + item.w) / 2 + 10);
  texts.forEach((text, index) => {
    if (!text) return;
    const w = estimateTickWidth(text);
    if (!fits(xs[index], w)) return;
    shown[index] = true;
    placed.push({ x: xs[index], w });
  });
  return shown.map((ok, index) => (ok ? texts[index] : ""));
}

function barPath(x: number, y: number, width: number, height: number, negative: boolean) {
  const radius = Math.min(5, width / 2, height / 2);
  if (width <= 0 || height <= 0 || radius <= 0) return "";
  if (negative) {
    return `M${x},${y} H${x + width} V${y + height - radius} Q${x + width},${y + height} ${x + width - radius},${y + height} H${x + radius} Q${x},${y + height} ${x},${y + height - radius} Z`;
  }
  return `M${x},${y + height} H${x + width} V${y + radius} Q${x + width},${y} ${x + width - radius},${y} H${x + radius} Q${x},${y} ${x},${y + radius} Z`;
}

function barBox(bar: MotionBar, plotWidth: number, left: number, yAt: (value: number) => number) {
  const width = Math.min(32, Math.max(1, bar.span * plotWidth));
  const x = left + bar.pos * plotWidth - width / 2;
  const baseline = yAt(0);
  const valueY = yAt(bar.net);
  return { x, y: Math.min(baseline, valueY), width, height: Math.abs(valueY - baseline) };
}

function ProfitChart({
  rows,
  unit,
  focus,
  onPick,
}: {
  rows: ChartRow[];
  unit: Grain;
  focus: string;
  onPick: (from: string, to: string) => void;
}) {
  const motion = useChartMotion(rows);
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const node = boxRef.current;
    if (!node) return;
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const plotWidth = Math.max(0, size.width - CHART_PAD.left - CHART_PAD.right);
  const plotHeight = Math.max(0, size.height - CHART_PAD.top - CHART_PAD.bottom);
  const span = motion.high - motion.low || 1;
  const yAt = (value: number) => CHART_PAD.top + plotHeight * (1 - (value - motion.low) / span);
  const ticks = [0, 0.25, 0.5, 0.75, 1]
    .map((step) => motion.low + (motion.high - motion.low) * step)
    .filter((tick, index, all) => index === 0 || axisMoney(tick) !== axisMoney(all[index - 1]));
  const hovered = motion.bars.find((bar) => bar.key === hover) ?? null;
  const hoveredBox = hovered ? barBox(hovered, plotWidth, CHART_PAD.left, yAt) : null;

  const labels = axisTicks(motion.bars, unit, plotWidth, CHART_PAD.left);
  const marks = motion.bars.map((bar, index) => {
    const box = barBox(bar, plotWidth, CHART_PAD.left, yAt);
    const x = CHART_PAD.left + bar.pos * plotWidth;
    const label = labels[index];
    const dim = focus && bar.from !== focus ? 0.28 : 1;
    return (
      <g key={bar.key}>
        <rect
          x={x - Math.max(box.width, 8) / 2}
          y={CHART_PAD.top}
          width={Math.max(box.width, 8)}
          height={plotHeight}
          fill="transparent"
          className="cursor-pointer"
          onMouseEnter={() => setHover(bar.key)}
          onClick={() => onPick(bar.from, bar.to)}
        />
        {box.height >= 0.5 ? (
          <path
            d={barPath(box.x, box.y, box.width, box.height, bar.net < 0)}
            fill={bar.net < 0 ? "#ef4444" : "var(--accent-primary)"}
            opacity={dim}
            pointerEvents="none"
          />
        ) : null}
        {label ? (
          <text x={x} y={size.height - 6} textAnchor="middle" fill="var(--text-tertiary)" fontSize={11} fontFamily="inherit">
            {label}
          </text>
        ) : null}
      </g>
    );
  });

  return (
    <div ref={boxRef} className="relative h-full w-full min-w-0" onMouseLeave={() => setHover(null)}>
      {size.width > 0 && size.height > 0 ? (
        <svg width={size.width} height={size.height} className="block overflow-visible" role="img" aria-label="Profit by period">
          {ticks.map((tick, index) => (
            <g key={index}>
              <line
                x1={CHART_PAD.left}
                x2={size.width - CHART_PAD.right}
                y1={yAt(tick)}
                y2={yAt(tick)}
                stroke="var(--border-secondary)"
                strokeOpacity={0.7}
              />
              <text
                x={CHART_PAD.left - 8}
                y={yAt(tick)}
                dy="0.32em"
                textAnchor="end"
                fill="var(--text-tertiary)"
                fontSize={11}
                fontFamily="inherit"
              >
                {axisMoney(tick)}
              </text>
            </g>
          ))}
          <line
            x1={CHART_PAD.left}
            x2={size.width - CHART_PAD.right}
            y1={yAt(0)}
            y2={yAt(0)}
            stroke="var(--text-tertiary)"
            strokeOpacity={0.45}
          />
          {marks}
        </svg>
      ) : null}
      {hovered && hoveredBox ? (
        <div
          className="absolute z-20"
          style={{
            left: hoveredBox.x + hoveredBox.width / 2,
            top: Math.max(0, hoveredBox.y - 8),
            transform: "translate(-50%, -100%)",
          }}
        >
          <ChartTip
            row={{
              bucket: hovered.bucket,
              net: hovered.targetNet,
              revenue: hovered.revenue,
              from: hovered.from,
              to: hovered.to,
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

function KeptLine({ net, revenue, className }: { net: number; revenue: number; className?: string }) {
  const shown = useAnimatedNumber(revenue ? (net / revenue) * 100 : 0);
  if (!revenue) return null;
  return <span className={className}>{shown.toFixed(1)}% kept</span>;
}

function PriorChange({ current, previous, compared }: { current: number; previous: number; compared: string }) {
  const delta = useAnimatedNumber(current - previous);
  const ratio = useAnimatedNumber(previous ? (current - previous) / Math.abs(previous) : 0);
  const showRatio = previous && Math.abs((current - previous) / previous) <= 3;
  return (
    <p className="text-sm">
      <span className={`font-semibold ${signedMoneyClass(current - previous)}`}>
        {delta > 0 ? "+" : ""}
        {formatMoney(delta)}
        {showRatio ? ` (${signedPct(ratio)})` : ""}
      </span>
      <FadeSwap text={` vs ${compared}`} className="theme-text-tertiary" />
    </p>
  );
}

export default function ProfitTimeline({ additions = [] }: { additions?: AddedFile[] }) {
  const { view, error, loading } = useProfitHistory(additions);
  const [from, setFrom] = useState("2026-01-01");
  const [to, setTo] = useState("2026-10-31");
  const [grain, setGrain] = useState<Grain>("month");
  const [stores, setStores] = useState<StoreFilter>("all");
  const [sources, setSources] = useState<Record<SourceKey, boolean>>(ALL_SOURCES);
  const [trail, setTrail] = useState<Spot[]>([]);
  const placed = useRef(false);
  useEffect(() => {
    if (!view?.days.length || placed.current) return;
    placed.current = true;
    const last = view.days[view.days.length - 1]?.date;
    const first = view.days[0]?.date;
    if (!last || !first) return;
    const start = clampDay(`${yearKey(last)}-01-01`, first, last);
    setFrom(start);
    setTo(last);
    setGrain(grainFor(start, last));
  }, [view]);

  const bounds = useMemo(() => {
    if (!view?.days.length) return { first: from, last: to, years: [] as string[] };
    const dates = view.days.map((row) => row.date);
    return {
      first: dates[0],
      last: dates[dates.length - 1],
      years: Array.from(new Set(dates.map((date) => yearKey(date)))),
    };
  }, [view, from, to]);

  const applyRange = (
    nextFrom: string,
    nextTo: string,
    nextGrain?: Grain,
    mode: "jump" | "nudge" | "drill" = "jump"
  ) => {
    const start = clampDay(nextFrom, bounds.first, bounds.last);
    const end = clampDay(nextTo, bounds.first, bounds.last);
    const ordered = start <= end ? { from: start, to: end } : { from: end, to: start };
    const grainNext = nextGrain || grainFor(ordered.from, ordered.to);
    if (ordered.from === from && ordered.to === to && grainNext === grain) return;
    if (mode === "drill") {
      const anotherDay = from === to && ordered.from === ordered.to && trail.length > 0;
      if (!anotherDay) setTrail((prev) => [...prev, { from, to, grain }].slice(-8));
    } else if (mode === "jump") {
      setTrail([]);
    }
    setFrom(ordered.from);
    setTo(ordered.to);
    setGrain(grainNext);
  };

  function restore(index: number) {
    const spot = trail[index];
    if (!spot) return;
    setTrail((prev) => prev.slice(0, index));
    setFrom(spot.from);
    setTo(spot.to);
    setGrain(spot.grain);
  }

  const storeDays = useMemo(() => {
    if (!view) return [];
    return daysForStores(view.days, stores);
  }, [view, stores]);

  const periodDays = useMemo(() => {
    return collapseByDate(
      storeDays.filter((row) => inRange(row.date, from, to)).map((row) => projectDay(row, sources))
    );
  }, [storeDays, from, to, sources]);

  const period = useMemo(() => sumDays(periodDays), [periodDays]);
  const priorWindow = useMemo(() => {
    const next = shiftRange(from, to, -1, bounds.first, bounds.last);
    if (next.to >= from) return null;
    const ratio = dayCount(next.from, next.to) / Math.max(1, dayCount(from, to));
    if (ratio < 0.85 || ratio > 1.15) return null;
    return next;
  }, [from, to, bounds.first, bounds.last]);
  const prior = useMemo(() => {
    if (!priorWindow) return null;
    const days = collapseByDate(
      storeDays.filter((row) => inRange(row.date, priorWindow.from, priorWindow.to)).map((row) => projectDay(row, sources))
    );
    return { ...priorWindow, net: sumDays(days).net };
  }, [priorWindow, storeDays, sources]);
  const compareRows = useMemo(() => {
    if (!view) return [];
    const inWindow = view.days
      .filter((row) => inRange(row.date, from, to))
      .map((row) => projectDay(row, sources));
    return STORE_IDS.map((id) => ({
      id,
      label: STORE_LABELS[id],
      ...sumDays(inWindow.filter((row) => row.marketplace === id)),
    }));
  }, [view, from, to, sources]);
  const accuracy = useMemo(() => {
    if (!view) {
      return periodAccuracy(from, to, {
        oea: { from: null, to: null, rows: 0, files: [] },
        fedex: { from: null, to: null, rows: 0, files: [] },
        fees: { from: null, to: null, rows: 0, files: [] },
        claims: { from: null, to: null, rows: 0, files: [] },
      });
    }
    return periodAccuracy(from, to, view.coverage, activityDates(view.days), view.days);
  }, [view, from, to]);

  const unit = fitGrain(grain, from, to);
  useEffect(() => {
    if (unit && unit !== grain) setGrain(unit);
  }, [unit, grain]);

  const chartRows = useMemo(() => {
    if (!unit) return [];
    const push = (start: string, end: string, net: number, revenue: number): ChartRow => ({
      bucket: bucketLabel(unit, start, end, from, to),
      net,
      revenue,
      from: start,
      to: end,
    });
    if (unit === "year") {
      return bounds.years
        .filter((year) => year >= yearKey(from) && year <= yearKey(to))
        .map((year) => {
          const totals = sumDays(periodDays.filter((row) => yearKey(row.date) === year));
          const start = `${year}-01-01` < from ? from : `${year}-01-01`;
          const end = `${year}-12-31` > to ? to : `${year}-12-31`;
          return push(start, end, totals.net, totals.revenue);
        });
    }
    if (unit === "month") {
      const buckets: ChartRow[] = [];
      let cursor = startOfMonth(from);
      const last = startOfMonth(to);
      while (cursor <= last) {
        const key = monthKey(cursor);
        const totals = sumDays(periodDays.filter((row) => monthKey(row.date) === key));
        const start = cursor < from ? from : cursor;
        const end = endOfMonth(cursor) > to ? to : endOfMonth(cursor);
        buckets.push(push(start, end, totals.net, totals.revenue));
        cursor = addMonths(cursor, 1);
      }
      return buckets;
    }
    if (unit === "week") {
      const buckets: ChartRow[] = [];
      let cursor = from;
      while (cursor <= to) {
        const weekEnd = addDays(cursor, 6) < to ? addDays(cursor, 6) : to;
        const totals = sumDays(periodDays.filter((row) => inRange(row.date, cursor, weekEnd)));
        buckets.push(push(cursor, weekEnd, totals.net, totals.revenue));
        cursor = addDays(weekEnd, 1);
      }
      return buckets;
    }
    if (from === to) {
      const start = clampDay(startOfMonth(from), bounds.first, bounds.last);
      const end = clampDay(endOfMonth(from), bounds.first, bounds.last);
      const days = collapseByDate(
        storeDays.filter((row) => inRange(row.date, start, end)).map((row) => projectDay(row, sources))
      );
      const byDate = new Map(days.map((row) => [row.date, row]));
      const buckets: ChartRow[] = [];
      let cursor = start;
      while (cursor <= end) {
        const row = byDate.get(cursor);
        buckets.push(push(cursor, cursor, row?.net ?? 0, row?.revenue ?? 0));
        cursor = addDays(cursor, 1);
      }
      return buckets;
    }
    const byDate = new Map(periodDays.map((row) => [row.date, row]));
    const buckets: ChartRow[] = [];
    let day = from;
    while (day <= to) {
      const row = byDate.get(day);
      buckets.push(push(day, day, row?.net ?? 0, row?.revenue ?? 0));
      day = addDays(day, 1);
    }
    return buckets;
  }, [unit, from, to, periodDays, bounds.years, bounds.first, bounds.last, storeDays, sources]);

  const sameMonth = monthKey(from) === monthKey(to);
  const monthSeries = useMemo(() => {
    if (!sameMonth) return [];
    const start = clampDay(startOfMonth(from), bounds.first, bounds.last);
    const end = clampDay(endOfMonth(from), bounds.first, bounds.last);
    return collapseByDate(
      storeDays.filter((row) => inRange(row.date, start, end)).map((row) => projectDay(row, sources))
    );
  }, [sameMonth, from, bounds.first, bounds.last, storeDays, sources]);
  const monthDays = sameMonth ? calendarDays(startOfMonth(from), endOfMonth(from), monthSeries) : [];
  const heatPeak = Math.max(1, ...(monthSeries.length ? monthSeries : periodDays).map((row) => Math.abs(row.net)));

  const presets = useMemo(() => {
    const { first, last } = bounds;
    const ytdFrom = clampDay(`${yearKey(last)}-01-01`, first, last);
    const thisMonthFrom = startOfMonth(last);
    const lastMonthFrom = startOfMonth(addMonths(last, -1));
    const lastMonthTo = endOfMonth(lastMonthFrom);
    return [
      { id: "all", label: "All time", from: first, to: last },
      { id: "ytd", label: "Year so far", from: ytdFrom, to: last },
      { id: "90d", label: "90 days", from: clampDay(addDays(last, -89), first, last), to: last },
      { id: "30d", label: "30 days", from: clampDay(addDays(last, -29), first, last), to: last },
      { id: "lastMonth", label: "Last month", from: lastMonthFrom, to: clampDay(lastMonthTo, first, last) },
      { id: "month", label: "This month", from: thisMonthFrom, to: last },
    ];
  }, [bounds]);

  const selectedPreset = presets.find((item) => item.from === from && item.to === to)?.id || "";
  const splitReady = view ? hasStoreSplit(view.days) : false;

  if (loading) {
    return (
      <Card>
        <p className="text-sm theme-text-secondary">Loading profit…</p>
      </Card>
    );
  }
  if (error || !view) {
    return (
      <Card>
        <p className="text-sm text-red-500">{error || "No archive history yet."}</p>
      </Card>
    );
  }

  const label = rangeLabel(from, to, bounds.last);
  const showHeatmap = sameMonth && !isMonthWindow(from, to);
  const bridgeRows: { label: string; amount: number; emphasize?: boolean; always?: boolean }[] = [
    { label: "Revenue", amount: plContribution("in", period.revenue), always: true },
    { label: "COGS", amount: plContribution("out", period.cogs) },
    { label: "Shipping", amount: plContribution("out", period.shipping) },
    { label: "Fees", amount: plContribution("out", period.fees) },
    { label: "Other", amount: plContribution("out", period.other) },
    { label: "Claims", amount: plContribution("in", period.claims) },
    { label: "Net", amount: plContribution("in", period.net), emphasize: true, always: true },
  ];
  const storePeak = Math.max(1, ...compareRows.map((row) => Math.abs(row.net)));
  const presetOrder = ["all", "ytd", "90d", "30d", "lastMonth", "month"];
  const orderedPresets = presetOrder
    .map((id) => presets.find((item) => item.id === id))
    .filter((item): item is (typeof presets)[number] => Boolean(item));

  const step = (delta: number) => {
    const next = shiftRange(from, to, delta, bounds.first, bounds.last);
    applyRange(next.from, next.to, grain, "nudge");
  };
  const spotName = (spot: Spot) => {
    const preset = presets.find((item) => item.from === spot.from && item.to === spot.to);
    if (preset && ["all", "ytd", "90d", "30d"].includes(preset.id)) return preset.label;
    return rangeLabel(spot.from, spot.to, bounds.last);
  };
  const storeName =
    stores === "all" ? "" : stores.length === 1 ? STORE_LABELS[stores[0]] : stores.map((id) => STORE_LABELS[id]).join(", ");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto sm:overflow-hidden">
      <div className="space-y-2 rounded-2xl border theme-border-secondary bg-[var(--bg-secondary)] px-2 py-2 sm:sticky sm:top-0 sm:z-10">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-9 w-full items-center rounded-full bg-[var(--bg-tertiary)] sm:h-8 sm:w-auto">
            <button
              type="button"
              aria-label="Earlier period"
              disabled={from <= bounds.first}
              onClick={() => step(-1)}
              className="h-9 rounded-full px-3 text-xs font-medium theme-text-secondary hover:bg-[var(--bg-secondary)] disabled:opacity-30 sm:h-8"
            >
              Earlier
            </button>
            <div className="flex h-9 min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 sm:h-8 sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden">
              {trail.map((spot, index) => (
                <span key={`${spot.from}-${spot.to}-${index}`} className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => restore(index)}
                    className="whitespace-nowrap text-xs theme-text-tertiary hover:text-[var(--text-primary)] hover:underline"
                  >
                    {index === trail.length - 1 ? `← ${spotName(spot)}` : spotName(spot)}
                  </button>
                  <span className="text-xs theme-text-tertiary">/</span>
                </span>
              ))}
              <FadeSwap
                text={label}
                className="flex h-9 min-w-0 flex-1 items-center justify-center whitespace-nowrap text-sm font-semibold theme-text-primary sm:h-8 sm:flex-none"
              />
            </div>
            <button
              type="button"
              aria-label="Later period"
              disabled={to >= bounds.last}
              onClick={() => step(1)}
              className="h-9 rounded-full px-3 text-xs font-medium theme-text-secondary hover:bg-[var(--bg-secondary)] disabled:opacity-30 sm:h-8"
            >
              Later
            </button>
          </div>
          <ChipTrack label="Window" mobile="grid">
            {orderedPresets.map((item) => (
              <Chip
                key={item.id}
                active={selectedPreset === item.id}
                title={`${rangeLabel(item.from, item.to, bounds.last)}. One bar per ${grainFor(item.from, item.to)}.`}
                onClick={() => applyRange(item.from, item.to)}
              >
                {item.label}
              </Chip>
            ))}
          </ChipTrack>
        </div>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-medium theme-text-tertiary">
              From
              <input
                type="date"
                aria-label="From"
                value={from}
                min={bounds.first}
                max={bounds.last}
                onChange={(event) => applyRange(event.target.value, to, grain)}
                className="h-9 rounded-lg border theme-border-secondary bg-transparent px-2 text-xs theme-text-primary sm:h-8"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs font-medium theme-text-tertiary">
              To
              <input
                type="date"
                aria-label="To"
                value={to}
                min={bounds.first}
                max={bounds.last}
                onChange={(event) => applyRange(from, event.target.value, grain)}
                className="h-9 rounded-lg border theme-border-secondary bg-transparent px-2 text-xs theme-text-primary sm:h-8"
              />
            </label>
          </div>
          <ChipTrack label="Include" mobile="equal">
            {SOURCES.map((item) => (
              <Chip
                key={item.key}
                title={sources[item.key] ? `${item.detail}. Included.` : `${item.detail}. Left out.`}
                active={sources[item.key]}
                onClick={() => setSources((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
              >
                {item.label}
              </Chip>
            ))}
          </ChipTrack>
        </div>
      </div>

        <Card padding="sm" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border theme-border-secondary bg-[var(--bg-secondary)] sm:!p-5">
          <p className="text-xs font-medium theme-text-tertiary">
            {storeName ? `${storeName} net` : "Net"}
            {storeName ? (
              <button
                type="button"
                onClick={() => setStores("all")}
                className="ml-2 font-medium theme-text-secondary hover:underline"
              >
                All stores
              </button>
            ) : null}
          </p>
          <p className="mt-1">
            <Money stored={period.net} side="in" className="text-4xl font-semibold tracking-tight sm:text-5xl" />
          </p>
          <div className="mt-2 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1">
            {prior && prior.net ? (
              <PriorChange current={period.net} previous={prior.net} compared={rangeLabel(prior.from, prior.to, bounds.last)} />
            ) : null}
            <div className="flex items-center gap-3">
              {period.revenue ? <KeptLine net={period.net} revenue={period.revenue} className="text-sm theme-text-secondary" /> : null}
              <AccuracyMeter
                score={accuracy.score}
                label={accuracy.complete ? "Not missing data" : accuracy.summary}
                caption="complete"
              />
            </div>
          </div>
          {period.revenue === 0 ? (
            <p className="mt-1 text-sm text-amber-500">
              No sales in this range.
              {period.shipping ? " The net is shipping." : period.fees ? " The net is fees." : ""}
            </p>
          ) : null}

          <div className={`mt-4 grid min-h-0 flex-1 gap-6 sm:mt-6 sm:gap-8 ${unit ? "lg:grid-cols-[minmax(0,1.45fr)_minmax(17rem,0.8fr)]" : ""}`}>
            {unit ? (
            <div className="flex h-full min-h-0 min-w-0 flex-col">
                  <div className="mb-2 flex justify-start sm:justify-end">
                    <ChipTrack label="By">
                      {GRAINS.filter((item) => grainFits(item, from, to)).map((item) => (
                        <Chip
                          key={item}
                          active={unit === item}
                          title={`One bar per ${item}`}
                          onClick={() => setGrain(item)}
                        >
                          {item[0].toUpperCase() + item.slice(1)}
                        </Chip>
                      ))}
                    </ChipTrack>
                  </div>
                  <div className="h-52 w-full min-w-0 sm:h-auto sm:min-h-36 sm:flex-1">
                    <ProfitChart
                      rows={chartRows}
                      unit={unit}
                      focus={from === to ? from : ""}
                      onPick={(start, end) => applyRange(start, end, grainFor(start, end), "drill")}
                    />
                  </div>
            </div>
            ) : null}

            <div className="min-w-0 lg:self-start">
              <Bridge revenue={period.revenue} rows={bridgeRows} />
              {splitReady ? (
                <div className="mt-6">
                  <ChipTrack label="Store">
                    <Chip active={stores === "all"} title="Amazon, Walmart, and eBay together" onClick={() => setStores("all")}>
                      All
                    </Chip>
                    {STORE_IDS.map((id) => (
                      <Chip
                        key={id}
                        active={stores !== "all" && stores.length === 1 && stores[0] === id}
                        title={`${STORE_LABELS[id]} only`}
                        onClick={() => setStores(stores !== "all" && stores.length === 1 && stores[0] === id ? "all" : [id])}
                      >
                        {STORE_LABELS[id]}
                      </Chip>
                    ))}
                  </ChipTrack>
                  <div className="mt-3 space-y-1">
                  {compareRows.map((row) => {
                    const isolated = stores !== "all" && stores.length === 1 && stores[0] === row.id;
                    return (
                      <button
                        key={row.id}
                        type="button"
                        aria-pressed={isolated}
                        title={isolated ? "All stores" : `${row.label} only`}
                        onClick={() => setStores(isolated ? "all" : [row.id])}
                        className={`block w-full rounded-xl px-2 py-2 text-left transition-colors hover:bg-[var(--bg-hover)] sm:py-1.5 ${
                          isolated ? "bg-[var(--accent-primary)]/10" : stores === "all" ? "" : "opacity-40"
                        }`}
                      >
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="text-sm font-medium theme-text-primary">{row.label}</span>
                          <Money stored={row.net} side="in" className="text-sm font-semibold" />
                        </span>
                        <span className="mt-1 flex items-center gap-2">
                          <span className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
                            <span
                              className={`block h-full rounded-full transition-[width] duration-700 ease-out ${row.net < 0 ? "bg-red-500" : "bg-[var(--accent-primary)]"}`}
                              style={{ width: `${Math.round((Math.abs(row.net) / storePeak) * 1000) / 10}%` }}
                            />
                          </span>
                          <KeptLine
                            net={row.net}
                            revenue={row.revenue}
                            className="w-[4.75rem] shrink-0 text-right text-[11px] tabular-nums theme-text-tertiary"
                          />
                        </span>
                      </button>
                    );
                  })}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {showHeatmap && monthDays.length ? (
            <div className="mt-6 w-full max-w-sm">
              <button
                type="button"
                onClick={() => {
                  const start = clampDay(startOfMonth(from), bounds.first, bounds.last);
                  const end = clampDay(endOfMonth(from), bounds.first, bounds.last);
                  const monthIndex = trail.findIndex((spot) => spot.from === start && spot.to === end);
                  if (monthIndex >= 0) restore(monthIndex);
                  else applyRange(start, end, "day", "jump");
                }}
                className="mb-2 text-xs font-medium theme-text-secondary hover:underline"
              >
                ← {MONTHS[Number(from.slice(5, 7)) - 1]} {yearKey(from)}
              </button>
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-[0.06em] theme-text-tertiary">
                {WEEKDAYS.map((name) => (
                  <div key={name} className="py-0.5">
                    {name.slice(0, 1)}
                  </div>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1">
                {monthDays.map((cell, index) =>
                  cell ? (
                    <button
                      key={cell.date}
                      type="button"
                      title={hasActivity(cell) ? formatMoney(plContribution("in", cell.net)) : undefined}
                      aria-label={`${cell.date}${hasActivity(cell) ? ` ${formatMoney(plContribution("in", cell.net))}` : ""}`}
                      aria-pressed={cell.date >= from && cell.date <= to}
                      onClick={() => applyRange(cell.date, cell.date, "day", "drill")}
                      className={`flex h-10 items-center justify-center rounded-lg text-[11px] font-medium transition-colors duration-200 sm:h-8 ${heatClass(cell.net, heatPeak)} ${
                        cell.date >= from && cell.date <= to ? "ring-2 ring-[var(--accent-primary)]" : ""
                      }`}
                    >
                      {Number(cell.date.slice(8))}
                    </button>
                  ) : (
                    <div key={`pad-${index}`} />
                  )
                )}
              </div>
            </div>
          ) : null}
        </Card>

        <details className="group shrink-0 rounded-2xl border theme-border-secondary px-3 py-2">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium theme-text-primary [&::-webkit-details-marker]:hidden">
            <span className="text-xs theme-text-tertiary transition-transform group-open:rotate-90">›</span>
            {accuracy.complete ? "Sources cover this range" : "What's missing"}
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 lg:grid-cols-4">
            {accuracy.groups.map((group) => (
              <div key={group.key} title={`${group.hint}. ${group.note}`} className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-medium theme-text-primary">{group.short}</span>
                  <span className="shrink-0 text-[11px] tabular-nums theme-text-tertiary">{formatAccuracy(group.ratio)}</span>
                </div>
                <p className="truncate text-[11px] leading-4 theme-text-secondary">{group.note}</p>
                <CoverageBar ratio={group.ratio} />
              </div>
            ))}
          </div>
        </details>
      </div>
    </div>
  );
}

function calendarDays(from: string, to: string, days: DayProfit[]): Array<DayProfit | null> {
  const byDate = new Map(days.map((row) => [row.date, row]));
  const cells: Array<DayProfit | null> = [];
  for (let i = 0; i < weekday(from); i += 1) cells.push(null);
  let cursor = from;
  while (cursor <= to) {
    cells.push(byDate.get(cursor) || emptyDay(cursor));
    cursor = addDays(cursor, 1);
  }
  return cells;
}
