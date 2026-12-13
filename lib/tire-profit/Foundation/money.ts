/** Dollars, compact order ids, and how stored P&L hits net. */
export function money(value: number | string | null | undefined): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return Math.round(value * 100) / 100;
  }
  let text = String(value).trim();
  if (!text || text === "-" || /^-\s*$/.test(text)) return 0;
  const negative = /^\(.*\)$/.test(text);
  if (negative) text = text.slice(1, -1);
  const number = Number(text.replace(/[$,\s]/g, ""));
  if (!Number.isFinite(number)) return null;
  const signed = negative ? -number : number;
  return Math.round(signed * 100) / 100;
}

export function unsigned(value: number | null): number {
  if (value == null) return 0;
  return Math.abs(value);
}

export function compactId(value: string | null | undefined): string {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]/g, "");
}

export function formatMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const n = value === 0 ? 0 : value;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

/** How a stored P&L bucket hits net: inflows keep sign, outflows (positive costs) flip. */
export function plContribution(side: "in" | "out", stored: number): number {
  const n = money(stored) ?? 0;
  const signed = side === "out" ? -n : n;
  return signed === 0 ? 0 : signed;
}

export function signedMoneyClass(value: number): string {
  if (value > 0) return "text-emerald-500";
  if (value < 0) return "text-red-500";
  return "theme-text-primary";
}

export function formatPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(2)}%`;
}
