"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { plContribution } from "@/lib/tire-profit/Foundation/money";
import {
  addDays,
  addMonths,
  clampDay,
  dayCount,
  endOfMonth,
  inRange,
  startOfMonth,
  yearKey,
} from "@/lib/tire-profit/Foundation/dates";
import { collapseByDate, daysForStores, sumDays, type DayProfit } from "@/lib/tire-profit/Models/daily";
import { STORE_IDS, STORE_LABELS, type MarketplaceId, type StoreId } from "@/lib/tire-profit/Models/oea";
import type { AddedFile } from "@/lib/tire-profit/Services/integrate";
import type { LineTotals, TireLine, TireSku } from "@/lib/tire-profit/Models/lines";
import { CountCell, DepthMoney, MoneyCell, TextCell, ToggleHead, ToggleMoneyCell } from "./sheetCells";
import {
  feePct,
  keptPct,
  LINE_COLUMNS,
  PERIOD_COLUMNS,
  PERIOD_MONEY,
  TIRE_COLUMNS,
  type Totals,
} from "./sheetColumns";
import { useProfitHistory } from "./useProfitHistory";
import "./sheet.css";

type Grain = "month" | "week" | "tire" | "line";
type StoreFilter = "all" | StoreId;
type SheetRow = Totals & { label: string; from: string; to: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function storeNameOf(store: MarketplaceId | "mixed") {
  if (store === "mixed") return "Mixed";
  if (store === "unassigned") return "—";
  return STORE_LABELS[store];
}

function isIsoDay(date: string | undefined): date is string {
  return Boolean(date && /^\d{4}-\d{2}-\d{2}/.test(date));
}

function monthName(date: string | undefined) {
  if (!isIsoDay(date)) return "";
  return MONTHS[Number(date.slice(5, 7)) - 1] || "";
}

function dayNum(date: string | undefined) {
  if (!isIsoDay(date)) return "";
  return Number(date.slice(8));
}

function isFullMonth(from: string, to: string) {
  return isIsoDay(from) && isIsoDay(to) && from === startOfMonth(from) && to === endOfMonth(from);
}

function periodLabel(from: string | undefined, to: string | undefined, grain: Grain) {
  if (!isIsoDay(from) || !isIsoDay(to)) return "—";
  if (grain === "month" && isFullMonth(from, to)) return `${monthName(from)} ${yearKey(from)}`;
  if (from === to) return `${monthName(from)} ${dayNum(from)}, ${yearKey(from)}`;
  if (from.slice(0, 7) === to.slice(0, 7)) {
    return `${monthName(from)} ${dayNum(from)}–${dayNum(to)}, ${yearKey(from)}`;
  }
  if (yearKey(from) === yearKey(to)) {
    return `${monthName(from)} ${dayNum(from)} – ${monthName(to)} ${dayNum(to)}, ${yearKey(from)}`;
  }
  return `${monthName(from)} ${dayNum(from)}, ${yearKey(from)} – ${monthName(to)} ${dayNum(to)}, ${yearKey(to)}`;
}

function isLineRow(row: TireSku | TireLine): row is TireLine {
  return "kind" in row && isIsoDay(row.date);
}

function bucketRows(days: DayProfit[], grain: Grain, from: string, to: string): SheetRow[] {
  const rows: SheetRow[] = [];
  if (grain === "month") {
    let cursor = startOfMonth(from);
    const last = startOfMonth(to);
    while (cursor <= last) {
      const start = cursor < from ? from : cursor;
      const end = endOfMonth(cursor) > to ? to : endOfMonth(cursor);
      const totals = sumDays(days.filter((row) => inRange(row.date, start, end)));
      rows.push({ ...totals, from: start, to: end, label: periodLabel(start, end, "month") });
      cursor = addMonths(cursor, 1);
    }
    return rows;
  }
  let cursor = from;
  while (cursor <= to) {
    const weekEnd = addDays(cursor, 6) < to ? addDays(cursor, 6) : to;
    const totals = sumDays(days.filter((row) => inRange(row.date, cursor, weekEnd)));
    rows.push({ ...totals, from: cursor, to: weekEnd, label: periodLabel(cursor, weekEnd, "week") });
    cursor = addDays(weekEnd, 1);
  }
  return rows;
}

function csvCell(value: string | number) {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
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

function ChipTrack({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
      <span className="shrink-0 text-[11px] font-medium theme-text-tertiary sm:text-xs">{label}</span>
      <div role="group" aria-label={label} className="flex min-w-0 flex-wrap gap-0.5 rounded-full bg-[var(--bg-tertiary)] p-0.5">
        {children}
      </div>
    </div>
  );
}

export default function ProfitSheet({ additions = [] }: { additions?: AddedFile[] }) {
  const { view, error, loading } = useProfitHistory(additions);
  const [from, setFrom] = useState("2026-01-01");
  const [to, setTo] = useState("2026-10-31");
  const [grain, setGrain] = useState<Grain>("month");
  const [store, setStore] = useState<StoreFilter>("all");
  const [item, setItem] = useState("");
  const [search, setSearch] = useState("");
  const [find, setFind] = useState("");
  const [depthRows, setDepthRows] = useState<(TireSku | TireLine)[]>([]);
  const [depthView, setDepthView] = useState<Grain | null>(null);
  const [depthTotals, setDepthTotals] = useState<LineTotals | null>(null);
  const [depthCount, setDepthCount] = useState(0);
  const [depthNext, setDepthNext] = useState<number | null>(null);
  const [depthLoading, setDepthLoading] = useState(false);
  const [depthError, setDepthError] = useState("");
  const [feeAsPct, setFeeAsPct] = useState(false);
  const [keptAsPct, setKeptAsPct] = useState(false);
  const placed = useRef(false);
  const showFees = () => setFeeAsPct((value) => !value);
  const showKept = () => setKeptAsPct((value) => !value);
  const isDepth = grain === "tire" || grain === "line";
  const depthReady = depthView === grain;

  useEffect(() => {
    const timer = window.setTimeout(() => setFind(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!view?.days.length || placed.current) return;
    placed.current = true;
    const last = view.days[view.days.length - 1]?.date;
    const first = view.days[0]?.date;
    if (!last || !first) return;
    const start = clampDay(`${yearKey(last)}-01-01`, first, last);
    setFrom(start);
    setTo(last);
  }, [view]);

  const bounds = useMemo(() => {
    if (!view?.days.length) return { first: from, last: to };
    const dates = view.days.map((row) => row.date).sort();
    return { first: dates[0], last: dates[dates.length - 1] };
  }, [view, from, to]);

  const applyRange = (nextFrom: string, nextTo: string) => {
    const start = clampDay(nextFrom, bounds.first, bounds.last);
    const end = clampDay(nextTo, bounds.first, bounds.last);
    if (start <= end) {
      setFrom(start);
      setTo(end);
    } else {
      setFrom(end);
      setTo(start);
    }
  };

  const weeksInRange = Math.ceil(dayCount(from, to) / 7);
  const unit: "month" | "week" = grain === "week" && weeksInRange <= 52 ? "week" : "month";
  useEffect(() => {
    if (grain === "week" && weeksInRange > 52) setGrain("month");
  }, [grain, weeksInRange]);

  useEffect(() => {
    if (!isDepth) {
      setDepthRows([]);
      setDepthView(null);
      setDepthTotals(null);
      setDepthCount(0);
      setDepthNext(null);
      setDepthError("");
      setDepthLoading(false);
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams({
      from,
      to,
      store,
      view: grain,
      q: find,
      item,
      offset: "0",
      limit: "100",
    });
    setDepthLoading(true);
    setDepthError("");
    fetch(`/api/tire-profit/lines?${params}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not read tires.");
        setDepthRows(body.rows || []);
        setDepthView(grain);
        setDepthTotals(body.totals || null);
        setDepthCount(body.totalRows || 0);
        setDepthNext(body.nextOffset ?? null);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setDepthError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setDepthLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [isDepth, grain, from, to, store, find, item]);

  const periodDays = useMemo(() => {
    if (!view) return [];
    const storeDays = daysForStores(view.days, store === "all" ? "all" : [store]);
    return collapseByDate(storeDays.filter((row) => inRange(row.date, from, to)));
  }, [view, store, from, to]);

  const rows = useMemo(() => bucketRows(periodDays, unit, from, to), [periodDays, unit, from, to]);
  const totals = useMemo(() => sumDays(periodDays), [periodDays]);
  const columns = grain === "line" ? LINE_COLUMNS : grain === "tire" ? TIRE_COLUMNS : PERIOD_COLUMNS;

  const openPeriod = (row: SheetRow) => {
    setFrom(row.from);
    setTo(row.to);
    setItem("");
    setSearch("");
    setGrain("tire");
  };

  const openTire = (sku: TireSku) => {
    setItem(sku.itemId);
    setGrain("line");
  };

  const loadMore = () => {
    if (depthNext == null || depthLoading) return;
    const params = new URLSearchParams({
      from,
      to,
      store,
      view: grain,
      q: find,
      item,
      offset: String(depthNext),
      limit: "100",
    });
    setDepthLoading(true);
    fetch(`/api/tire-profit/lines?${params}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not read tires.");
        setDepthRows((current) => [...current, ...(body.rows || [])]);
        setDepthView(grain);
        setDepthCount(body.totalRows || 0);
        setDepthNext(body.nextOffset ?? null);
      })
      .catch((err) => setDepthError(err instanceof Error ? err.message : String(err)))
      .finally(() => setDepthLoading(false));
  };

  const downloadCsv = () => {
    const moneyLine = (row: LineTotals) => [
      plContribution("in", row.revenue).toFixed(2),
      plContribution("out", row.cogs).toFixed(2),
      plContribution("out", row.shipping).toFixed(2),
      plContribution("out", row.fees).toFixed(2),
      plContribution("in", row.claims).toFixed(2),
      plContribution("in", row.net).toFixed(2),
      keptPct(row.net, row.revenue)?.toFixed(1) ?? "",
    ];
    let lines: string[] = [];
    if (grain === "tire") {
      const header = ["Tire", "Size", "Lines", "Qty", "Revenue", "COGS", "Shipping", "Fees", "Claims", "Net", "Kept %"];
      lines = [
        header.join(","),
        ...(depthRows as TireSku[]).map((row) =>
          [csvCell(row.itemId), csvCell(row.description), row.lines, row.qty, ...moneyLine(row)].join(",")
        ),
      ];
    } else if (grain === "line") {
      const header = ["Date", "Store", "Tire", "Order", "Invoice", "Kind", "Qty", "Revenue", "COGS", "Shipping", "Fees", "Claims", "Net", "Kept %"];
      lines = [
        header.join(","),
        ...(depthRows as TireLine[]).map((row) =>
          [
            row.date,
            csvCell(storeNameOf(row.store)),
            csvCell(row.itemId),
            csvCell(row.orderId),
            csvCell(row.invoiceId),
            row.kind,
            row.qty,
            ...moneyLine(row),
          ].join(",")
        ),
      ];
    } else {
      const header = ["Period", "From", "To", "Sales", "Revenue", "COGS", "Shipping", "Fees", "Other", "Claims", "Net", "Kept %", "Fee %"];
      const line = (row: Totals & { label: string; from: string; to: string }) => {
        const kept = keptPct(row.net, row.revenue);
        const fees = feePct(row.fees, row.revenue);
        return [
          csvCell(row.label),
          row.from,
          row.to,
          row.sales,
          plContribution("in", row.revenue).toFixed(2),
          plContribution("out", row.cogs).toFixed(2),
          plContribution("out", row.shipping).toFixed(2),
          plContribution("out", row.fees).toFixed(2),
          plContribution("out", row.other).toFixed(2),
          plContribution("in", row.claims).toFixed(2),
          plContribution("in", row.net).toFixed(2),
          kept == null ? "" : kept.toFixed(1),
          fees == null ? "" : fees.toFixed(1),
        ].join(",");
      };
      lines = [header.join(","), ...rows.map(line), line({ ...totals, label: "Total", from, to })];
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `marketplace-profit-${grain}-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toolbar = (
    <div className="mp-sheet-chrome">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs font-medium theme-text-tertiary">
          From
          <input
            type="date"
            aria-label="From"
            value={from}
            min={bounds.first}
            max={bounds.last}
            onChange={(event) => applyRange(event.target.value, to)}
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
            onChange={(event) => applyRange(from, event.target.value)}
            className="h-9 rounded-lg border theme-border-secondary bg-transparent px-2 text-xs theme-text-primary sm:h-8"
          />
        </label>
      </div>
      <ChipTrack label="By">
        <Chip
          active={grain === "month"}
          title="One row per month"
          onClick={() => {
            setItem("");
            setGrain("month");
          }}
        >
          Month
        </Chip>
        <Chip
          active={grain === "week"}
          disabled={weeksInRange > 52}
          title={weeksInRange > 52 ? "Pick a range of 52 weeks or less" : "One row per week"}
          onClick={() => {
            setItem("");
            setGrain("week");
          }}
        >
          Week
        </Chip>
        <Chip
          active={grain === "tire"}
          title="One row per tire"
          onClick={() => {
            setItem("");
            setGrain("tire");
          }}
        >
          Tire
        </Chip>
        <Chip
          active={grain === "line"}
          title="Every sale and return line"
          onClick={() => setGrain("line")}
        >
          Line
        </Chip>
      </ChipTrack>
      {isDepth ? (
        <input
          className="mp-sheet-find"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tire, order, invoice"
          aria-label="Find tire, order, or invoice"
        />
      ) : null}
      <ChipTrack label="Store">
        <Chip active={store === "all"} title="Amazon, Walmart, and eBay together" onClick={() => setStore("all")}>
          All
        </Chip>
        {STORE_IDS.map((id) => (
          <Chip key={id} active={store === id} title={`${STORE_LABELS[id]} only`} onClick={() => setStore(id)}>
            {STORE_LABELS[id]}
          </Chip>
        ))}
      </ChipTrack>
      <div className="mp-sheet-end">
        <button
          type="button"
          onClick={downloadCsv}
          disabled={isDepth ? !depthRows.length : !rows.length}
          className="h-8 shrink-0 rounded-full px-3 text-xs font-medium theme-text-secondary transition-colors hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 sm:h-7"
        >
          CSV
        </button>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="mp-sheet">
        {toolbar}
        <div className="mp-sheet-wrap">
          <div className="mp-sheet-skel">
            <div className="mp-sheet-skel-bar" style={{ width: "28%" }} />
            <div className="mp-sheet-skel-bar" />
            <div className="mp-sheet-skel-bar" style={{ width: "82%" }} />
            <div className="mp-sheet-skel-bar" style={{ width: "54%" }} />
            <div className="mp-sheet-skel-bar" style={{ width: "70%" }} />
          </div>
        </div>
      </div>
    );
  }

  if (error || !view) {
    return (
      <div className="mp-sheet">
        {toolbar}
        <div className="mp-sheet-wrap">
          <p className="mp-sheet-status is-bad">{error || "No archive history yet."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mp-sheet">
      {toolbar}
      {item || grain === "line" || grain === "tire" ? (
        <div className="mp-sheet-crumb">
          <button
            type="button"
            onClick={() => {
              setItem("");
              setGrain("month");
            }}
          >
            Months
          </button>
          {grain !== "month" ? <span className="theme-text-tertiary">/</span> : null}
          {grain === "tire" || grain === "line" ? (
            <button
              type="button"
              onClick={() => {
                setItem("");
                setGrain("tire");
              }}
            >
              Tires
            </button>
          ) : null}
          {item ? (
            <>
              <span className="theme-text-tertiary">/</span>
              <strong title={item}>{item}</strong>
            </>
          ) : null}
        </div>
      ) : null}
      <div className="mp-sheet-wrap">
        {isDepth && depthError ? (
          <p className="mp-sheet-status is-bad">{depthError}</p>
        ) : isDepth && (!depthReady || (depthLoading && !depthRows.length)) ? (
          <div className="mp-sheet-skel">
            <p className="mp-sheet-status">{grain === "line" ? "Loading lines…" : "Loading tires…"}</p>
            <div className="mp-sheet-skel-bar" style={{ width: "28%" }} />
            <div className="mp-sheet-skel-bar" />
            <div className="mp-sheet-skel-bar" style={{ width: "82%" }} />
            <div className="mp-sheet-skel-bar" style={{ width: "54%" }} />
          </div>
        ) : isDepth && !depthCount ? (
          <p className="mp-sheet-status">No marketplace sales in this range.</p>
        ) : (
          <div className="mp-sheet-scroll">
            <table className="mp-sheet-table">
              <colgroup>
                {columns.map((column) => (
                  <col key={column.key} className={column.col} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {columns.map((column) =>
                    column.key === "fees" ? (
                      <ToggleHead
                        key={column.key}
                        label={column.label}
                        asPct={feeAsPct}
                        className={column.cell}
                        title={feeAsPct ? "Show fee dollars" : "Show fees as % of revenue"}
                        onToggle={showFees}
                      />
                    ) : column.key === "revenue" ? (
                      <ToggleHead
                        key={column.key}
                        label={column.label}
                        asPct={keptAsPct}
                        className={column.cell}
                        title={keptAsPct ? "Show revenue dollars" : "Show % of revenue kept"}
                        onToggle={showKept}
                      />
                    ) : (
                      <th key={column.key} title={column.title} className={column.cell}>
                        {column.label}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {!isDepth
                  ? rows.map((row) => (
                      <tr key={`${row.from}-${row.to}`} className="is-drill" onClick={() => openPeriod(row)}>
                        <th scope="row" className="mp-period" title={`${row.from} – ${row.to}`}>
                          {row.label}
                        </th>
                        <CountCell value={row.sales} />
                        {PERIOD_MONEY.map((column) => {
                          if (column.key === "fees") {
                            return (
                              <ToggleMoneyCell
                                key="fees"
                                stored={row.fees}
                                side="out"
                                asPct={feeAsPct}
                                pct={feePct(row.fees, row.revenue)}
                                title={feeAsPct ? "Show fee dollars" : "Show fees as % of revenue"}
                                onToggle={showFees}
                              />
                            );
                          }
                          if (column.key === "revenue") {
                            return (
                              <ToggleMoneyCell
                                key="revenue"
                                stored={row.revenue}
                                side="in"
                                asPct={keptAsPct}
                                pct={keptPct(row.net, row.revenue)}
                                signedPct
                                title={keptAsPct ? "Show revenue dollars" : "Show % of revenue kept"}
                                onToggle={showKept}
                              />
                            );
                          }
                          return (
                            <MoneyCell
                              key={column.key}
                              stored={row[column.key]}
                              side={column.side}
                            />
                          );
                        })}
                      </tr>
                    ))
                  : grain === "tire"
                    ? (depthRows as TireSku[]).map((row) => (
                        <tr key={row.itemId} className="is-drill" onClick={() => openTire(row)}>
                          <th scope="row" className="mp-period" title={row.itemId}>
                            {row.itemId}
                          </th>
                          <TextCell value={row.description} />
                          <CountCell value={row.lines} />
                          <CountCell value={row.qty} />
                          <DepthMoney
                            row={row}
                            feeAsPct={feeAsPct}
                            keptAsPct={keptAsPct}
                            onToggleFees={showFees}
                            onToggleKept={showKept}
                          />
                        </tr>
                      ))
                    : (depthRows as TireLine[]).filter(isLineRow).map((row, index) => (
                        <tr key={`${row.date}-${row.orderId}-${row.invoiceId}-${row.itemId}-${index}`}>
                          <th scope="row" className="mp-period" title={row.date}>
                            {periodLabel(row.date, row.date, "week")}
                          </th>
                          <TextCell value={storeNameOf(row.store)} />
                          <TextCell value={row.itemId} title={row.description} />
                          <TextCell value={row.orderId} />
                          <TextCell value={row.invoiceId} />
                          <TextCell value={row.kind === "return" ? "Return" : "Sale"} />
                          <CountCell value={row.qty} />
                          <DepthMoney
                            row={row}
                            feeAsPct={feeAsPct}
                            keptAsPct={keptAsPct}
                            onToggleFees={showFees}
                            onToggleKept={showKept}
                          />
                        </tr>
                      ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="mp-period">
                    Total
                  </th>
                  {!isDepth ? (
                    <>
                      <CountCell value={totals.sales} />
                      {PERIOD_MONEY.map((column) => {
                        if (column.key === "fees") {
                          return (
                            <ToggleMoneyCell
                              key="fees"
                              stored={totals.fees}
                              side="out"
                              asPct={feeAsPct}
                              pct={feePct(totals.fees, totals.revenue)}
                              title={feeAsPct ? "Show fee dollars" : "Show fees as % of revenue"}
                              onToggle={showFees}
                            />
                          );
                        }
                        if (column.key === "revenue") {
                          return (
                            <ToggleMoneyCell
                              key="revenue"
                              stored={totals.revenue}
                              side="in"
                              asPct={keptAsPct}
                              pct={keptPct(totals.net, totals.revenue)}
                              signedPct
                              title={keptAsPct ? "Show revenue dollars" : "Show % of revenue kept"}
                              onToggle={showKept}
                            />
                          );
                        }
                        return (
                          <MoneyCell
                            key={column.key}
                            stored={totals[column.key]}
                            side={column.side}
                            extra={column.key === "net" ? "mp-net" : ""}
                          />
                        );
                      })}
                    </>
                  ) : depthTotals ? (
                    <>
                      {grain === "line" ? (
                        <>
                          <td className="mp-clip" />
                          <td className="mp-clip" />
                          <td className="mp-clip" />
                          <td className="mp-clip" />
                          <td className="mp-clip" />
                          <CountCell value={depthTotals.qty} />
                        </>
                      ) : (
                        <>
                          <td className="mp-clip" />
                          <CountCell value={depthTotals.sales} />
                          <CountCell value={depthTotals.qty} />
                        </>
                      )}
                      <DepthMoney
                        row={depthTotals}
                        feeAsPct={feeAsPct}
                        keptAsPct={keptAsPct}
                        onToggleFees={showFees}
                        onToggleKept={showKept}
                      />
                    </>
                  ) : null}
                </tr>
              </tfoot>
            </table>
            {isDepth && depthNext != null ? (
              <div className="mp-sheet-more">
                <button type="button" onClick={loadMore} disabled={depthLoading}>
                  {depthLoading ? "Loading…" : `Load more · ${depthRows.length.toLocaleString("en-US")} of ${depthCount.toLocaleString("en-US")}`}
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
