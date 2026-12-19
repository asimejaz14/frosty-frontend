"use client";

import { CalendarBlank, CaretDown, CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { addDays, getClock, presetRange, RANGE_PRESETS, todayBusinessDate, type RangePreset } from "@/lib/business-day";
import { cn } from "@/lib/cn";
import { businessDayWindow, formatBusinessDateShort, formatRange } from "@/lib/format";
import type { DateRange } from "@/lib/types";
import { Button, IconButton } from "./button";
import { inputClass } from "./form";
import { Popover } from "./overlay";
import { useMounted, useOnChange } from "@/lib/hooks";

/** Re-render on an interval, for elapsed timers and the live hour. */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Current business date; re-evaluates as the 04:00 boundary passes. */
export function useToday() {
  const now = useNow(60_000);
  const mounted = useMounted();
  // `now` ticks every minute so the date rolls over at the cutoff.
  return mounted && now ? todayBusinessDate() : null;
}

/** Previous / next business day stepper. */
export function DayStepper({ value, onChange, max }: { value: string; onChange: (d: string) => void; max: string }) {
  const isMax = value >= max;
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1">
      <IconButton label="Previous business day" size="sm" onClick={() => onChange(addDays(value, -1))}>
        <CaretLeft weight="bold" />
      </IconButton>
      <label className="relative flex h-8 min-w-[132px] cursor-pointer items-center justify-center gap-2 rounded-full px-2 text-sm font-medium hover:bg-surface-2">
        <CalendarBlank className="size-4 text-ink-3" />
        <span className="tabular">{value === max ? "Today" : formatBusinessDateShort(value)}</span>
        <input
          type="date"
          aria-label="Business date"
          value={value}
          max={max}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <IconButton label="Next business day" size="sm" disabled={isMax} onClick={() => onChange(addDays(value, 1))}>
        <CaretRight weight="bold" />
      </IconButton>
    </div>
  );
}

export interface RangeValue {
  preset: RangePreset;
  range: DateRange;
}

export function useRangeState(initial: Exclude<RangePreset, "custom"> = "today") {
  const today = useToday();
  const [picked, setValue] = useState<RangeValue | null>(null);
  // Presets are re-derived from `today` so "Today" follows the business-day rollover.
  const value: RangeValue | null = !today
    ? null
    : picked?.preset === "custom"
      ? picked
      : { preset: picked?.preset ?? initial, range: presetRange(picked?.preset ?? initial, today) };
  return [value, setValue, today] as const;
}

/** Business-date range picker: presets plus a custom from/to. */
export function RangePicker({
  value,
  onChange,
  today,
  className,
}: {
  value: RangeValue;
  onChange: (v: RangeValue) => void;
  today: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(value.range.from);
  const [to, setTo] = useState(value.range.to);
  useOnChange(open, (o) => {
    if (!o) return;
    setFrom(value.range.from);
    setTo(value.range.to);
  });
  const label =
    value.preset === "custom" ? formatRange(value.range.from, value.range.to) : RANGE_PRESETS.find((p) => p.id === value.preset)!.label;
  const valid = from && to && from <= to && to <= today;

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="end"
      className="w-[300px] p-3"
      trigger={
        <button
          type="button"
          className={cn(
            "press inline-flex h-10 items-center gap-2 rounded-full border border-line-strong bg-surface pl-3.5 pr-3 text-sm font-medium shadow-sm transition-colors hover:border-ink/25",
            className,
          )}
        >
          <CalendarBlank className="size-4 text-ink-3" />
          <span>{label}</span>
          {value.preset !== "custom" && value.preset !== "today" && value.preset !== "yesterday" && (
            <span className="hidden text-ink-3 sm:inline">{formatRange(value.range.from, value.range.to)}</span>
          )}
          <CaretDown weight="bold" className={cn("size-3.5 text-ink-3 transition-transform duration-200", open && "rotate-180")} />
        </button>
      }
    >
      <div className="grid grid-cols-2 gap-1">
        {RANGE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              onChange({ preset: p.id, range: presetRange(p.id, today) });
              setOpen(false);
            }}
            className={cn(
              "press h-9 rounded-[10px] px-3 text-left text-sm transition-colors",
              value.preset === p.id ? "bg-ink font-medium text-bg" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="mt-3 border-t border-line pt-3">
        <p className="mb-2 text-xs font-medium text-ink-3">Custom business dates</p>
        <div className="grid grid-cols-2 gap-2">
          <input type="date" aria-label="From" value={from} max={today} onChange={(e) => setFrom(e.target.value)} className={cn(inputClass, "h-9 px-3 text-[13px]")} />
          <input type="date" aria-label="To" value={to} max={today} onChange={(e) => setTo(e.target.value)} className={cn(inputClass, "h-9 px-3 text-[13px]")} />
        </div>
        <Button
          variant="primary"
          size="sm"
          className="mt-3 w-full"
          disabled={!valid}
          onClick={() => {
            onChange({ preset: "custom", range: { from, to } });
            setOpen(false);
          }}
        >
          Apply range
        </Button>
        <p className="mt-2 text-[11px] leading-4 text-ink-3">Each business date runs from {businessDayWindow(getClock().startHour)}.</p>
      </div>
    </Popover>
  );
}
