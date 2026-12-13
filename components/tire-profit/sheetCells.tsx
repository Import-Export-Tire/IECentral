"use client";

import { formatMoney, plContribution, signedMoneyClass } from "@/lib/tire-profit/Foundation/money";
import type { LineTotals } from "@/lib/tire-profit/Models/lines";
import { feePct, formatRate, keptPct, TIRE_MONEY, type MoneySide } from "./sheetColumns";

function moneyClass(amount: number, extra = "") {
  const tone = amount === 0 ? "mp-is-zero" : amount < 0 ? signedMoneyClass(amount) : "";
  return `mp-num ${tone} ${extra}`.trim();
}

export function MoneyCell({ stored, side, extra = "" }: { stored: number; side: MoneySide; extra?: string }) {
  const amount = plContribution(side, stored);
  return <td className={moneyClass(amount, extra)}>{formatMoney(amount)}</td>;
}

export function CountCell({ value }: { value: number }) {
  return (
    <td className={`mp-num ${value === 0 ? "mp-is-zero" : ""}`.trim()}>
      {value.toLocaleString("en-US")}
    </td>
  );
}

export function TextCell({ value, title }: { value: string; title?: string }) {
  return (
    <td className="mp-clip" title={title || value}>
      {value || "—"}
    </td>
  );
}

export function ToggleHead({
  label,
  asPct,
  title,
  className,
  onToggle,
}: {
  label: string;
  asPct: boolean;
  title: string;
  className: string;
  onToggle: () => void;
}) {
  return (
    <th className={`${className} mp-toggle-cell`} title={title}>
      <button
        type="button"
        className="mp-toggle"
        aria-pressed={asPct}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
      >
        {label}
        {asPct ? " %" : ""}
      </button>
    </th>
  );
}

export function ToggleMoneyCell({
  stored,
  side,
  asPct,
  pct,
  extra = "",
  signedPct,
  title,
  onToggle,
}: {
  stored: number;
  side: MoneySide;
  asPct: boolean;
  pct: number | null;
  extra?: string;
  signedPct?: boolean;
  title: string;
  onToggle: () => void;
}) {
  const amount = plContribution(side, stored);
  const empty = asPct && pct == null;
  const tone = asPct
    ? empty
      ? "mp-is-empty"
      : signedPct && pct != null && pct < 0
        ? signedMoneyClass(pct)
        : ""
    : amount === 0
      ? "mp-is-zero"
      : amount < 0
        ? signedMoneyClass(amount)
        : "";
  return (
    <td className={`mp-num ${tone} ${extra} mp-toggle-cell`.trim()} title={title}>
      <button
        type="button"
        className="mp-toggle"
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
      >
        {asPct ? formatRate(pct) : formatMoney(amount)}
      </button>
    </td>
  );
}

export function DepthMoney({
  row,
  feeAsPct,
  keptAsPct,
  onToggleFees,
  onToggleKept,
}: {
  row: Pick<LineTotals, "revenue" | "cogs" | "shipping" | "fees" | "claims" | "net">;
  feeAsPct: boolean;
  keptAsPct: boolean;
  onToggleFees: () => void;
  onToggleKept: () => void;
}) {
  return (
    <>
      {TIRE_MONEY.map((column) => {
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
              onToggle={onToggleKept}
            />
          );
        }
        if (column.key === "fees") {
          return (
            <ToggleMoneyCell
              key="fees"
              stored={row.fees}
              side="out"
              asPct={feeAsPct}
              pct={feePct(row.fees, row.revenue)}
              title={feeAsPct ? "Show fee dollars" : "Show fees as % of revenue"}
              onToggle={onToggleFees}
            />
          );
        }
        return (
          <MoneyCell
            key={column.key}
            stored={row[column.key]}
            side={column.side}
            extra={column.key === "net" ? "mp-net mp-is-strong" : ""}
          />
        );
      })}
    </>
  );
}
