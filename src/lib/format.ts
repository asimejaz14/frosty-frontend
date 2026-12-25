import { DEFAULT_CLOCK } from "./business-day";

const num = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-PK", { notation: "compact", maximumFractionDigits: 1 });

/** 4500 -> "4,500" */
export const formatNumber = (n: number) => num.format(Math.round(n));

/** 4500 -> "Rs 4,500" */
export const formatPKR = (n: number) => `Rs ${num.format(Math.round(n))}`;

/** 128400 -> "128.4K" */
export const formatCompact = (n: number) => compact.format(n);

const timeFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: DEFAULT_CLOCK.tz,
  hour: "numeric",
  minute: "2-digit",
});
// Dates "20 Dec", times "6:23 PM": the same time style everywhere.
const dayMonthFmt = new Intl.DateTimeFormat("en-GB", { timeZone: DEFAULT_CLOCK.tz, day: "numeric", month: "short" });
const dayMonthYearFmt = new Intl.DateTimeFormat("en-GB", { timeZone: DEFAULT_CLOCK.tz, day: "numeric", month: "short", year: "numeric" });
const timeSecondsFmt = new Intl.DateTimeFormat("en-US", { timeZone: DEFAULT_CLOCK.tz, hour: "numeric", minute: "2-digit", second: "2-digit" });

export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
export const formatDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${dayMonthFmt.format(d)}, ${timeFmt.format(d)}`;
};
export const formatFullDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${dayMonthYearFmt.format(d)}, ${timeSecondsFmt.format(d)}`;
};

/** Calendar-style formatting of a business date key (YYYY-MM-DD). */
function keyToDate(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}
const bdLong = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const bdShort = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const bdTiny = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
const bdWeekday = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" });

export const formatBusinessDate = (key: string) => bdLong.format(keyToDate(key));
export const formatBusinessDateShort = (key: string) => bdShort.format(keyToDate(key));
export const formatBusinessDateTiny = (key: string) => bdTiny.format(keyToDate(key));
export const formatWeekday = (key: string) => bdWeekday.format(keyToDate(key));

export function formatRange(from: string, to: string) {
  if (from === to) return formatBusinessDateShort(from);
  return `${formatBusinessDateTiny(from)} to ${formatBusinessDateTiny(to)}`;
}

/** "12 min", "1 h 05 min" */
export function formatElapsed(fromIso: string, now = Date.now()) {
  const mins = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  return `${h} h ${String(mins % 60).padStart(2, "0")} min`;
}

export function formatHourLabel(hour: number) {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}${hour < 12 ? "a" : "p"}`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/**
 * How a table is shown and printed. Orders store the area with the number
 * ("Inside 5"), which reads well alone; a plain number becomes "Table 5".
 */
export const tableLabel = (table: string) => (/^\d\S*$/.test(table) ? `Table ${table}` : table);

/** The two parts of a table for a small tile: ["Inside", "5"], or ["Table", "5"] for a plain number. */
export function tableParts(table: string): [string, string] {
  const m = /^(.*\S)\s+(\S+)$/.exec(table);
  return m ? [m[1]!, m[2]!] : ["Table", table];
}

type Named = { customerName?: string | null; tableNumber?: string | null };

/** Customer and table together: "Hira Malik, Inside 7", "Inside 7" or "Hira Malik". */
export function orderLabel(o: Named) {
  if (o.customerName && o.tableNumber) return `${o.customerName}, ${tableLabel(o.tableNumber)}`;
  return orderName(o);
}

/** What staff call an order: its customer, else its table ("Inside 7"), else "Walk-in". */
export function orderName(o: Named) {
  return o.customerName || (o.tableNumber ? tableLabel(o.tableNumber) : "Walk-in");
}

export function pluralize(n: number, one: string, many = `${one}s`) {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}

/** 4 -> "4:00 AM" */
export function clockLabel(hour: number, minute = 0) {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

/** "4:00 AM to 3:59 AM the next morning" for the configured start hour. */
export function businessDayWindow(startHour: number) {
  const endHour = (startHour + 23) % 24;
  return `${clockLabel(startHour)} to ${clockLabel(endHour, 59)} the next morning`;
}

/** "Premium shisha (Mint + Paan)" for shisha lines, the item name otherwise. */
export function lineLabel(i: { kind: "menu" | "shisha"; name: string; shishaTier?: string | null }) {
  if (i.kind !== "shisha") return i.name;
  const tier = i.shishaTier === "premium" ? "Premium" : "Normal";
  return `${tier} shisha (${i.name})`;
}
