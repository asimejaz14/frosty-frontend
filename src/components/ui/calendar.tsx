"use client";

import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { ease } from "@/lib/motion";

/*
 * Dates are business dates as "YYYY-MM-DD" strings, compared as strings.
 * All math is done in UTC so the browser's timezone never shifts a day.
 */
const toUtc = (d: string) => {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, day);
};
const fromUtc = (t: number) => new Date(t).toISOString().slice(0, 10);
const shift = (d: string, days: number) => fromUtc(toUtc(d) + days * 86_400_000);
const monthOf = (d: string) => d.slice(0, 7); // "YYYY-MM"
const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return t.toISOString().slice(0, 7);
};
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The 6 × 7 grid for a month, Monday first; days outside the month are null. */
function gridOf(month: string): (string | null)[] {
  const first = `${month}-01`;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const days: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = first; monthOf(d) === month; d = shift(d, 1)) days.push(d);
  // Always six weeks, so the popover keeps its height from month to month.
  while (days.length < 42) days.push(null);
  return days;
}

/**
 * Month calendar in the app's style. Pick one day, or a range: with
 * `rangeMode`, after the first tap the range follows the pointer until the
 * second tap. Arrow keys move between days, Page Up/Down between months.
 */
export function Calendar({
  from,
  to,
  max,
  onPick,
  rangeMode,
  today,
  className,
}: {
  from: string | null;
  to: string | null;
  /** Latest day that can be picked. */
  max?: string;
  onPick: (day: string) => void;
  rangeMode?: boolean;
  /** Marked with a dot. */
  today?: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [start] = useState(() => to ?? from ?? max ?? today ?? fromUtc(Date.now()));
  const [month, setMonth] = useState(() => monthOf(start));
  const [dir, setDir] = useState(0);
  const [focus, setFocus] = useState(start);
  const [hover, setHover] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const go = (n: number) => {
    setDir(n);
    setMonth((m) => addMonths(m, n));
  };
  const canNext = !max || addMonths(month, 1) <= monthOf(max);

  // While choosing the end of a range, preview it up to the hovered day.
  const choosingEnd = rangeMode && from && !to;
  const lo = choosingEnd && hover ? (hover < from ? hover : from) : from;
  const hi = choosingEnd && hover ? (hover < from ? from : hover) : (to ?? from);

  function moveFocus(d: string) {
    if (max && d > max) d = max;
    setFocus(d);
    if (monthOf(d) !== month) {
      setDir(d > month ? 1 : -1);
      setMonth(monthOf(d));
    }
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${d}"]`)?.focus());
  }

  function onKey(e: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in steps) {
      e.preventDefault();
      moveFocus(shift(focus, steps[e.key]!));
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const nm = addMonths(monthOf(focus), e.key === "PageUp" ? -1 : 1);
      const last = shift(`${addMonths(nm, 1)}-01`, -1);
      const target = `${nm}-${focus.slice(8)}`;
      moveFocus(target > last ? last : target);
    }
  }

  const days = gridOf(month);
  const focusable = monthOf(focus) === month ? focus : days.find((d) => d && (!max || d <= max)) ?? null;

  return (
    <div className={cn("select-none", className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Previous month"
          className="press flex size-8 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <CaretLeft weight="bold" className="size-3.5" />
        </button>
        <div className="relative h-5 flex-1 overflow-hidden text-center">
          <AnimatePresence initial={false} custom={dir} mode="popLayout">
            <motion.span
              key={month}
              custom={dir}
              initial={{ opacity: 0, y: reduce ? 0 : dir * 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduce ? 0 : dir * -10 }}
              transition={{ duration: 0.2, ease: ease.out }}
              aria-live="polite"
              className="absolute inset-0 text-sm font-semibold"
            >
              {monthLabel(month)}
            </motion.span>
          </AnimatePresence>
        </div>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={!canNext}
          aria-label="Next month"
          className="press flex size-8 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink disabled:pointer-events-none disabled:opacity-30"
        >
          <CaretRight weight="bold" className="size-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-[11px] font-medium text-ink-3" aria-hidden>
        {WEEKDAYS.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>

      <div className="relative overflow-hidden" onMouseLeave={() => setHover(null)}>
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div
            key={month}
            ref={gridRef}
            role="grid"
            aria-label={monthLabel(month)}
            custom={dir}
            initial={{ opacity: 0, x: reduce ? 0 : dir * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: reduce ? 0 : dir * -28 }}
            transition={{ duration: 0.22, ease: ease.out }}
            onKeyDown={onKey}
            className="grid grid-cols-7 gap-y-0.5"
          >
            {days.map((d, i) => {
              if (!d) return <span key={`x${i}`} className="h-9" />;
              const disabled = !!max && d > max;
              const isEdge = d === lo || d === hi;
              const inRange = !!lo && !!hi && d > lo && d < hi;
              const col = i % 7;
              return (
                <div
                  key={d}
                  className={cn(
                    "relative flex h-9 items-center justify-center",
                    // Range band behind the days, rounded at the week edges.
                    (inRange || (isEdge && lo !== hi)) && "bg-accent-soft",
                    d === lo && lo !== hi && "rounded-l-full",
                    d === hi && lo !== hi && "rounded-r-full",
                    inRange && col === 0 && "rounded-l-full",
                    inRange && col === 6 && "rounded-r-full",
                  )}
                >
                  <button
                    type="button"
                    data-day={d}
                    disabled={disabled}
                    tabIndex={d === focusable ? 0 : -1}
                    aria-label={dayLabel(d)}
                    aria-pressed={isEdge}
                    aria-current={d === today ? "date" : undefined}
                    onClick={() => {
                      setFocus(d);
                      onPick(d);
                    }}
                    onMouseEnter={() => setHover(d)}
                    onFocus={() => setFocus(d)}
                    className={cn(
                      "press tabular relative flex size-9 items-center justify-center rounded-full text-[13px] transition-colors duration-150",
                      isEdge
                        ? "bg-ink font-semibold text-bg"
                        : inRange
                          ? "text-accent-text hover:bg-accent/15"
                          : "text-ink hover:bg-surface-3",
                      disabled && "pointer-events-none text-ink-3/50",
                    )}
                  >
                    {Number(d.slice(8))}
                    {d === today && (
                      <span aria-hidden className={cn("absolute bottom-1 size-1 rounded-full", isEdge ? "bg-bg" : "bg-accent")} />
                    )}
                  </button>
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
