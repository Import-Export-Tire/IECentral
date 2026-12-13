/** Calendar days used by the P&L window. No marketplace rules. */
const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function iso(year: number, month: number, day: number): string | null {
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (year < 100) year += year >= 70 ? 1900 : 2000;
  if (year < 1990 || year > 2100) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Calendar day as YYYY-MM-DD, or null if the value is not a date. */
export function parseDay(value: string | null | undefined, dayFirst = false): string | null {
  const text = String(value || "").trim();
  if (!text || text === "-" || text === "0") return null;

  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return iso(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));

  const ymd = text.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (ymd) return iso(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));

  const named = text.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{2,4})/);
  if (named) {
    const month = MONTHS[named[1].toLowerCase()];
    if (month) return iso(Number(named[3]), month, Number(named[2]));
  }

  const slash = text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    const year = Number(slash[3]);
    if (dayFirst || a > 12) return iso(year, b, a);
    return iso(year, a, b);
  }

  return null;
}

export function minDay(values: Array<string | null | undefined>): string | null {
  const days = values.filter((value): value is string => Boolean(value));
  if (!days.length) return null;
  days.sort();
  return days[0];
}

export function maxDay(values: Array<string | null | undefined>): string | null {
  const days = values.filter((value): value is string => Boolean(value));
  if (!days.length) return null;
  days.sort();
  return days[days.length - 1];
}

export function inRange(date: string, from: string, to: string): boolean {
  return date >= from && date <= to;
}

export function monthKey(date: string): string {
  return date.slice(0, 7);
}

export function monthsInRange(from: string, to: string): string[] {
  if (!from || !to || from > to) return [];
  const months: string[] = [];
  let cursor = startOfMonth(from);
  const last = startOfMonth(to);
  while (cursor <= last) {
    months.push(monthKey(cursor));
    cursor = addMonths(cursor, 1);
  }
  return months;
}

export function yearKey(date: string): string {
  return date.slice(0, 4);
}

export function addDays(date: string, count: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + count));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function endOfMonth(date: string): string {
  const [year, month] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month, 0));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function startOfYear(date: string): string {
  return `${date.slice(0, 4)}-01-01`;
}

export function endOfYear(date: string): string {
  return `${date.slice(0, 4)}-12-31`;
}

export function addMonths(date: string, count: number): string {
  const [year, month] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1 + count, 1));
  const day = date.slice(8);
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  const clamped = Math.min(Number(day), last);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(clamped)}`;
}

export function addYears(date: string, count: number): string {
  return addMonths(date, count * 12);
}

export function dayCount(from: string, to: string): number {
  if (!from || !to || from > to) return 0;
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

export function eachDay(from: string, to: string): string[] {
  if (!from || !to || from > to) return [];
  const days: string[] = [];
  let cursor = from;
  while (cursor <= to) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

export function clampDay(date: string, from: string, to: string): string {
  if (!date) return from;
  if (date < from) return from;
  if (date > to) return to;
  return date;
}
