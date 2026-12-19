/**
 * Business-day logic (PRD section 9).
 *
 * A business day starts at `startHour` (04:00) in the business timezone
 * (Asia/Karachi). Anything before the cutoff belongs to the previous date.
 * Timestamps are stored in UTC ISO strings; every calendar decision is
 * made through Intl with the configured timezone, never the browser's.
 */

export interface BusinessClock {
  tz: string;
  startHour: number;
}

export const DEFAULT_CLOCK: BusinessClock = { tz: "Asia/Karachi", startHour: 4 };

/** The clock the UI is currently using; kept in sync with Settings. */
let activeClock: BusinessClock = { ...DEFAULT_CLOCK };
export const getClock = () => activeClock;
export const setClock = (clock: BusinessClock) => {
  activeClock = { ...clock };
};

/** Current business date according to the active clock. */
export const todayBusinessDate = () => businessDateOf(new Date(), activeClock);

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const partsCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(tz: string) {
  let f = partsCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsCache.set(tz, f);
  }
  return f;
}

export function zonedParts(date: Date, tz: string) {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(tz).formatToParts(date)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour === 24 ? 0 : out.hour,
    minute: out.minute,
    second: out.second,
  };
}

/** Milliseconds the zone is ahead of UTC at the given instant. */
export function tzOffsetMs(date: Date, tz: string) {
  const p = zonedParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function toDateKey(y: number, m: number, d: number) {
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Business date (YYYY-MM-DD) for an instant. */
export function businessDateOf(input: Date | string, clock: BusinessClock = getClock()) {
  const t = typeof input === "string" ? new Date(input) : input;
  const shifted = new Date(t.getTime() - clock.startHour * HOUR);
  const p = zonedParts(shifted, clock.tz);
  return toDateKey(p.year, p.month, p.day);
}

/** Convert a wall-clock time in the business timezone to a UTC instant. */
export function zonedTimeToUtc(dateKey: string, hour: number, minute = 0, tz = DEFAULT_CLOCK.tz) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, hour, minute);
  const offset = tzOffsetMs(new Date(guess), tz);
  const first = guess - offset;
  // Re-check once in case the offset differs at the corrected instant (DST zones).
  const offset2 = tzOffsetMs(new Date(first), tz);
  return new Date(guess - offset2);
}

/** Start (inclusive) and end (exclusive) instants of a business date. */
export function businessDayBounds(dateKey: string, clock: BusinessClock = getClock()) {
  const start = zonedTimeToUtc(dateKey, clock.startHour, 0, clock.tz);
  const end = zonedTimeToUtc(addDays(dateKey, 1), clock.startHour, 0, clock.tz);
  return { start, end };
}

export function addDays(dateKey: string, n: number) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + n * DAY);
  return toDateKey(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

export function diffDays(a: string, b: string) {
  const pa = a.split("-").map(Number);
  const pb = b.split("-").map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / DAY);
}

export function eachDay(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** 0 = Monday ... 6 = Sunday */
export function weekdayIndex(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** Hour slot (0..23) relative to business-day start, for hourly charts. */
export function businessSlotOf(iso: string, clock: BusinessClock = getClock()) {
  const p = zonedParts(new Date(iso), clock.tz);
  return (p.hour - clock.startHour + 24) % 24;
}

export type RangePreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "custom";

export const RANGE_PRESETS: { id: Exclude<RangePreset, "custom">; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "this_week", label: "This week" },
  { id: "last_week", label: "Last week" },
  { id: "this_month", label: "This month" },
  { id: "last_month", label: "Last month" },
];

export function presetRange(preset: Exclude<RangePreset, "custom">, today: string) {
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case "this_week":
      return { from: addDays(today, -weekdayIndex(today)), to: today };
    case "last_week": {
      const monday = addDays(today, -weekdayIndex(today) - 7);
      return { from: monday, to: addDays(monday, 6) };
    }
    case "this_month":
      return { from: today.slice(0, 8) + "01", to: today };
    case "last_month": {
      const firstThis = today.slice(0, 8) + "01";
      const lastPrev = addDays(firstThis, -1);
      return { from: lastPrev.slice(0, 8) + "01", to: lastPrev };
    }
  }
}

/** Previous range of the same length, used for comparisons. */
export function previousRange(range: { from: string; to: string }) {
  const len = diffDays(range.from, range.to) + 1;
  return { from: addDays(range.from, -len), to: addDays(range.from, -1) };
}
