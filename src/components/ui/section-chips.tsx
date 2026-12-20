"use client";

import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { spring } from "@/lib/motion";

const FADE = 48;

/**
 * A scrollable row of menu sections ("All", "Pizza", "Shakes"...) to narrow a
 * long list. `null` means All.
 *
 * When the row is wider than its box, the clipped edge fades out and an arrow
 * appears on that side, so it is clear there is more to see. The mouse wheel
 * scrolls the row sideways, and the chosen chip is kept in view.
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
  const rowRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const options: { name: string | null; label: string; count: number }[] = [
    { name: null, label: "All", count: total },
    ...sections.map((s) => ({ name: s.name, label: s.name, count: s.count })),
  ];

  // Track whether there is more to the left or right.
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      const left = row.scrollLeft > 2;
      const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
      setEdges((e) => (e.left === left && e.right === right ? e : { left, right }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    for (const child of row.children) ro.observe(child);
    row.addEventListener("scroll", measure, { passive: true });
    // A vertical wheel (most mice) scrolls the row sideways while there is room to.
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = row.scrollWidth - row.clientWidth;
      if (max <= 0) return;
      const next = row.scrollLeft + e.deltaY;
      if ((next <= 0 && row.scrollLeft <= 0) || (next >= max && row.scrollLeft >= max)) return; // let the page scroll
      e.preventDefault();
      row.scrollLeft = next;
    };
    row.addEventListener("wheel", wheel, { passive: false });
    return () => {
      ro.disconnect();
      row.removeEventListener("scroll", measure);
      row.removeEventListener("wheel", wheel);
    };
  }, [sections.length]);

  // Keep the chosen chip in view (also after picking one at the edge).
  useEffect(() => {
    const chip = rowRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    chip?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }, [value]);

  function page(dir: -1 | 1) {
    const row = rowRef.current;
    if (row) row.scrollBy({ left: dir * row.clientWidth * 0.75, behavior: "smooth" });
  }

  const mask = `linear-gradient(to right, ${edges.left ? `transparent, #000 ${FADE}px` : "#000"}, ${
    edges.right ? `#000 calc(100% - ${FADE}px), transparent` : "#000"
  })`;

  return (
    <div className={cn("relative", className)}>
      <div
        ref={rowRef}
        role="toolbar"
        aria-label="Menu sections"
        style={{ maskImage: mask, WebkitMaskImage: mask }}
        className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto scroll-px-10 px-1 py-0.5"
      >
        {options.map((o) => {
          const on = value === o.name;
          return (
            <button
              key={o.name ?? "__all"}
              type="button"
              aria-pressed={on}
              title={o.label.length > 28 ? o.label : undefined}
              onClick={() => onChange(o.name)}
              className={cn(
                "press relative flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors duration-200",
                on ? "border-transparent text-bg" : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink",
              )}
            >
              {on && <motion.span layoutId={`section-pill-${id}`} transition={spring.snappy} className="absolute inset-0 rounded-full bg-ink" />}
              <span className="relative max-w-[14rem] truncate">{o.label}</span>
              <span className={cn("tabular relative text-xs", on ? "text-bg/60" : "text-ink-3")}>{o.count}</span>
            </button>
          );
        })}
      </div>
      <EdgeArrow side="left" show={edges.left} onClick={() => page(-1)} />
      <EdgeArrow side="right" show={edges.right} onClick={() => page(1)} />
    </div>
  );
}

function EdgeArrow({ side, show, onClick }: { side: "left" | "right"; show: boolean; onClick: () => void }) {
  const Icon = side === "left" ? CaretLeft : CaretRight;
  return (
    <AnimatePresence>
      {show && (
        <motion.button
          type="button"
          // The row itself is reachable by keyboard and touch; the arrows are a pointer shortcut.
          tabIndex={-1}
          aria-hidden
          onClick={onClick}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          transition={{ duration: 0.15 }}
          className={cn(
            "press absolute top-1/2 z-10 flex size-8 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface text-ink-2 shadow-md hover:border-line-strong hover:text-ink",
            side === "left" ? "-left-1" : "-right-1",
          )}
        >
          <Icon weight="bold" className="size-3.5" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
