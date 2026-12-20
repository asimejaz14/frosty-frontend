"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatBusinessDateShort, formatCompact, formatHourLabel, formatNumber, formatPKR, formatWeekday, pluralize } from "@/lib/format";
import { ease } from "@/lib/motion";
import type { DaySeriesPoint, HourBucket, RankedEntry } from "@/lib/types";

/**
 * Hourly revenue across the business day (04:00 to 04:00).
 * Past hours are hatched, the live hour is ember, future hours are empty.
 */
export function HourlyBars({ data, currentSlot }: { data: HourBucket[]; currentSlot?: number }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.revenue));
  const peak = data.reduce((p, d) => (d.revenue > p.revenue ? d : p), data[0]!);
  const shown = hover !== null ? data[hover]! : null;

  return (
    <div className="relative">
      <div className="flex h-[190px] items-end gap-[3px] sm:gap-1.5" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => {
          const future = currentSlot !== undefined && d.slot > currentSlot;
          const live = d.slot === currentSlot;
          const h = d.revenue ? Math.max(4, (d.revenue / max) * 100) : 0;
          return (
            <button
              type="button"
              key={d.slot}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${formatHourLabel(d.hour)}: ${hourSummary(d)}`}
              className="group relative flex h-full flex-1 cursor-default items-end justify-center"
            >
              <span
                aria-hidden
                className={cn(
                  "absolute inset-x-0 bottom-0 top-0 rounded-[6px] transition-colors duration-150",
                  hover === i ? "bg-surface-3/70" : "",
                )}
              />
              {future || !d.revenue ? (
                <span className={cn("relative h-1 w-full rounded-full", live ? "bg-accent" : "bg-surface-3")} />
              ) : (
                <motion.span
                  initial={reduce ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.6, delay: reduce ? 0 : i * 0.018, ease: ease.out }}
                  style={{ height: `${h}%`, transformOrigin: "bottom" }}
                  className={cn(
                    "relative w-full rounded-[6px] border",
                    live
                      ? "border-accent bg-accent"
                      : d === peak && d.revenue > 0
                        ? "border-ink/80 bg-ink"
                        : "hatch border-line-strong bg-surface-2",
                  )}
                />
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex gap-[3px] sm:gap-1.5" aria-hidden>
        {data.map((d) => (
          <span key={d.slot} className="tabular flex-1 text-center text-[10px] text-ink-3">
            {d.slot % 3 === 0 ? formatHourLabel(d.hour) : ""}
          </span>
        ))}
      </div>
      <AnimatePresence>
        {shown && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute -top-2 rounded-xl bg-inverse px-3 py-2 text-inverse-ink shadow-lg"
            style={{ left: `clamp(0px, calc(${((hover! + 0.5) / data.length) * 100}% - 70px), calc(100% - 140px))` }}
          >
            <p className="text-[11px] text-inverse-ink-2">
              {formatHourLabel(shown.hour)} to {formatHourLabel((shown.hour + 1) % 24)}
            </p>
            <p className="tabular text-sm font-semibold">{formatPKR(shown.revenue)} collected</p>
            <p className="text-[11px] text-inverse-ink-2">{shown.paidOrders ? `from ${pluralize(shown.paidOrders, "paid order")}` : "No orders paid"}</p>
            <p className="text-[11px] text-inverse-ink-2">{shown.orders ? `${pluralize(shown.orders, "order")} started` : "No orders started"}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** "Rs 5,690 collected from 2 paid orders, 3 orders started" for screen readers. */
function hourSummary(d: HourBucket) {
  return `${formatPKR(d.revenue)} collected from ${pluralize(d.paidOrders, "paid order")}, ${pluralize(d.orders, "order")} started`;
}

/** Two-part ring for cash vs online collections. */
export function SplitRing({
  a,
  b,
  size = 148,
  stroke = 16,
  label,
}: {
  a: number;
  b: number;
  size?: number;
  stroke?: number;
  label?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const total = a + b;
  const r = (size - stroke) / 2;
  const pa = total ? a / total : 0;
  const gap = total && a && b ? 0.012 : 0;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        {total > 0 && (
          <>
            <motion.circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={stroke}
              strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: Math.max(0, pa - gap) }}
              transition={{ duration: 0.9, ease: ease.out }}
            />
            <motion.circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={stroke}
              strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0, rotate: pa * 360 }}
              animate={{ pathLength: Math.max(0, 1 - pa - gap), rotate: pa * 360 }}
              style={{ originX: "50%", originY: "50%" }}
              transition={{ duration: 0.9, delay: 0.15, ease: ease.out }}
            />
          </>
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{label}</div>
    </div>
  );
}

/** Ranked list with proportional bars; top entry gets the ink fill. */
export function RankBars({
  data,
  valueKey = "quantity",
  emptyLabel = "Nothing sold yet",
  limit,
  unit,
}: {
  data: RankedEntry[];
  valueKey?: "quantity" | "sales";
  emptyLabel?: string;
  limit?: number;
  unit?: string;
}) {
  const reduce = useReducedMotion();
  const rows = limit ? data.slice(0, limit) : data;
  const max = Math.max(1, ...rows.map((r) => r[valueKey]));
  if (!rows.length) return <p className="py-8 text-center text-sm text-ink-3">{emptyLabel}</p>;
  return (
    <ol className="flex flex-col gap-2.5">
      {rows.map((r, i) => (
        <motion.li
          key={r.key}
          layout
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, delay: reduce ? 0 : Math.min(i, 14) * 0.03, ease: ease.out }}
          className="grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-x-3"
        >
          <span className="tabular text-xs font-medium text-ink-3">{i + 1}</span>
          <div className="min-w-0">
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="truncate text-sm font-medium" title={r.label}>{r.label}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full">
              <motion.div
                initial={reduce ? false : { scaleX: 0 }}
                animate={{ scaleX: r[valueKey] / max }}
                transition={{ duration: 0.7, delay: reduce ? 0 : 0.1 + i * 0.04, ease: ease.out }}
                style={{ transformOrigin: "left" }}
                className={cn("h-full rounded-full", i === 0 ? "bg-ink" : "hatch border border-line-strong bg-surface-2")}
              />
            </div>
          </div>
          <span className="tabular min-w-12 text-right text-sm font-semibold">
            {valueKey === "sales" ? formatCompact(r.sales) : formatNumber(r.quantity)}
            {unit && <span className="ml-0.5 text-xs font-normal text-ink-3">{unit}</span>}
          </span>
        </motion.li>
      ))}
    </ol>
  );
}

/** Revenue per business day, cash (ink) stacked under online (ember). */
export function DailyBars({ data }: { data: DaySeriesPoint[] }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.revenue));
  const dense = data.length > 16;
  const shown = hover !== null ? data[hover] : null;
  return (
    <div className="relative">
      <div className={cn("flex h-[220px] items-end", dense ? "gap-[2px]" : "gap-2")} onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <button
            key={d.date}
            type="button"
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            aria-label={`${formatBusinessDateShort(d.date)}: ${formatPKR(d.revenue)}`}
            className="relative flex h-full flex-1 cursor-default flex-col justify-end"
          >
            <span aria-hidden className={cn("absolute inset-0 rounded-md transition-colors", hover === i && "bg-surface-3/70")} />
            <motion.span
              initial={reduce ? false : { scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.6, delay: reduce ? 0 : Math.min(i * 0.015, 0.4), ease: ease.out }}
              style={{ height: `${(d.revenue / max) * 100}%`, transformOrigin: "bottom" }}
              className="relative flex w-full flex-col overflow-hidden rounded-[5px]"
            >
              <span className="w-full bg-accent" style={{ flex: d.online || 0 }} />
              <span className="w-full bg-ink" style={{ flex: d.cash || 0 }} />
            </motion.span>
          </button>
        ))}
      </div>
      <div className={cn("mt-2 flex", dense ? "gap-[2px]" : "gap-2")} aria-hidden>
        {data.map((d, i) => (
          <span key={d.date} className="tabular flex-1 truncate text-center text-[10px] text-ink-3">
            {dense ? (i % Math.ceil(data.length / 8) === 0 ? d.date.slice(8) : "") : data.length <= 7 ? formatWeekday(d.date) : d.date.slice(8)}
          </span>
        ))}
      </div>
      <AnimatePresence>
        {shown && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute -top-3 rounded-xl bg-inverse px-3 py-2 text-inverse-ink shadow-lg"
            style={{ left: `clamp(0px, calc(${((hover! + 0.5) / data.length) * 100}% - 80px), calc(100% - 160px))` }}
          >
            <p className="text-[11px] text-inverse-ink-2">{formatBusinessDateShort(shown.date)}</p>
            <p className="tabular text-sm font-semibold">{formatPKR(shown.revenue)}</p>
            <p className="tabular text-[11px] text-inverse-ink-2">
              Cash {formatCompact(shown.cash)}, online {formatCompact(shown.online)}, {shown.orders} orders
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
