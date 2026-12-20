"use client";

import { motion } from "motion/react";
import { useId } from "react";
import { cn } from "@/lib/cn";
import { spring } from "@/lib/motion";

/**
 * A scrollable row of menu sections ("All", "Pizza", "Shakes"...) to narrow a
 * long list. `null` means All.
 */
export function SectionChips({
  sections,
  total,
  value,
  onChange,
  className,
}: {
  sections: { name: string; count: number }[];
  total: number;
  value: string | null;
  onChange: (s: string | null) => void;
  className?: string;
}) {
  const id = useId();
  const options: { name: string | null; label: string; count: number }[] = [
    { name: null, label: "All", count: total },
    ...sections.map((s) => ({ name: s.name, label: s.name, count: s.count })),
  ];
  return (
    <div role="toolbar" aria-label="Menu sections" className={cn("scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5", className)}>
      {options.map((o) => {
        const on = value === o.name;
        return (
          <button
            key={o.name ?? "__all"}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.name)}
            className={cn(
              "press relative flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors duration-200",
              on ? "border-transparent text-bg" : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink",
            )}
          >
            {on && <motion.span layoutId={`section-pill-${id}`} transition={spring.snappy} className="absolute inset-0 rounded-full bg-ink" />}
            <span className="relative">{o.label}</span>
            <span className={cn("tabular relative text-xs", on ? "text-bg/60" : "text-ink-3")}>{o.count}</span>
          </button>
        );
      })}
    </div>
  );
}
